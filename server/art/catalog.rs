//! Build a local search index from the fixed Metadata.xml member of the
//! LaunchBox export. No archive member is unpacked as a filesystem path.
use super::{Failure, valid_file};
use quick_xml::{Reader, events::Event};
use rusqlite::{Connection, OpenFlags, params};
use std::io::{BufRead, BufReader, Read};
use std::path::Path;
use std::time::Duration;
use tokio::io::AsyncWriteExt;
use unicode_normalization::{UnicodeNormalization, char::is_combining_mark};

const INDEX: &str = "data/art-index-v1.sqlite3";
const STAGING: &str = "data/art-index-v1.partial";
const ARCHIVE: &str = "data/Metadata.zip";
const TEMP: &str = "data/art-download.partial";
const DOWNLOAD: &str = "https://gamesdb.launchbox-app.com/Metadata.zip";
const ZIP_LIMIT: u64 = 192 * 1024 * 1024;
const XML_LIMIT: u64 = 1024 * 1024 * 1024;

pub(super) fn key(name: &str) -> String {
    let mut result = String::new();
    // Keep distinct non-Latin characters intact, including voiced kana.
    for ch in name.nfc().flat_map(char::to_lowercase) {
        match ch {
            '&' => result.push_str("and"),
            '+' => result.push_str("plus"),
            c if c.is_alphabetic() && ('\u{00c0}'..='\u{024f}').contains(&c) => {
                unicode_normalization::char::decompose_canonical(c, |part| {
                    if !is_combining_mark(part) {
                        result.push(part)
                    }
                });
            }
            c if c.is_alphanumeric() || is_combining_mark(c) => result.push(c),
            _ => {}
        }
    }
    result
}

pub(super) fn platform(input: &str) -> String {
    let k = key(input);
    match k.as_str() {
        "ps" | "ps1" | "psx" | "playstation" | "playstation1" | "sonyplaystation1" => {
            "sonyplaystation"
        }
        "ps2" | "playstation2" => "sonyplaystation2",
        "ps3" | "playstation3" => "sonyplaystation3",
        "ps4" | "playstation4" => "sonyplaystation4",
        "ps5" | "playstation5" => "sonyplaystation5",
        "psp" | "playstationportable" | "sonyplaystationportable" => "sonypsp",
        "psvita" | "psv" | "playstationvita" | "vita" => "sonyplaystationvita",
        "originalxbox" | "xboxoriginal" | "xboxclassic" => "microsoftxbox",
        "xbox360" | "x360" => "microsoftxbox360",
        "xboxone" | "xbone" | "xone" => "microsoftxboxone",
        "xboxseries" | "xboxseriesx" | "xboxseriess" | "xboxseriesxs" | "xboxseriesxands"
        | "xboxseriesxsx" | "xsx" | "xss" => "microsoftxboxseriesxs",
        "nsw" | "switch" => "nintendoswitch",
        "switch2" | "nsw2" => "nintendoswitch2",
        "wiiu" => "nintendowiiu",
        "wii" => "nintendowii",
        "gc" | "ngc" | "gcn" | "gamecube" => "nintendogamecube",
        "n64" => "nintendo64",
        "nds" | "ds" | "dsi" | "nintendodsi" => "nintendods",
        "3ds" | "n3ds" | "2ds" | "newnintendo3ds" => "nintendo3ds",
        "gb" | "gameboy" => "nintendogameboy",
        "gba" | "gameboyadvance" => "nintendogameboyadvance",
        "gbc" | "gameboycolor" => "nintendogameboycolor",
        "nes" | "famicom" => "nintendoentertainmentsystem",
        "snes" | "supernintendo" | "superfamicom" => "supernintendoentertainmentsystem",
        "megadrive" | "segamegadrive" | "genesis" => "segagenesis",
        "dreamcast" => "segadreamcast",
        "saturn" => "segasaturn",
        "mastersystem" => "segamastersystem",
        "gamegear" => "segagamegear",
        "pc" | "pcsteam" | "steam" | "pcwindows" | "windowspc" | "gog" | "epicgames" | "pcgog"
        | "pcepic" | "pcdigital" | "steamdeck" => "windows",
        "mac" | "macos" => "applemacos",
        "dos" => "msdos",
        _ => return k,
    }
    .to_owned()
}

async fn download(client: &reqwest::Client) -> Result<(), Failure> {
    let mut response = client
        .get(DOWNLOAD)
        .timeout(Duration::from_secs(240))
        .send()
        .await?;
    if !response.status().is_success() || response.content_length().is_some_and(|n| n > ZIP_LIMIT) {
        return Err("LaunchBox archive unavailable or oversized".into());
    }
    let mut file = tokio::fs::File::create(TEMP).await?;
    let mut n = 0;
    while let Some(bytes) = response.chunk().await? {
        n += bytes.len() as u64;
        if n > ZIP_LIMIT {
            return Err("LaunchBox archive too large".into());
        }
        file.write_all(&bytes).await?;
    }
    file.flush().await?;
    Ok(())
}

pub(super) async fn init(client: &reqwest::Client) -> Result<(Connection, u32), Failure> {
    let existing = Path::new(INDEX).is_file();
    let local = Path::new(ARCHIVE).is_file();
    if !existing && !local {
        eprintln!("Downloading LaunchBox metadata");
        if let Err(err) = download(client).await {
            let _ = tokio::fs::remove_file(TEMP).await;
            return Err(err);
        }
    }
    let result = tokio::task::spawn_blocking(move || {
        if !existing {
            eprintln!("Building LaunchBox index");
            let path = if local { ARCHIVE } else { TEMP };
            build(path)?;
        }
        let db = Connection::open_with_flags(INDEX, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        db.execute_batch("PRAGMA temp_store=MEMORY;")?;
        let count = db.query_row("SELECT COUNT(*) FROM games", [], |row| row.get(0))?;
        Ok::<_, Failure>((db, count))
    })
    .await?;
    if !existing && !local {
        let _ = tokio::fs::remove_file(TEMP).await;
    }
    result
}

fn build(path: &str) -> Result<(), Failure> {
    if Path::new(STAGING).is_file() {
        std::fs::remove_file(STAGING)?;
    }
    let mut db = Connection::open(STAGING)?;
    db.execute_batch("PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; PRAGMA temp_store=MEMORY;")?;
    let n = import_zip(path, &mut db)?;
    if n < 1000 {
        return Err("Invalid LaunchBox metadata".into());
    }
    drop(db);
    std::fs::rename(STAGING, INDEX)?;
    Ok(())
}

pub(super) fn import_zip(path: &str, db: &mut Connection) -> Result<u32, Failure> {
    let file = std::fs::File::open(path)?;
    if file.metadata()?.len() > ZIP_LIMIT {
        return Err("Archive exceeds limit".into());
    }
    let mut archive = zip::ZipArchive::new(BufReader::new(file))?;
    let xml = archive.by_name("Metadata.xml")?;
    if xml.size() > XML_LIMIT {
        return Err("Metadata exceeds limit".into());
    }
    populate(
        db,
        BufReader::with_capacity(128 * 1024, xml.take(XML_LIMIT + 1)),
    )
}

#[derive(Default)]
struct Row {
    name: String,
    platform: String,
    id: String,
    steam: String,
    kind: String,
    file: String,
    region: String,
}

impl Row {
    fn field(&mut self, tag: &str) -> Option<&mut String> {
        Some(match tag {
            "Name" | "AlternateName" => &mut self.name,
            "Platform" => &mut self.platform,
            "DatabaseID" => &mut self.id,
            "SteamAppId" => &mut self.steam,
            "Type" => &mut self.kind,
            "FileName" => &mut self.file,
            "Region" => &mut self.region,
            _ => return None,
        })
    }
}

/// Read the catalog in one pass. Indexes are built at the end to avoid
/// maintaining B-trees during hundreds of thousands of small inserts.
pub(super) fn populate(db: &mut Connection, source: impl BufRead) -> Result<u32, Failure> {
    let tx = db.transaction()?;
    tx.execute_batch("
        CREATE TABLE games(id INTEGER PRIMARY KEY, title TEXT NOT NULL, platform TEXT NOT NULL, system TEXT NOT NULL, steam INTEGER);
        CREATE TABLE names(gid INTEGER NOT NULL, k TEXT NOT NULL);
        CREATE TABLE images(gid INTEGER NOT NULL, kind TEXT NOT NULL, file TEXT NOT NULL, region TEXT NOT NULL);
    ")?;
    let mut count = 0u32;
    {
        let mut game = tx.prepare("INSERT OR IGNORE INTO games VALUES (?1,?2,?3,?4,?5)")?;
        let mut name = tx.prepare("INSERT INTO names VALUES (?1,?2)")?;
        let mut image = tx.prepare("INSERT INTO images VALUES (?1,?2,?3,?4)")?;
        let mut reader = Reader::from_reader(source);
        let mut buffer = Vec::with_capacity(8192);
        let mut depth = 0u8;
        let mut record = Row::default();
        let mut field = String::new();
        let mut closed = false;
        loop {
            let event = reader.read_event_into(&mut buffer)?;
            if reader.buffer_position() > XML_LIMIT || event.as_ref().len() > 8 * 1024 * 1024 {
                return Err("Metadata record too large".into());
            }
            match event {
                Event::Start(tag) => {
                    depth += 1;
                    match depth {
                        1 if tag.name().as_ref() != "LaunchBox" => {
                            return Err("Not a LaunchBox archive".into());
                        }
                        2 => record = Row::default(),
                        3 => field.push_str(tag.name().as_ref()),
                        4.. => return Err("Unexpected nested record".into()),
                        _ => {}
                    }
                }
                Event::Text(text) => {
                    if let Some(target) = record.field(&field) {
                        target.push_str(text.as_ref())
                    }
                }
                Event::CData(text) => {
                    if let Some(target) = record.field(&field) {
                        target.push_str(text.as_ref())
                    }
                }
                Event::GeneralRef(reference) => {
                    if let Some(target) = record.field(&field) {
                        if let Some(c) = reference.resolve_char_ref()? {
                            target.push(c)
                        } else {
                            let entity = reference.as_ref();
                            target.push_str(
                                quick_xml::escape::resolve_xml_entity(entity)
                                    .ok_or("Unknown XML entity")?,
                            )
                        }
                    }
                }
                Event::End(tag) => {
                    field.clear();
                    if depth == 2
                        && let Ok(id) = record.id.parse::<u32>()
                    {
                        let kind = tag.name();
                        match kind.as_ref() {
                            "Game" | "GameAlternateName"
                                if !record.name.is_empty() && record.name.len() <= 1024 =>
                            {
                                if kind.as_ref() == "Game" {
                                    let system = platform(&record.platform);
                                    let steam =
                                        record.steam.parse::<u32>().ok().filter(|v| *v != 0);
                                    game.execute(params![
                                        id,
                                        record.name,
                                        record.platform,
                                        system,
                                        steam
                                    ])?;
                                    count += 1;
                                }
                                let normalized = key(&record.name);
                                if !normalized.is_empty() {
                                    name.execute(params![id, normalized])?;
                                }
                            }
                            "GameImage"
                                if matches!(
                                    record.kind.as_str(),
                                    "Box - Front"
                                        | "Box - Spine"
                                        | "Box - 3D"
                                        | "Box - Front - Reconstructed"
                                ) && valid_file(&record.file)
                                    && record.region.len() <= 100 =>
                            {
                                image.execute(params![
                                    id,
                                    record.kind,
                                    record.file,
                                    record.region
                                ])?;
                            }
                            _ => {}
                        }
                    }
                    if depth == 1 {
                        closed = true
                    }
                    depth = depth.checked_sub(1).ok_or("Unexpected closing tag")?;
                }
                Event::DocType(_) => return Err("Unexpected doctype".into()),
                Event::Eof => break,
                _ => {}
            }
            buffer.clear();
        }
        if !closed || depth != 0 {
            return Err("Truncated metadata".into());
        }
    }
    tx.execute_batch(
        "CREATE INDEX title_lookup ON names(k);
        CREATE INDEX images_for_game ON images(gid);
        CREATE INDEX known_files ON images(file);
        CREATE INDEX steam_lookup ON games(steam) WHERE steam IS NOT NULL;",
    )?;
    tx.commit()?;
    Ok(count)
}

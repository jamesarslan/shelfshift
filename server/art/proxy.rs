//! Fetch only artwork on two fixed origins. Treat remote bytes as untrusted,
//! decode and resize within limits, and serve a fresh JPEG or PNG locally.
use super::{App, Art, Code, steam_id, valid_file};
use axum::{
    extract::{Path, State},
    http::{HeaderMap, header},
    response::{IntoResponse, Response},
};
use image::{ImageFormat, ImageReader, Limits};
use rusqlite::{Connection, OptionalExtension, params};
use std::io::Cursor;
use std::sync::Arc;
use std::time::Duration;
use tokio::time::{Instant, sleep_until};

const DOWNLOAD_LIMIT: usize = 12 * 1024 * 1024;
const CACHE_LIMIT: usize = 256 * 1024 * 1024;
const ENTRY_LIMIT: usize = 4096;

pub(super) fn init_cache(db: Connection) -> rusqlite::Result<Connection> {
    db.execute_batch(
        "
        PRAGMA temp_store=MEMORY;
        PRAGMA max_page_count=98304;
        CREATE TABLE IF NOT EXISTS cache(
            resource TEXT PRIMARY KEY, used INTEGER NOT NULL,
            mime TEXT NOT NULL, bytes BLOB NOT NULL
        );
        CREATE INDEX IF NOT EXISTS last_used ON cache(used);
    ",
    )?;
    Ok(db)
}

pub(super) struct Picture {
    pub(super) mime: String,
    pub(super) bytes: Vec<u8>,
}

impl Picture {
    fn response(self) -> Result<Response, Code> {
        if self.bytes.is_empty() {
            return Err(Code::NOT_FOUND);
        }
        Ok((
            [
                (header::CONTENT_TYPE, self.mime.as_str()),
                (
                    header::HeaderName::from_static("cross-origin-resource-policy"),
                    "same-origin",
                ),
            ],
            self.bytes,
        )
            .into_response())
    }
}

fn read(db: &Connection, key: &str) -> rusqlite::Result<Option<Picture>> {
    let hit=db.query_row(
        "SELECT mime,bytes FROM cache WHERE resource=?1 AND (length(bytes)>0 OR used>unixepoch()-600)",
        [key],|row|Ok(Picture{mime:row.get(0)?,bytes:row.get(1)?})
    ).optional()?;
    if hit.as_ref().is_some_and(|p| !p.bytes.is_empty()) {
        db.execute(
            "UPDATE cache SET used=unixepoch() WHERE resource=?1 AND used<unixepoch()-60",
            [key],
        )?;
    }
    Ok(hit)
}

pub(super) fn write(
    db: &mut Connection,
    key: &str,
    picture: &Picture,
    limit: usize,
    entries: usize,
) -> rusqlite::Result<()> {
    if picture.bytes.len() > limit || entries == 0 {
        return Ok(());
    }
    let tx = db.transaction()?;
    tx.execute("DELETE FROM cache WHERE resource=?1", [key])?;
    let (mut count, mut bytes) = tx.query_row(
        "SELECT count(*),coalesce(sum(length(bytes)),0) FROM cache",
        [],
        |r| Ok((r.get::<_, u32>(0)? as usize, r.get::<_, u32>(1)? as usize)),
    )?;
    while count >= entries || bytes + picture.bytes.len() > limit {
        let removed:u32=tx.query_row(
            "DELETE FROM cache WHERE rowid=(SELECT rowid FROM cache ORDER BY used,rowid LIMIT 1) RETURNING length(bytes)",
            [],|r|r.get(0)
        )?;
        count -= 1;
        bytes -= removed as usize;
    }
    tx.execute(
        "INSERT INTO cache VALUES(?1,unixepoch(),?2,?3)",
        params![key, picture.mime, picture.bytes],
    )?;
    tx.commit()
}

pub(super) fn resize(bytes: &[u8]) -> Result<Picture, Code> {
    let input = Cursor::new(bytes);
    let mut reader = ImageReader::new(input)
        .with_guessed_format()
        .map_err(|_| Code::BAD_GATEWAY)?;
    if !matches!(reader.format(), Some(ImageFormat::Jpeg | ImageFormat::Png)) {
        return Err(Code::BAD_GATEWAY);
    }
    let mut limits = Limits::default();
    limits.max_image_width = Some(9000);
    limits.max_image_height = Some(9000);
    limits.max_alloc = Some(128 * 1024 * 1024);
    reader.limits(limits);
    let decoder = reader.into_decoder().map_err(|_| Code::BAD_GATEWAY)?;
    use image::ImageDecoder;
    let (w, h) = decoder.dimensions();
    if w == 0 || h == 0 || w as u64 * h as u64 > 28_000_000 {
        return Err(Code::BAD_GATEWAY);
    }
    let src = image::DynamicImage::from_decoder(decoder).map_err(|_| Code::BAD_GATEWAY)?;
    let thumb = if w > 768 || h > 1024 {
        src.thumbnail(768, 1024)
    } else {
        src
    };
    let mut rendered = Vec::new();
    let mime = if thumb.color().has_alpha() && thumb.to_rgba8().pixels().any(|pixel| pixel[3] < 255)
    {
        thumb
            .write_to(&mut Cursor::new(&mut rendered), ImageFormat::Png)
            .map_err(|_| Code::BAD_GATEWAY)?;
        "image/png"
    } else {
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut rendered, 88)
            .encode_image(&thumb.to_rgb8())
            .map_err(|_| Code::BAD_GATEWAY)?;
        "image/jpeg"
    };
    Ok(Picture {
        mime: mime.into(),
        bytes: rendered,
    })
}

pub(super) async fn get(art: &Art, url: &str) -> Result<Picture, Code> {
    // Bound bursts even when a large 3D shelf becomes visible all at once.
    {
        let mut next = art.pacing.lock().await;
        sleep_until(*next).await;
        *next = Instant::now() + Duration::from_millis(150);
    }
    let client = art.client.as_ref().ok_or(Code::SERVICE_UNAVAILABLE)?;
    let mut response = client
        .get(url)
        .send()
        .await
        .map_err(|_| Code::BAD_GATEWAY)?;
    if response.status() == Code::NOT_FOUND {
        return Ok(Picture {
            mime: String::new(),
            bytes: vec![],
        });
    }
    if response.status() == Code::TOO_MANY_REQUESTS {
        let mut next = art.pacing.lock().await;
        *next = Instant::now() + Duration::from_secs(30);
        return Err(Code::SERVICE_UNAVAILABLE);
    }
    if !response.status().is_success()
        || response
            .content_length()
            .is_some_and(|n| n > DOWNLOAD_LIMIT as u64)
    {
        return Err(Code::BAD_GATEWAY);
    }
    let mut data = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| Code::BAD_GATEWAY)? {
        if data.len() + chunk.len() > DOWNLOAD_LIMIT {
            return Err(Code::BAD_GATEWAY);
        }
        data.extend_from_slice(&chunk);
    }
    tokio::task::spawn_blocking(move || resize(&data))
        .await
        .map_err(|_| Code::BAD_GATEWAY)?
}

pub(super) fn source(art: &Art, provider: &str, file: &str) -> Result<String, Code> {
    match provider {
        "launchbox" if art.launchbox && valid_file(file) => {
            let index = art.index.lock().map_err(|_| Code::INTERNAL_SERVER_ERROR)?;
            let super::Index::Ready(db, _) = &*index else {
                return Err(Code::SERVICE_UNAVAILABLE);
            };
            let exists: bool = db
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM images WHERE file=?1)",
                    [file],
                    |row| row.get(0),
                )
                .map_err(|_| Code::INTERNAL_SERVER_ERROR)?;
            if !exists {
                return Err(Code::NOT_FOUND);
            }
            Ok(format!("https://images.launchbox-app.com/{file}"))
        }
        "steam" if art.steam => {
            let id = file
                .strip_suffix(".jpg")
                .and_then(steam_id)
                .ok_or(Code::NOT_FOUND)?;
            Ok(format!(
                "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{id}/library_600x900.jpg"
            ))
        }
        _ => Err(Code::NOT_FOUND),
    }
}

pub async fn image(
    State(app): State<App>,
    Path((provider, file)): Path<(String, String)>,
    headers: HeaderMap,
) -> Result<Response, Code> {
    if headers
        .get("sec-fetch-site")
        .is_some_and(|v| v != "same-origin" && v != "none")
    {
        return Err(Code::FORBIDDEN);
    }
    let art = app.art;
    if art.cache.is_none() {
        return Err(Code::NOT_FOUND);
    }
    let _slot = art
        .downloads
        .acquire()
        .await
        .map_err(|_| Code::SERVICE_UNAVAILABLE)?;
    let key = format!("{provider}/{file}");
    let service = Arc::clone(&art);
    let lookup = key.clone();
    let (url, cached) = tokio::task::spawn_blocking(move || {
        let url = source(&service, &provider, &file)?;
        let db = service
            .cache
            .as_ref()
            .ok_or(Code::NOT_FOUND)?
            .lock()
            .map_err(|_| Code::INTERNAL_SERVER_ERROR)?;
        let cached = read(&db, &lookup).map_err(|_| Code::INTERNAL_SERVER_ERROR)?;
        Ok::<_, Code>((url, cached))
    })
    .await
    .map_err(|_| Code::INTERNAL_SERVER_ERROR)??;
    if let Some(hit) = cached {
        return hit.response();
    }
    let picture = get(&art, &url).await?;
    let service = Arc::clone(&art);
    tokio::task::spawn_blocking(move || {
        if let Some(cache) = &service.cache
            && let Ok(mut db) = cache.lock()
            && let Err(error) = write(&mut db, &key, &picture, CACHE_LIMIT, ENTRY_LIMIT)
        {
            eprintln!("Image cache write failed: {error}");
        }
        picture.response()
    })
    .await
    .map_err(|_| Code::INTERNAL_SERVER_ERROR)?
}

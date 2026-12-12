use super::catalog::{key, platform};
use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Query {
    pub title: String,
    pub platform: String,
    #[serde(default)]
    pub region: String,
    pub provider: String,
    #[serde(default)]
    pub steam_id: Option<String>,
}
impl Query {
    pub(super) fn valid(&self) -> bool {
        matches!(self.provider.as_str(), "auto" | "launchbox" | "steam")
            && !self.title.trim().is_empty()
            && self.title.len() <= 1024
            && self.platform.len() <= 256
            && self.region.len() <= 100
            && self
                .steam_id
                .as_deref()
                .is_none_or(|s| s.is_empty() || super::steam_id(s).is_some())
    }
}
#[derive(Debug, Serialize)]
pub(super) struct Match {
    id: String,
    title: String,
    pub(super) platform: String,
    provider: &'static str,
    pub(super) region: String,
    pub(super) exact: bool,
    source: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) front: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) spine: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) r#box: Option<String>,
}
struct Candidate {
    id: u32,
    title: String,
    platform: String,
    steam: Option<u32>,
    exact: bool,
}

fn candidates(db: &Connection, q: &Query) -> rusqlite::Result<Vec<Candidate>> {
    let title = key(&q.title);
    let system = platform(&q.platform);
    if title.is_empty() {
        return Ok(vec![]);
    }
    let mut statement = db.prepare_cached(
        "SELECT DISTINCT g.id,g.title,g.platform,g.steam
         FROM names n JOIN games g ON g.id=n.gid WHERE n.k=?1 AND g.system=?2
         ORDER BY g.id LIMIT 12",
    )?;
    let read = |row: &rusqlite::Row| {
        Ok(Candidate {
            id: row.get(0)?,
            title: row.get(1)?,
            platform: row.get(2)?,
            steam: row.get(3)?,
            exact: true,
        })
    };
    let mut games = statement
        .query_map(params![title, system], read)?
        .collect::<Result<Vec<_>, _>>()?;
    // A title that names two releases on one system needs human review.
    if games.len() > 1 {
        let steam = q.steam_id.as_deref().and_then(super::steam_id);
        for game in &mut games {
            game.exact = steam.is_some() && game.steam == steam
        }
    }
    if q.provider == "auto" {
        games.retain(|g| g.exact);
        return Ok(games);
    }
    if !games.is_empty() {
        return Ok(games);
    }
    // Manual searches use a title fragment and show same-system records first.
    // Unknown platforms are allowed here only, always marked as suggestions.
    let mut partial = db.prepare_cached(
        "SELECT DISTINCT g.id,g.title,g.platform,g.steam FROM names n JOIN games g ON g.id=n.gid
         WHERE instr(n.k,?1)>0 AND EXISTS (SELECT 1 FROM images i WHERE i.gid=g.id)
         ORDER BY (g.system=?2) DESC,(n.k=?1) DESC,length(n.k),g.id LIMIT 10",
    )?;
    for candidate in partial.query_map(params![title, system], read)? {
        games.push(Candidate {
            exact: false,
            ..candidate?
        });
    }
    Ok(games)
}

#[derive(Default)]
struct Sides {
    front: Option<String>,
    spine: Option<String>,
    perspective: Option<String>,
    reconstructed: Option<String>,
}

fn launchbox(db: &Connection, game: &Candidate, results: &mut Vec<Match>) -> rusqlite::Result<()> {
    let mut groups = BTreeMap::<String, Sides>::new();
    let mut statement = db.prepare_cached(
        "SELECT kind,file,region FROM images WHERE gid=?1 ORDER BY file LIMIT 150",
    )?;
    let mut rows = statement.query([game.id])?;
    while let Some(row) = rows.next()? {
        let kind: String = row.get(0)?;
        let file: String = row.get(1)?;
        let region: String = row.get(2)?;
        let item = groups.entry(region).or_default();
        let slot = match kind.as_str() {
            "Box - Front" => &mut item.front,
            "Box - Spine" => &mut item.spine,
            "Box - 3D" => &mut item.perspective,
            "Box - Front - Reconstructed" => &mut item.reconstructed,
            _ => continue,
        };
        slot.get_or_insert_with(|| format!("./art/launchbox/{file}"));
    }
    let empty = Sides::default();
    let world = groups.get("World").unwrap_or(&empty);
    let generic = groups.get("").unwrap_or(&empty);
    for (region, sides) in &groups {
        let front = sides.front.clone().or_else(|| sides.reconstructed.clone());
        // Keep regional fronts intact. Only pair a missing side with the
        // provider's unmarked or world version, never a different country.
        let spine = sides
            .spine
            .clone()
            .or_else(|| world.spine.clone())
            .or_else(|| generic.spine.clone());
        let perspective = sides
            .perspective
            .clone()
            .or_else(|| world.perspective.clone())
            .or_else(|| generic.perspective.clone());
        if (region.is_empty() || region == "World")
            && front.is_none()
            && groups.values().any(|g| g.front.is_some())
        {
            continue;
        }
        results.push(Match {
            id: format!("lb-{}-{}", game.id, key(region)),
            title: game.title.clone(),
            platform: game.platform.clone(),
            provider: "launchbox",
            // Metadata.xml's DatabaseID differs from the web site's details ID.
            region: region.clone(),
            exact: game.exact,
            source: format!("https://gamesdb.launchbox-app.com/games/dbid/{}", game.id),
            front,
            spine,
            r#box: perspective,
        });
    }
    Ok(())
}

fn steam(app_id: u32, title: &str, exact: bool) -> Match {
    Match {
        id: format!("steam-{app_id}"),
        title: title.to_owned(),
        platform: "PC".into(),
        provider: "steam",
        region: "World".into(),
        exact,
        source: format!("https://store.steampowered.com/app/{app_id}/"),
        front: Some(format!("./art/steam/{app_id}.jpg")),
        spine: None,
        r#box: None,
    }
}

fn region_rank(region: &str, preferred: &str) -> u8 {
    if !preferred.is_empty() && region.eq_ignore_ascii_case(preferred) {
        return 0;
    }
    match region {
        "World" => 1,
        "North America" | "United States" => 2,
        "Europe" | "United Kingdom" => 3,
        "" => 4,
        "Japan" => 5,
        _ => 6,
    }
}

pub(super) fn find(
    db: Option<&Connection>,
    q: &Query,
    enable_steam: bool,
) -> rusqlite::Result<Vec<Match>> {
    let mut matches = Vec::new();
    let steam_id = q.steam_id.as_deref().and_then(super::steam_id);
    let system = platform(&q.platform);
    let want_steam = enable_steam && q.provider != "launchbox" && system == "windows";
    if let Some(db) = db {
        for game in candidates(db, q)? {
            if q.provider != "steam" {
                launchbox(db, &game, &mut matches)?
            }
            if want_steam
                && let Some(id) = game.steam
                && steam_id.is_none_or(|supplied| supplied == id)
            {
                matches.push(steam(id, &game.title, game.exact));
            }
        }
    }
    // A user-provided app ID without a matching catalog name is review-only.
    if want_steam
        && q.provider == "steam"
        && let Some(id) = steam_id
        && !matches.iter().any(|m| m.id == format!("steam-{id}"))
    {
        matches.insert(0, steam(id, &q.title, false));
    }
    matches.sort_by_key(|m| {
        (
            !m.exact,
            platform(&m.platform) != system,
            m.front.is_none(),
            m.provider == "steam",
            // Honor a specific edition first. With "Any region", keep the
            // most complete set together instead of mixing regional scans.
            !q.region.is_empty() && !m.region.eq_ignore_ascii_case(&q.region),
            u8::from(m.spine.is_none()) + u8::from(m.r#box.is_none()),
            m.spine.is_none(),
            region_rank(&m.region, &q.region),
        )
    });
    matches.truncate(18);
    Ok(matches)
}

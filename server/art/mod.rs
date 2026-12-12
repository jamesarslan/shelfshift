//! Optional private artwork services. Neither endpoint has access to a user's
//! library or account keys. Searches run on a separate local SQLite database.
mod catalog;
mod proxy;
mod search;

use crate::{App, Code};
use axum::{Json, extract::State};
use rusqlite::Connection;
use serde_json::{Value, json};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::sync::Semaphore;

pub use proxy::image;
type Failure = Box<dyn std::error::Error + Send + Sync>;

enum Index {
    Disabled,
    Building,
    Failed,
    Ready(Connection, u32),
}

pub struct Art {
    index: Mutex<Index>,
    steam: bool,
    launchbox: bool,
    client: Option<reqwest::Client>,
    cache: Option<Mutex<Connection>>,
    downloads: Semaphore,
    lookups: Semaphore,
    pacing: tokio::sync::Mutex<tokio::time::Instant>,
}

impl Art {
    pub fn new(launchbox: bool, steam: bool) -> Result<Arc<Self>, Box<dyn std::error::Error>> {
        let enabled = launchbox || steam;
        let client = if enabled {
            Some(
                reqwest::Client::builder()
                    .https_only(true)
                    .redirect(reqwest::redirect::Policy::none())
                    .timeout(Duration::from_secs(22))
                    .connect_timeout(Duration::from_secs(10))
                    .user_agent(concat!(
                        "Shelfshift/",
                        env!("CARGO_PKG_VERSION"),
                        " (+https://github.com/jamesarslan/shelfshift)"
                    ))
                    .build()?,
            )
        } else {
            None
        };
        let cache = if enabled {
            Some(Mutex::new(proxy::init_cache(Connection::open(
                "data/art-cache.sqlite3",
            )?)?))
        } else {
            None
        };
        let art = Arc::new(Self {
            index: Mutex::new(if launchbox {
                Index::Building
            } else {
                Index::Disabled
            }),
            steam,
            launchbox,
            client,
            cache,
            downloads: Semaphore::new(3),
            lookups: Semaphore::new(6),
            pacing: tokio::sync::Mutex::new(tokio::time::Instant::now()),
        });
        if launchbox && let Some(client) = art.client.clone() {
            let service = Arc::clone(&art);
            tokio::spawn(async move {
                let next = match catalog::init(&client).await {
                    Ok((db, games)) => {
                        eprintln!("LaunchBox artwork index ready ({games} records)");
                        Index::Ready(db, games)
                    }
                    Err(err) => {
                        eprintln!("LaunchBox artwork unavailable: {err}");
                        Index::Failed
                    }
                };
                if let Ok(mut state) = service.index.lock() {
                    *state = next
                }
            });
        }
        Ok(art)
    }
}

fn valid_file(name: &str) -> bool {
    let Some((id, ext)) = name.split_once('.') else {
        return false;
    };
    id.len() == 36
        && matches!(ext, "jpg" | "png" | "jpeg")
        && id.bytes().enumerate().all(|(i, c)| {
            if matches!(i, 8 | 13 | 18 | 23) {
                c == b'-'
            } else {
                c.is_ascii_hexdigit()
            }
        })
}

fn steam_id(s: &str) -> Option<u32> {
    let id = s.parse::<u32>().ok()?;
    (id > 0 && id.to_string() == s).then_some(id)
}

pub async fn providers(State(app): State<App>) -> Json<Value> {
    let (available, detail) = match app.art.index.lock().as_deref() {
        Ok(Index::Disabled) => (
            false,
            "Set ART_LAUNCHBOX=1 on your server to build the local index.".to_owned(),
        ),
        Ok(Index::Building) => (
            false,
            "Indexing LaunchBox. The first download and import may take several minutes."
                .to_owned(),
        ),
        Ok(Index::Ready(_, count)) => (
            true,
            format!("{count} local game records. Regional front covers, spine scans and 3D boxes."),
        ),
        _ => (
            false,
            "Index unavailable. Check your server logs and restart to retry.".to_owned(),
        ),
    };
    let steam = app.art.steam;
    Json(json!({
        "providers":[
            {"id":"launchbox","name":"LaunchBox","available":available,"detail":detail},
            {"id":"steam","name":"Steam","available":steam,"detail":if steam {
                "PC library covers by Steam App ID. Use LaunchBox for automatic title matches."
            } else {
                "Set ART_STEAM=1 on your server for PC covers."
            }}
        ],
        "credit":"LaunchBox Games Database contributors and Steam. Artwork belongs to its respective owners."
    }))
}

type SearchError = (Code, Json<Value>);

pub async fn search(
    State(app): State<App>,
    Json(query): Json<search::Query>,
) -> Result<Json<Value>, SearchError> {
    let failure = |code, message: &str| (code, Json(json!({"error":message})));
    if !query.valid() {
        return Err(failure(Code::BAD_REQUEST, "Invalid artwork query."));
    }
    let service = app.art;
    if query.provider == "steam" && !service.steam
        || query.provider == "launchbox" && !service.launchbox
        || !service.steam && !service.launchbox
    {
        return Err(failure(
            Code::SERVICE_UNAVAILABLE,
            "Artwork provider disabled.",
        ));
    }
    let _slot = service
        .lookups
        .acquire()
        .await
        .map_err(|_| failure(Code::SERVICE_UNAVAILABLE, "Artwork service unavailable."))?;
    let art = Arc::clone(&service);
    tokio::task::spawn_blocking(move || {
        let error = || {
            failure(
                Code::INTERNAL_SERVER_ERROR,
                "Unable to query the artwork index.",
            )
        };
        let index = art.index.lock().map_err(|_| error())?;
        let db = match &*index {
            Index::Building => {
                return Err(failure(
                    Code::SERVICE_UNAVAILABLE,
                    "Indexing LaunchBox. Try again shortly.",
                ));
            }
            Index::Failed if query.provider == "launchbox" || !art.steam => {
                return Err(failure(
                    Code::SERVICE_UNAVAILABLE,
                    "Artwork index unavailable.",
                ));
            }
            Index::Ready(db, _) => Some(db),
            _ => None,
        };
        let matches = search::find(db, &query, art.steam).map_err(|_| error())?;
        Ok(Json(json!({"matches":matches})))
    })
    .await
    .map_err(|_| failure(Code::INTERNAL_SERVER_ERROR, "Artwork task failed."))?
}

#[cfg(test)]
mod tests;

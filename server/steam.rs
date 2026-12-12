use axum::{Json, http::StatusCode as Code};
use serde_json::Value;
use std::{env, time::Duration};

fn validated(data: Value) -> Result<Json<Value>, Code> {
    match data["response"]["games"].as_array() {
        Some(games) if !games.is_empty() => Ok(Json(data)),
        _ => Err(Code::BAD_GATEWAY),
    }
}

// One fixed endpoint and one configured library. Never forward a browser URL,
// a key, a request error containing a URL, or upstream headers to the client.
pub async fn owned_games() -> Result<Json<Value>, Code> {
    let key = env::var("STEAM_API_KEY")
        .ok()
        .filter(|v| !v.is_empty())
        .ok_or(Code::SERVICE_UNAVAILABLE)?;
    let id = env::var("STEAM_ID")
        .ok()
        .filter(|v| v.parse::<u64>().is_ok())
        .ok_or(Code::SERVICE_UNAVAILABLE)?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| Code::BAD_GATEWAY)?;
    let response = client
        .get("https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/")
        .query(&[
            ("key", key.as_str()),
            ("steamid", id.as_str()),
            ("include_appinfo", "true"),
            ("include_played_free_games", "true"),
        ])
        .send()
        .await
        .and_then(reqwest::Response::error_for_status)
        .map_err(|_| Code::BAD_GATEWAY)?;
    validated(response.json().await.map_err(|_| Code::BAD_GATEWAY)?)
}

#[test]
fn rejects_empty_or_private_libraries() {
    assert!(validated(serde_json::json!({"response":{}})).is_err());
    assert!(validated(serde_json::json!({"response":{"games":[]}})).is_err());
    assert!(validated(serde_json::json!({"response":{"games":[{"appid":100}]}})).is_ok());
}

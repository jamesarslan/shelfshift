use super::proxy::{Picture, resize, source, write};
use super::*;
use rusqlite::Connection;
use search::Query;
use std::io::Cursor;

const FRONT: &str = "49c4d48a-682c-443b-ae8a-8cda35a5abc1.jpg";
const SPINE: &str = "207ba0d5-8039-4981-a071-48cd32598689.png";
const BOX: &str = "2d560df1-8f25-4531-a9a2-ce17effd12c0.png";

fn fixture() -> Connection {
    let mut db = Connection::open_in_memory().unwrap();
    let xml = format!(
        r#"<?xml version="1.0"?>
    <LaunchBox>
      <Game><Name>Élan &amp; Sky</Name><Platform>Nintendo Switch</Platform><DatabaseID>15</DatabaseID></Game>
      <Game><Name>Élan &#38; Sky</Name><Platform>Windows</Platform><DatabaseID>22</DatabaseID><SteamAppId>11122</SteamAppId></Game>
      <GameAlternateName><AlternateName>Sky One</AlternateName><DatabaseID>15</DatabaseID></GameAlternateName>
      <GameImage><DatabaseID>15</DatabaseID><FileName>{FRONT}</FileName><Type>Box - Front</Type><Region>Europe</Region></GameImage>
      <GameImage><DatabaseID>15</DatabaseID><FileName>{SPINE}</FileName><Type>Box - Spine</Type><Region>World</Region></GameImage>
      <GameImage><DatabaseID>15</DatabaseID><FileName>{BOX}</FileName><Type>Box - 3D</Type></GameImage>
      <GameImage><DatabaseID>15</DatabaseID><FileName>{BOX}</FileName><Type>Box - Front</Type><Region>Japan</Region></GameImage>
      <GameImage><DatabaseID>15</DatabaseID><FileName>../local.jpg</FileName><Type>Box - Front</Type></GameImage>
      <GameImage><DatabaseID>15</DatabaseID><FileName>{SPINE}</FileName><Type>Disc</Type></GameImage>
    </LaunchBox>"#
    );
    assert_eq!(catalog::populate(&mut db, Cursor::new(xml)).unwrap(), 2);
    assert_eq!(
        db.query_row("SELECT COUNT(*) FROM images", [], |r| r.get::<_, u32>(0))
            .unwrap(),
        4
    );
    db
}

fn query(title: &str, platform: &str, provider: &str) -> Query {
    Query {
        title: title.into(),
        platform: platform.into(),
        region: "Europe".into(),
        provider: provider.into(),
        steam_id: None,
    }
}

#[test]
fn filters_and_normalizes() {
    let db = fixture();
    for title in ["ELAN and Sky™", "Élan & Sky", "Sky One"] {
        let found = search::find(Some(&db), &query(title, "Switch", "auto"), true).unwrap();
        assert_eq!(found.len(), 2);
        let hit = &found[0];
        assert_eq!(
            json!(hit)["source"],
            "https://gamesdb.launchbox-app.com/games/dbid/15"
        );
        assert_eq!(hit.region, "Europe");
        assert!(hit.exact);
        assert!(hit.front.as_deref().unwrap().ends_with(FRONT));
        assert!(hit.spine.as_deref().unwrap().ends_with(SPINE));
        assert!(hit.r#box.as_deref().unwrap().ends_with(BOX));
    }
    let mut jp = query("Sky One", "Switch", "auto");
    jp.region = "Japan".into();
    assert_eq!(
        search::find(Some(&db), &jp, false).unwrap()[0].region,
        "Japan"
    );
    for name in ["PS5", "Xbox", "unspecified", ""] {
        assert!(
            search::find(Some(&db), &query("Sky One", name, "auto"), true)
                .unwrap()
                .is_empty()
        );
    }
    let partial = search::find(Some(&db), &query("Elan", "Switch", "launchbox"), true).unwrap();
    assert!(!partial.is_empty() && partial.iter().all(|m| !m.exact));
    assert!(
        search::find(Some(&db), &query("Elan", "Switch", "auto"), true)
            .unwrap()
            .is_empty()
    );
}

#[test]
fn any_region_prefers_complete_sets_without_overriding_explicit_choices() {
    let db = fixture();
    db.execute_batch("UPDATE images SET region='Japan' WHERE kind IN ('Box - Spine', 'Box - 3D')")
        .unwrap();
    let mut q = query("Sky One", "Switch", "auto");
    let eu = search::find(Some(&db), &q, false).unwrap();
    assert_eq!(eu[0].region, "Europe");
    assert!(eu[0].spine.is_none() && eu[0].r#box.is_none());
    q.region.clear();
    let any = search::find(Some(&db), &q, false).unwrap();
    assert_eq!(any[0].region, "Japan");
    assert!(any[0].spine.is_some() && any[0].r#box.is_some());
}

#[test]
fn aliases_and_ambiguity() {
    for (a, b) in [
        ("Nintendo DS", "DS"),
        ("New Nintendo 3DS", "Nintendo 3DS"),
        ("PS Vita", "Sony Playstation Vita"),
        ("PC (Steam)", "Windows"),
        ("Nintendo Switch", "Switch"),
        ("Xbox Series X|S", "Microsoft Xbox Series X/S"),
        ("PS1", "Sony Playstation"),
    ] {
        assert_eq!(catalog::platform(a), catalog::platform(b));
    }
    assert_ne!(
        catalog::platform("Xbox"),
        catalog::platform("Microsoft Xbox")
    );
    assert_ne!(catalog::platform("Switch 2"), catalog::platform("Switch"));
    let db = fixture();
    db.execute_batch(
        "INSERT INTO games SELECT 29,title,platform,system,NULL FROM games WHERE id=15;
        INSERT INTO names SELECT 29,k FROM names WHERE gid=15;",
    )
    .unwrap();
    assert!(
        search::find(Some(&db), &query("Sky One", "Switch", "auto"), false)
            .unwrap()
            .is_empty()
    );
}

#[test]
fn typed_identifiers_only() {
    for input in [
        "",
        "../1.jpg",
        "%2f",
        "https://example.com/image.jpg",
        "abc-123.jpg",
        "fbd2206e-c21b-4ad0-9cb6-dbe879b681a3.svg",
    ] {
        assert!(!valid_file(input));
    }
    for input in ["0", "01", "-1", "+1", "45?x=3", "9/9", "9999999999999"] {
        assert!(steam_id(input).is_none())
    }
    assert!(steam_id("123").is_some());
    let mut q = query("Elan & Sky", "PC", "auto");
    let db = fixture();
    let hit = &search::find(Some(&db), &q, true).unwrap()[0];
    assert!(hit.exact);
    assert_eq!(hit.front.as_deref(), Some("./art/steam/11122.jpg"));
    q.steam_id = Some("455".into());
    assert!(search::find(Some(&db), &q, true).unwrap().is_empty());
    q.provider = "steam".into();
    assert!(!search::find(None, &q, true).unwrap()[0].exact);
}

#[test]
fn rejects_broken_archives() {
    for bad in [
        "<LaunchBox><Game>",
        "<Other/>",
        "<LaunchBox><Game><Name>&undef;</Name></Game></LaunchBox>",
        "<!DOCTYPE LaunchBox><LaunchBox></LaunchBox>",
    ] {
        let mut db = Connection::open_in_memory().unwrap();
        assert!(catalog::populate(&mut db, Cursor::new(bad)).is_err());
    }
}

#[test]
fn cache_evicts_to_both_limits() {
    let mut db = proxy::init_cache(Connection::open_in_memory().unwrap()).unwrap();
    let picture = |size| Picture {
        mime: "image/jpeg".into(),
        bytes: vec![0; size],
    };
    for (id, size) in [("a", 2), ("b", 2), ("c", 2), ("b", 6)] {
        write(&mut db, id, &picture(size), 7, 2).unwrap()
    }
    assert_eq!(
        db.query_row("SELECT count(*) FROM cache", [], |r| r.get::<_, u32>(0))
            .unwrap(),
        1
    );
    assert_eq!(
        db.query_row("SELECT resource FROM cache", [], |r| r.get::<_, String>(0))
            .unwrap(),
        "b"
    );
}

#[tokio::test]
async fn local_routes_validate_requests_and_reuse_images() {
    use axum::{
        body::{Body, to_bytes},
        http::Request,
    };
    use tower::ServiceExt;
    let mut app = crate::tests::test_app();
    let art = Arc::get_mut(&mut app.art).unwrap();
    art.launchbox = true;
    art.index = Mutex::new(Index::Ready(fixture(), 2));
    let mut cache = proxy::init_cache(Connection::open_in_memory().unwrap()).unwrap();
    let uri = format!("/art/launchbox/{FRONT}");
    write(
        &mut cache,
        &uri[5..],
        &Picture {
            mime: "image/jpeg".into(),
            bytes: vec![1, 2, 3],
        },
        16,
        3,
    )
    .unwrap();
    art.cache = Some(Mutex::new(cache));
    let router = crate::routes(app);
    let image = |site: &str| {
        Request::builder()
            .uri(&uri)
            .header("Host", "localhost")
            .header("Sec-Fetch-Site", site)
            .body(Body::empty())
            .unwrap()
    };
    let response = router.clone().oneshot(image("same-origin")).await.unwrap();
    assert_eq!(response.status(), Code::OK);
    assert_eq!(
        response.headers()["Cross-Origin-Resource-Policy"],
        "same-origin"
    );
    assert_eq!(
        to_bytes(response.into_body(), 1024).await.unwrap().as_ref(),
        &[1, 2, 3]
    );
    assert_eq!(
        router
            .clone()
            .oneshot(image("cross-site"))
            .await
            .unwrap()
            .status(),
        Code::FORBIDDEN
    );
    let post = |body: String| {
        Request::builder()
            .method("POST")
            .uri("/api/art/search")
            .header("Host", "localhost")
            .header("X-Vault-App", "shelfshift")
            .header("Content-Type", "application/json")
            .body(Body::from(body))
            .unwrap()
    };
    for (provider, expected) in [
        ("launchbox", Code::OK),
        ("bad", Code::BAD_REQUEST),
        ("steam", Code::SERVICE_UNAVAILABLE),
    ] {
        let body = json!({"title":"Sky One","platform":"Switch","provider":provider}).to_string();
        let res = router.clone().oneshot(post(body)).await.unwrap();
        assert_eq!(res.status(), expected);
        if expected == Code::OK {
            let json: Value =
                serde_json::from_slice(&to_bytes(res.into_body(), 8192).await.unwrap()).unwrap();
            assert_eq!(json["matches"][0]["exact"], true);
            assert_eq!(json["matches"][0]["box"], format!("./art/launchbox/{BOX}"));
        }
    }
    assert_eq!(
        router
            .oneshot(post("a".repeat(4097)))
            .await
            .unwrap()
            .status(),
        Code::PAYLOAD_TOO_LARGE
    );
}

#[test]
fn validates_and_bounds_pixels() {
    use ::image::{DynamicImage, ImageFormat, load_from_memory};
    let mut bytes = Cursor::new(Vec::new());
    DynamicImage::new_rgb8(1200, 1800)
        .write_to(&mut bytes, ImageFormat::Png)
        .unwrap();
    let result = resize(bytes.get_ref()).unwrap();
    let image = load_from_memory(&result.bytes).unwrap();
    assert!(image.width() <= 768 && image.height() <= 1024);
    assert!(resize(b"<svg></svg>").is_err());
    assert!(resize(b"not an image").is_err());
}

#[tokio::test]
async fn disabled_by_default() {
    use axum::{body::Body, http::Request};
    use tower::ServiceExt;
    let app = crate::tests::test_app();
    for (path, method, body, expected) in [
        ("/api/art/providers", "GET", "", Code::OK),
        (
            "/api/art/search",
            "POST",
            r#"{"title":"Test","platform":"PC","provider":"auto"}"#,
            Code::SERVICE_UNAVAILABLE,
        ),
        ("/art/steam/1.jpg", "GET", "", Code::NOT_FOUND),
    ] {
        let req = Request::builder()
            .method(method)
            .uri(path)
            .header("Host", "localhost")
            .header("X-Vault-App", "shelfshift")
            .header("Content-Type", "application/json")
            .body(Body::from(body))
            .unwrap();
        let res = crate::routes(app.clone()).oneshot(req).await.unwrap();
        assert_eq!(res.status(), expected)
    }
}

/// Optional local smoke check. Place the official Metadata.zip in target/;
/// fetches one cover from each provider and never opens a journal database.
#[tokio::test]
#[ignore = "uses the official catalog and public image endpoints"]
async fn provider_smoke() {
    let mut db = Connection::open_in_memory().unwrap();
    let count = catalog::import_zip("target/metadata.zip", &mut db).unwrap();
    assert!(count > 100000);
    eprintln!("Loaded {count} games");
    for (title, p) in [
        ("Portal 2", "PC"),
        ("Halo: Combat Evolved", "PC"),
        ("Mario Kart 8 Deluxe", "Switch"),
        ("Uncharted 2: Among Thieves", "PS3"),
    ] {
        let hits = search::find(Some(&db), &query(title, p, "auto"), true).unwrap();
        eprintln!("{p}: {title}, {} hits", hits.len());
        assert!(!hits.is_empty());
    }
    let mut art = Art::new(false, false).unwrap();
    let art = Arc::get_mut(&mut art).unwrap();
    art.client = Some(
        reqwest::Client::builder()
            .https_only(true)
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .unwrap(),
    );
    art.launchbox = true;
    art.steam = true;
    let hits = search::find(
        Some(&db),
        &query("Halo: Combat Evolved", "PC", "launchbox"),
        false,
    )
    .unwrap();
    let file = hits[0]
        .front
        .as_deref()
        .unwrap()
        .rsplit('/')
        .next()
        .unwrap();
    art.index = Mutex::new(Index::Ready(db, count));
    for (provider, file) in [("launchbox", file), ("steam", "620.jpg")] {
        let url = source(art, provider, file).unwrap();
        let picture = proxy::get(art, &url).await.unwrap();
        assert!(!picture.bytes.is_empty());
        eprintln!("{provider}: {} thumbnail bytes", picture.bytes.len())
    }
}

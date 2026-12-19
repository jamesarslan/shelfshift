# Private cover art for Shelfshift

The self-hosted Rust server supports optional [LaunchBox Games Database](https://gamesdb.launchbox-app.com/) and [Steam](https://store.steampowered.com/) artwork. Both providers start disabled. Neither integration needs an API key. The public static demo has no artwork server.

## Enable providers

Use a private installation. For Docker Compose, put these settings in the untracked `.env` file beside `compose.yaml`. For a native build, set them in the shell that launches the server.

```dotenv
ART_LAUNCHBOX=1
ART_STEAM=1
```

Set either flag to `0` to disable that provider. Recreate the service to apply changes.

```sh
docker compose up -d --build
docker compose logs -f shelfshift
```

1. Open [Shelfshift](http://localhost:8312/) and select **Real art**. The sliders beside it reopen **Artwork settings** at any time.
2. Wait for the LaunchBox index to finish. The library remains usable during this step. Select **Any region** to favor complete sets of front, spine and box art. Choose a specific region to favor that release when it has a front cover.
3. Select **Enable database art** for exact matches. For manual choices, open a game or physical case and select **Artwork**. Check the platform, edition and region before saving a match.

Compose binds to loopback. Keep the data directory private. See [private network access](README.md#access-from-another-device) before sharing access with another device.

## What the server does

### LaunchBox

On first launch with `ART_LAUNCHBOX=1`, Shelfshift downloads the [official Metadata.zip export](https://gamesdb.launchbox-app.com/Metadata.zip). The [LaunchBox administrator describes this format for external applications](https://forums.launchbox-app.com/topic/30050-tips-and-suggestions-for-games-database/). The server reads only `Metadata.xml` from the archive and builds a local SQLite index. The December 12, 2026 test archive was about 112 MB and contained 193,905 games. Its 52,034 spine images covered only part of the catalog. Totals change with community contributions.

The server matches titles and aliases locally. It normalizes case, punctuation, Latin diacritics and common platform abbreviations. For example, PS Vita and Sony Playstation Vita are equivalent. Switch and Switch 2 remain separate. A generic Xbox entry needs manual review. Automatic selection requires a matching title and system. Ambiguous entries require review unless a Steam App ID identifies the record. Use a manual LaunchBox search with a shorter title fragment to find alternatives.

A match can include a front cover, a spine scan, and a perspective 3D box. The box is a rendered image, unsuitable for wrapping around a 3D object. The index includes reconstructed fronts as a fallback. When a regional edition lacks a spine or perspective box, a world or unmarked image can fill that slot. Always check packaging against your own copy. LaunchBox credits link through [the database-ID route](https://forums.launchbox-app.com/topic/61820-any-chance-we-could-make-the-games-db-urls-match-the-database-game-ids/#comment-384296) because the public details page can use a different number.

### Steam

With `ART_STEAM=1`, the server can fetch a Steam library portrait using a numeric **App ID**. For example, the ID in `store.steampowered.com/app/620/` is `620`. This is separate from the Steam account ID used in [library sync](README.md#optional-steam-library-sync).

For automatic PC matches, also enable LaunchBox. Its local Steam App ID mappings connect verified titles to portraits. For titles without a mapping, choose **Steam** manually, enter the App ID, and review the result. A specific app may lack the expected portrait. Coverage depends on the publisher’s available artwork and the current Steam CDN path.

## Privacy and storage

- Search queries go only to your Shelfshift instance. It uses no external title search, account, API key or journal database for this feature.
- Enabling LaunchBox triggers the catalog download at startup. When your browser requests a missing thumbnail, the corresponding image host receives your server’s network address and a LaunchBox image filename or Steam App ID. A provider could associate that identifier with a game. Following a credit link opens the provider’s site directly.
- The server accepts fixed-format identifiers. It checks LaunchBox filenames against the local catalog, uses fixed HTTPS origins, and refuses upstream redirects. It limits each source image to 12 MiB and 28 megapixels. Decoded JPEG or PNG thumbnails fit inside 768 × 1,024 pixels.
- Three image downloads can run at once. The cache keeps up to 4,096 entries or 256 MiB of image payloads, whichever limit is reached first. SQLite metadata and allocated space are extra. Missing files are cached for ten minutes. A missing image can also mean the provider removed it.
- Your browser stores artwork preferences, overrides and personal uploads separately from the game journal. A journal backup does not include them. Keep copies of original files.
- Provider images and metadata are fetched at runtime. The project’s MITNC-1.0 license covers the project code. Artwork rights remain with their respective owners. Use the private features only with material you are entitled to use. Do not redistribute a populated cache or publish a private catalog.

## Refresh, recover or remove cached data

The server reuses the completed index across restarts. It never schedules a background refresh. To update the catalog, stop Shelfshift, move `data/art-index-v1.sqlite3` aside, then restart with LaunchBox enabled. For a manually supplied catalog, place the official archive at `data/Metadata.zip` before restarting. A local archive takes precedence over a new download. It stays there until you move it. Individual uncached thumbnails still need an internet connection.

To reset just the image cache, stop the service and move `data/art-cache.sqlite3` aside. Leave `data/shelfshift.sqlite3` and its sidecar files intact. In Compose, this directory is `/app/data` on the persistent database volume. Keep the volume when recreating the service.

If indexing fails, check logs, writable space and HTTPS connectivity. The server rejects archives larger than 192 MiB and metadata larger than 1 GiB. It publishes the new index only after a complete import. Fix the issue and restart to retry.

## Developer checks

`cargo test --locked` uses constructed fixtures and runs without artwork network access. To exercise the real catalog and two live thumbnail endpoints, place the official archive in `target/metadata.zip` and run the opt-in test.

```sh
cargo test --release --locked provider_smoke -- --ignored --nocapture
```

The test builds an in-memory index and uses fixed example titles. It never opens a journal or reads library credentials.

# Shelfshift

A personal game library with interactive Three.js shelves, a play journal and a backlog picker.

[Open the live demo](https://jamesarslan.com/fun/shelfshift/) · [Feature guide](FEATURES.md) · [MITNC-1.0 license](LICENSE)

![Shelfshift running with example data](docs/preview.webp)

[Open the 3D showroom](https://jamesarslan.com/fun/shelfshift/#spines) · [Browse physical cases](https://jamesarslan.com/fun/shelfshift/#cases-spines) · [Import a catalog and case inventory](CATALOG.md)

![Spine-out shelf with the selected game facing forward](docs/spines.webp)

## Try it

The live demo needs no account. Changes stay in this browser under the demo site's origin. Use sample data on shared machines. For a private workspace with a persistent database, run your own copy.

## Covers, spines and boxes

Choose **Real art** in the library to switch between the original designs and your own artwork. Open any game or physical case and choose **Artwork** to set its front, spine or box. Images you upload and selections you make stay in that browser, separate from library exports.

For automatic artwork on a private server, follow the [LaunchBox and Steam setup guide](ARTWORK-PROVIDERS.md). Searches use a local title and platform index. You can choose a region, review alternatives and keep the original design for any missing side. The online demo supports local files only.

## Self-host with Docker

```sh
git clone https://github.com/jamesarslan/shelfshift.git
cd shelfshift
docker compose up --build -d
```

Open [localhost:8312](http://localhost:8312/). Compose publishes only on loopback. `docker compose down` stops the app and retains the named database volume. Back up the volume while the service is stopped. Removing the volume deletes your workspace.

## Run from source

Use Node 24, npm, stable Rust (2024 edition) and a C toolchain for bundled SQLite.

```sh
npm ci
npm run build
cargo run --release --locked
```

Run from the checkout root so the server can find `dist/`. The database lives at `data/shelfshift.sqlite3`. Stop the server before copying the whole data directory for a consistent backup. The client stores a single versioned JSON workspace in SQLite. An atomic revision check rejects stale writes and offers a local recovery download. The server limits writes to 12 MiB. Keep a single editing session open for best results.

### Access from another device

This is a **single-owner** app. Anyone with access shares the same data. The default local setup trusts users of your computer. For private network access, put a TLS reverse proxy in front of the loopback port, preserve the Host header, set `APP_HOST` to the hostname without port, and set a long random `APP_PASSWORD`. Sign in as `owner`. Compose reads these from a local, untracked `.env` file. For a native build, set them in the shell. Use HTTPS for Basic authentication. Keep the database and backups private. Do not expose the container port or an unauthenticated service to the internet.

### Optional Steam library sync

Set `STEAM_ID` to your numeric SteamID64 and `STEAM_API_KEY` to your own [Steam Web API key](https://steamcommunity.com/dev/apikey) in the untracked Compose `.env` file or native server environment. Restart the server after changing them. On Linux, native builds require OpenSSL development headers and pkg-config. The Rust server calls [GetOwnedGames](https://partner.steamgames.com/doc/webapi/iplayerservice#GetOwnedGames) over HTTPS. Your game details must be visible to the key. Credentials stay on your server. Only use this with a private instance. Empty or private library responses are rejected to protect your collection.

## Development

```sh
npm run dev
npm test
npm run build
cargo test --locked
```

Vite and any static host use browser storage. The Rust server injects a marker into the built HTML to enable the same-origin SQLite API. You can serve `dist/` under a subdirectory, including GitHub Pages, without configuring an API. Keep the trailing slash on directory URLs. A static demo and a self-hosted copy have independent storage.

## License

MITNC-1.0 © 2026 James Arslan. Third-party dependencies and bundled fonts retain their respective licenses. Provider artwork belongs to its respective owners and is excluded from this license.

# Shelfshift field guide

**Shelfshift brings your games from every platform into one browsable cabinet and helps you choose what to play, remember where you left off and see what you finished.**

Designed for a single collector with a mix of PC, handheld, console and physical games, the app runs with a browser alone or as a private Rust service. [Setup and backup instructions](README.md) cover both modes.

## Try it in three minutes

1. Open **3D showroom**, then **Bookcase** to see a lit, two-row display. Select a case to bring it forward. Select it again to see the game. Swipe, use the arrows or focus the showroom and press the left or right arrow. The 2D preview takes over if WebGL is unavailable.
2. Open **Afterglow**. Record a session, write a note and mark a spoiler. Choose a star rating or add a review. Reopen the title from **Journal** to edit any session.
3. Switch to **Grid** or **List**. Use **Ctrl K** or **⌘ K** to search across titles, genres, stores, platforms, moods, shelves and collection notes. Combine a status tab with **Filters** and a sort order.
4. Bookmark a game to add it to **Play next**. In the default **Shelf order**, drag a game to another position or focus it and press **Alt + ← / →**. The resulting order applies across the collection.
5. Press the plus beside **Shelves** to create a list. A game can belong to multiple lists. Use the pencil beside the shelf name to rename it, change membership or remove the shelf. Removing a shelf preserves its games.
6. Try **Pick for me**. Choose a mood, platform and time to finish. Use **Next pick** to browse the remaining matches.
7. For your own collection, open **Import** and choose **Remove sample games**. This removes the twelve fictional games and their entries, including any edits you made to those samples. You can keep or rename the empty shelves.

### Browse by spine

Open **3D showroom → Spines** in **My library** or **Physical cases**. Each spine carries the platform color, label, title and its position in the current results. Select a spine to slide the case out and turn it toward you. Select the front cover to view the game or the contents of the case. The **Carousel** and **Bookcase** buttons keep the same selection. Use the jump menu for large shelves. The system’s reduced-motion preference switches the cases immediately.

## Real artwork

The original posters and platform spines are the default. **Real art** beside the view selector opens setup on first use. The settings icon beside the switch always opens **Artwork settings**, even with the switch off. Turning the switch off restores the original designs and preserves your choices.

- **Static demo** supports local uploads. Open a game or physical case, select **Artwork**, then choose **Front**, **Spine** or **Box**. Upload a JPG, PNG or WebP up to 10 MB and 25 megapixels. The first upload enables real art for this browser.
- **Private server** can offer LaunchBox and Steam artwork. In **Artwork settings**, choose an available database and preferred region, then select **Enable database art**. This opt-in applies to one browser. The server searches its local index and retrieves artwork by provider ID. **Use saved art only** keeps uploads and manually selected matches visible without automatically searching other games.
- **Front** is the cover in the grid, list, journal and 3D views. **Spine** is the narrow edge seen in the showroom. Horizontal spine scans rotate onto the case. **Box** shows the complete perspective image separately. Enable **Prefer box images in 2D views** to display it where available. Three.js still uses the front and spine independently.
- **Correct a match** by opening **Artwork → Find a match**. Search a title fragment with LaunchBox, change the platform or region, or choose Steam and enter a PC app ID. Check the source and edition. Apply one side or all available images. **Reset** clears a correction. **Use original** or **Hide box** suppresses an unwanted match for that side.

Automatic search uses exact title and platform matches only. Unmatched games, missing sides and unavailable images keep their original designs. Searches and image loads share a three-request limit. Larger shelves request only visible or nearby items. Database credits and available source links appear in the artwork controls. Artwork belongs to its respective owners.

Preferences and manual matches stay in browser storage. Artwork uploads live in this browser’s IndexedDB and never enter the library backup or a milestone. The separate **Choose original** thumbnail in the game editor travels with the library backup. Before switching browsers, keep your original image files. Use **Artwork settings → Manage saved artwork** to remove uploaded images and manual matches across this browser.

## Import your own collection

For an existing list, choose **Import → Paste game titles**, put each title on its own line, then select the shared platform and store. You can repeat this for each system. **Add game** accepts free-text platforms, genres and stores. Upload a local cover or let Shelfshift generate a poster from the title.

For a mixed collection, save a UTF-8 CSV and choose **Import file**. Only `title` is required. `name` is also accepted. Quote values containing commas.

```csv
title,platform,store,status,owned,genre,mood,hours,estimate,rating
"Orbit, Again",PC,GOG,Playing,yes,Puzzle,Chill,2.25,8,4
Northbank,Nintendo Switch,Physical,Backlog,yes,Racing,Quick play,0,5,0
Drift,PlayStation 5,PlayStation,Wishlist,no,Adventure,Story,0,11,0
```

- Status choices are Playing, Backlog, Completed, 100%, Dropped, Wishlist, Replay and Unsorted. **100%** can mean platinum or your chosen completion milestone. Ownership and the play queue are separate fields.
- `hours` means prior time and `estimate` means total story length in hours. Leave an unknown estimate blank. Ratings run from 1 to 5 stars with 0 for unrated.
- Matching CSV and pasted entries use title, platform and store, ignoring case and accents. Existing matches are skipped. A Steam copy and a physical copy can coexist.
- Completed CSV entries use the import date as their last completion. Use **Edit game** to correct it.
- A backup is a full JSON snapshot that replaces the current collection, including custom covers, sessions, shelves, profile and friends’ milestones. Download a copy before switching browsers or restoring. Restoring disables automatic Steam sync until you enable it again.

### Physical cases

**My library** counts playable entries. **Physical cases** counts packages. A double pack can hold two games and the same game can belong to two cases. Open **Island Stories** in the sample collection to see an example. Open any included title, review its game details and close the dialog to return to the package.

Use **New case** to choose games, enter a case title, platform, edition and language. Open a case to edit its contents. Removing it preserves its games and logs. Platform filters on this screen use the package platform. Search includes the case, edition, language, included games and their collection notes. Browse with Grid, List or the 3D showroom. Large showrooms include a jump menu.

For backups, each game may have an optional `boxes` array of objects with string fields `id`, `title`, `platform`, `edition` and `language`. The app groups entries by case ID. An omitted `boxes` field on a Physical game creates one automatic case. An explicit empty array marks an unboxed game. An optional `inventory` field holds up to 3,000 characters of searchable private notes. CSV imports also accept `inventory`. Use `Unsorted` when you have no play history. Collection notes and case details stay out of shared milestone files.

### Steam

A private instance can [configure Steam](README.md#optional-steam-library-sync) for **Sync now** or opt-in **Sync on startup**. The static demo can import a Steam GetOwnedGames JSON response that includes game names. No credentials belong in a file you import.

Steam app IDs identify repeat imports. A first import can also match a manually added PC/Steam title. The import preserves local names, ratings, shelves and logs. Prior time increases only when the Steam total exceeds the current total including logged sessions. Local time never decreases during sync. Steam can include idle time and cannot identify which sessions overlap. Check prior hours if you use multiple trackers. Steam sync never removes a game, and a deleted Steam entry returns on a later sync if the account still owns it.

PlayStation, Nintendo, Xbox, Epic, GOG, retro and custom platforms currently use manual entry or imports. They have no live account connections. Story lengths and moods come from your own records. An optional future metadata adapter could use IGDB or RAWG with server-side credentials, attribution and explicit user consent. The current app makes no background requests to those services.

## Tracking and sharing

| Destination    | Behavior                                                                                                                                                                                                                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| My library     | Switch among a grid, list and interactive Three.js display. Cover art is local. The grid loads 60 games at a time.                                                                                                                                                                                                                          |
| Play next      | A personal queue spanning the collection. Changing status to Playing or a finished state removes a title from this queue.                                                                                                                                                                                                                   |
| Pick for me    | Considers owned games marked Backlog, Playing, Replay or Unsorted. Matches the selected mood and platform, then prioritizes the queue and shorter games. Unknown lengths are excluded under a time limit. Replay uses the full story estimate.                                                                                              |
| Journal        | Dated sessions with duration, notes and spoiler toggles. Logging a backlog, replay or unsorted game moves it to Playing. The time display includes prior hours.                                                                                                                                                                             |
| Year in review | A selected year uses dated sessions and the last completion date for each game. Its completion rate divides finished titles by titles played or finished during that year. All time includes prior hours and measures completion across non-wishlist entries.                                                                               |
| Friends        | Choose Share on a game to download one milestone. Exchange the file yourself and import it into Friends. Milestones contain a display name, title, platform, date, current status, rating, review and spoiler flag. Spoiler text is visible inside the file. The feed updates on import and has no social network or live presence service. |

## Design and data model

Three names considered were **Shelfshift**, **Playfolio** and **Casebound**. Shelfshift reflects the move between flat cover art and physical-looking cases. A charcoal backdrop keeps covers prominent. Lime highlights actions and queued games. Status labels accompany color markers. Space Grotesk provides headings and Manrope handles controls. Both fonts ship locally. The showroom loads on demand, reuses geometry and renders during changes. Motion follows the browser’s reduced-motion preference.

The production service stores one versioned JSON document in the SQLite `workspace` row. This keeps backup and restore portable. The following are logical records inside that document.

| Record          | Fields and relationships                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Library         | Owner display name, games in shelf order, list names, imported feed and Steam startup preference.                                           |
| Game            | Local ID, optional Steam app ID, title, platform, store, genre, mood, cover and date added. A title owned on two platforms has two records. |
| User game entry | On the same game record, status, owned flag, queue flag, estimates, prior minutes, last completion, list memberships and sessions.          |
| Session         | ID, local calendar date, minutes, note and spoiler flag. Sessions belong to one game.                                                       |
| Review          | One current rating, micro-review and spoiler flag on each game.                                                                             |
| Shelf           | Unique name referenced by games. The same game may appear on many shelves.                                                                  |
| Milestone       | A portable snapshot of one player’s shared game and review. Private session logs and cover images stay out of it.                           |

The browser demo uses local storage. Browser quotas vary, and the Rust service caps a write at 12 MiB. A large number of uploaded image covers can reach those limits. Generated posters are drawn from titles and require no image data in the workspace. The free MITNC-1.0 release has no paywall. Optional sponsorships, donations or managed hosting could fund maintenance while leaving all self-hosted features available.

## Development checks

```sh
npm ci
npm test
npm run build
npx playwright install chromium
npm run test:browser
cargo build --locked
npm run test:browser -- --rust
```

The optional Rust browser test creates a fresh workspace under `test-results/`. It verifies real SQLite persistence and the unconfigured Steam response, then simulates a successful Steam API response without credentials. Set `CHROME_CHANNEL=chrome` to use an installed Chrome. See [ARTWORK.md](ARTWORK.md) for the original demo atlas and its prompt.

# Game Jolt publishing

The repository is wired to build a browser build and upload it to Game Jolt from GitHub Actions.

## What the workflow does

`.github/workflows/gamejolt.yml` runs on every push to `main` and on **Actions → Publish to Game Jolt → Run workflow**:

1. Regenerates the Game Jolt PNG artwork from the SVG sources in `artwork/` and commits any changes back to `main`.
2. Builds `game-boy-game-maker-gamejolt.zip` from `index.html`, `styles.css`, `js/` and the icons.
3. Attaches the browser ZIP and artwork PNGs to the workflow run as artifacts.
4. When the repository secrets below are set, uploads the browser build to Game Jolt with Game Jolt's official [GJPush](https://github.com/gamejolt/cli) CLI.

The workflow stays green without secrets: it publishes the artifacts and prints a notice instead of failing.

## One-time Game Jolt setup

1. Create the game page at <https://gamejolt.com/dashboard/games/add>.
   - **Title:** Game Boy Game Maker
   - **Short description / tagline:** Make a tiny Game Boy game in your browser, preview it, and export a real 32 KB `.gb` ROM.
   - **Maturity rating:** All Ages.
   - **Tags:** `#gameboy`, `#pixelart`, `#gamedev`, `#chiptune`, `#platformer`, `#retro`, `#8bit`, `#maker`.
2. Upload the artwork on the game's **Design** tab:
   - **Thumbnail (required):** `artwork/gamejolt-thumbnail.png` — 1280×720, 16:9, PNG.
   - **Header (highly recommended):** `artwork/gamejolt-header.png` — 1280×320, 4:1, PNG.
   - **In-context shots (optional but recommended):** `artwork/gamejolt-screenshot-editor.png` and `artwork/gamejolt-screenshot-play.png` — both 1280×720.
3. On the game's **Builds & Files / Packages** page, create a package (for example, **Browser build**) and note its numeric **package ID** from the page URL.
4. Note the numeric **game ID** from the game's manage page URL.
5. Obtain a **GJPush service API token**. GJPush is Game Jolt's experimental upload CLI and reads the token from `GJPUSH_TOKEN`, `--token`, or `~/.gj/credentials.json`. If your Game Jolt dashboard shows a GJPush / service API token, copy it; otherwise the CLI README says tester tokens are issued by Game Jolt (yariv@gamejolt.com). A normal Game API game token is not the same thing.
6. Add the three repository secrets at <https://github.com/christopherstones57-tech/game-boy-game-maker/settings/secrets/actions>:

   | Secret | Value |
   | --- | --- |
   | `GJPUSH_TOKEN` | GJPush service API token |
   | `GAMEJOLT_GAME_ID` | numeric game ID |
   | `GAMEJOLT_PACKAGE_ID` | numeric package ID |

7. Push to `main`, or run **Actions → Publish to Game Jolt** manually. The optional `release` input overrides the release version; automatic runs use `0.1.<run number>` so every upload has its own semver release.

## Browser build settings

When creating or checking the HTML browser build on Game Jolt, use the **Browser** platform and **HTML**:

- **Width:** `1000`
- **Height:** `750`

The studio is responsive and scrolls inside the embed. GJPush uploads the build as a browser build; if the build's embed size is not filled in on Game Jolt's side, edit the build once in the dashboard and set 1000×750, then publish the release if it starts hidden.

## Manual fallback

If GJPush is unavailable, open the latest workflow run, download the `gamejolt-browser-build` artifact, and upload `game-boy-game-maker-gamejolt.zip` manually through **Builds & Files → Upload Browser Build → HTML**.

## Listing copy

**Game Boy Game Maker**

Make a tiny Game Boy game in your browser, preview it, and export a real 32 KB `.gb` ROM — no installs, accounts or uploads.

Draw 8×8 sprites and tiles, paint 17 platformer levels with six enemy types, notes, hazards, ice, crumbling blocks, conveyor belts and an exit, write a 16-step chiptune with a four-note bass line, and play it right in the page. Then export a genuine battery-backed Game Boy ROM with your levels, art, music, sound effects and saved best score built in.

**Controls:** Left/right moves. A or START jumps. Collect notes for score, avoid hazards and enemies, and reach the Exit. Three hits and it is game over; the best score is saved.

**Tags:** `#gameboy`, `#pixelart`, `#gamedev`, `#chiptune`, `#platformer`, `#retro`, `#8bit`, `#maker`

## Artwork sources

- `artwork/gamejolt-thumbnail.svg` → `artwork/gamejolt-thumbnail.png` (1280×720)
- `artwork/gamejolt-header.svg` → `artwork/gamejolt-header.png` (1280×320)
- `artwork/gamejolt-screenshot-editor.svg` → `artwork/gamejolt-screenshot-editor.png` (1280×720)
- `artwork/gamejolt-screenshot-play.svg` → `artwork/gamejolt-screenshot-play.png` (1280×720)

Regenerate locally with [librsvg](https://gitlab.gnome.org/GNOME/librsvg):

```sh
rsvg-convert -o artwork/gamejolt-thumbnail.png artwork/gamejolt-thumbnail.svg
rsvg-convert -o artwork/gamejolt-header.png artwork/gamejolt-header.svg
rsvg-convert -o artwork/gamejolt-screenshot-editor.png artwork/gamejolt-screenshot-editor.svg
rsvg-convert -o artwork/gamejolt-screenshot-play.png artwork/gamejolt-screenshot-play.svg
```

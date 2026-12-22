# Game Jolt publishing

The game is live at <https://gamejolt.com/games/game-boy-game-maker/1133972> (Early Access, All Ages). The repository is wired to build a browser build and upload it to Game Jolt from GitHub Actions.

## Live on Game Jolt

| Item | Value |
| --- | --- |
| Game page | <https://gamejolt.com/games/game-boy-game-maker/1133972> (game ID `1133972`) |
| Package | Game Boy Game Maker (`1167775`), free |
| Release | `0.1.0`, published with a Browser **HTML** build at 1000×750 |
| Maturity | All Ages |
| Artwork | thumbnail, header and both 1280×720 in-context screenshots uploaded |
| Repository | public: <https://github.com/christopherstones57-tech/game-boy-game-maker> |
| Website link | points at the public FreeMilk site, <https://game-boy-game-maker-mzwp.freemilk.app> |
| Repository secrets | `GAMEJOLT_GAME_ID` and `GAMEJOLT_PACKAGE_ID` set; `GJPUSH_TOKEN` still to add |

The published browser build was uploaded in the Game Jolt dashboard from the ZIP the workflow builds (the `gamejolt-browser-build` artifact). Adding `GJPUSH_TOKEN` as the third repository secret switches automatic uploads on for every future push to `main`. A GJPush token request was emailed to yariv@gamejolt.com from christopherstones57@gmail.com with the profile and game page links; paste the token into that secret when the reply arrives.

## What the workflow does

`.github/workflows/gamejolt.yml` runs on every push to `main` and on **Actions → Publish to Game Jolt → Run workflow**:

1. Regenerates the Game Jolt PNG artwork from the SVG sources in `artwork/` and commits any changes back to `main`.
2. Builds `game-boy-game-maker-gamejolt.zip` from `index.html`, `styles.css`, `js/` and the icons.
3. Attaches the browser ZIP and artwork PNGs to the workflow run as artifacts.
4. When the repository secrets below are set, uploads the browser build to Game Jolt with Game Jolt's official [GJPush](https://github.com/gamejolt/cli) CLI.

The workflow stays green without secrets: it publishes the artifacts and prints a notice instead of failing.

## One-time Game Jolt setup

Steps 1–4 and 6 are done; adding `GJPUSH_TOKEN` in step 5 is all that remains for automatic uploads.

1. Game page — created at <https://gamejolt.com/dashboard/games/add>.
   - **Title:** Game Boy Game Maker
   - **Short description / tagline:** Make a tiny Game Boy game in your browser, preview it, and export a real 32 KB `.gb` ROM.
   - **Maturity rating:** All Ages. Every game needs one before it can be published (Maturity tab → All Ages → Save Maturity Details, then Publish in the sidebar).
   - **Tags:** `#gameboy`, `#pixelart`, `#gamedev`, `#chiptune`, `#platformer`, `#retro`, `#8bit`, `#maker`.
2. Artwork — uploaded on the game's **Design** tab:
   - **Thumbnail (required):** `artwork/gamejolt-thumbnail.png` — 1280×720, 16:9, PNG.
   - **Header (highly recommended):** `artwork/gamejolt-header.png` — 1280×320, 4:1, PNG.
   - **In-context shots (optional but recommended):** `artwork/gamejolt-screenshot-editor.png` and `artwork/gamejolt-screenshot-play.png` — both 1280×720.
3. Package — created on the game's **Packages** page: **Game Boy Game Maker**, free, package ID `1167775`.
4. Game ID — `1133972`, from the game's manage page URL.
5. **GJPush service API token** — still needed. GJPush is Game Jolt's experimental upload CLI and reads the token from `GJPUSH_TOKEN`, `--token`, or `~/.gj/credentials.json`. Its README says tokens are handed out by Game Jolt (yariv@gamejolt.com), and the dashboard does not show one. A normal Game API private key is *not* the same thing: sending it as `Authorization` to `/service-api/push/me` returns "Authorization token is invalid".
6. Repository secrets — add at <https://github.com/christopherstones57-tech/game-boy-game-maker/settings/secrets/actions>:

   | Secret | Value | State |
   | --- | --- | --- |
   | `GJPUSH_TOKEN` | GJPush service API token | **not set** |
   | `GAMEJOLT_GAME_ID` | `1133972` | set |
   | `GAMEJOLT_PACKAGE_ID` | `1167775` | set |

7. Push to `main`, or run **Actions → Publish to Game Jolt** manually. The optional `release` input overrides the release version; automatic runs use `0.1.<run number>` so every upload has its own semver release. With `GJPUSH_TOKEN` empty the workflow still runs green and prints a notice naming the missing secrets.

## Browser build settings

When creating or checking the HTML browser build on Game Jolt, use the **Browser** platform and **HTML**:

- **Width:** `1000`
- **Height:** `750`

The studio is responsive and scrolls inside the embed. GJPush uploads the build as a browser build; if the build's embed size is not filled in on Game Jolt's side, edit the build once in the dashboard and set 1000×750, then publish the release if it starts hidden.

## Manual fallback

If GJPush is unavailable, open the latest workflow run, download the `gamejolt-browser-build` artifact, and upload `game-boy-game-maker-gamejolt.zip` manually through the release's **Upload Browser Build** file input. This is how release `0.1.0` went live: after the ZIP is selected, fill in **Width** `1000` and **Height** `750`, click **Publish Release** and confirm, then publish the game page itself from the manage page's **Publish** button (it stays disabled until the Maturity rating is saved).

## Listing copy

**Game Boy Game Maker**

Make a tiny Game Boy game in your browser, preview it, and export a real 32 KB `.gb` ROM — no installs, accounts or uploads.

Draw 8×8 sprites and tiles, paint 17 wide scrolling platformer levels (twice the width of the screen) with six enemy types, notes, hazards, ice, crumbling blocks, conveyor belts, moving elevators and popping spikes, write a 64-step chiptune with a four-note bass line, and play it right in the page. Then export a genuine battery-backed Game Boy ROM with your levels, art, music, sound effects and saved best score built in.

**Controls:** Left/right moves. A or START jumps. Collect notes for score, avoid hazards and enemies, and reach the Exit. Three hits and a GAME OVER screen shows your score and saved best for 5 seconds before the title returns.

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

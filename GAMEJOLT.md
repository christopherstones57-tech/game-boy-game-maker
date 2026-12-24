# Game Jolt publishing

The game is live at <https://gamejolt.com/games/game-boy-game-maker/1133972> (Early Access, All Ages). The repository is wired to build a browser build and a standalone Windows app (the ZIP with the exe) and upload both to Game Jolt from GitHub Actions.

## Live on Game Jolt

| Item | Value |
| --- | --- |
| Game page | <https://gamejolt.com/games/game-boy-game-maker/1133972> (game ID `1133972`) |
| Package | Game Boy Game Maker (`1167775`), free |
| Release | `0.19.0`, published with a Browser **HTML** build at 1000×750 |
| Maturity | All Ages |
| Artwork | thumbnail, header and both 1280×720 in-context screenshots uploaded |
| Windows download | `GameBoyGameMaker-Windows.zip` (105 MB, portable, x64; extract and run `GameBoyGameMaker-Windows.exe`) built on every push; attached to the **0.19.0** Game Jolt release as the downloadable build, so the game page shows **Play** and **Download** (Windows); the `windows-latest` GitHub Release carries both the ZIP and the plain exe |
| Repository | public: <https://github.com/christopherstones57-tech/game-boy-game-maker> |
| Website link | points at the public FreeMilk site, <https://game-boy-game-maker-mzwp.freemilk.app> |
| Repository secrets | `GAMEJOLT_GAME_ID` and `GAMEJOLT_PACKAGE_ID` set; `GJPUSH_TOKEN` still to add |

Release `0.1.0` was uploaded in the Game Jolt dashboard from the ZIP the workflow builds, `0.2.0` the same way with the ZIP fetched from raw.githubusercontent.com, `0.3.0` (the larger dpad), `0.4.0` (elevators pass through platforms, notes and scenery, and painted elevators show their direction and distance), `0.5.0` (the two-tap Clear game option), `0.6.0` (the Draw wall border button that walls in the current level), `0.7.0` (the optional B fire button, in the preview and the exported ROM), `0.8.0` (the tall 8×16 hero option with three walk frames, shooting from the hero's own row), `0.9.0` (the tall hero switch that shows a live swatch, follows into the art editor and updates its help line), `0.10.0` (option buttons that light up while pressed and switches restored on load) and `0.11.0` (versioned script and stylesheet URLs, build 11 in the footer, so a cached older copy is never run) and `0.12.0` (the Start tile in the level map shows the tall 8×16 hero when it is selected) and `0.13.0` (versioned script and stylesheet URLs bumped to build 12, so a cached older script can never show the 8×8 hero in the Start tile after a publish) and `0.14.0` (shots fired right against a solid block now stop on the block instead of passing through it, in the preview and the exported ROM; build 13) and `0.15.0` (five more 16×16 background blocks — castle, hill, bush, fence and cloud — with their art editor assets, level brushes and ROM tiles, a start screen showing the title, best score, hero and PRESS START TO PLAY, and elevator badges drawn on their elevator tiles; build 15) and `0.16.0` (the Direction and Distance buttons now update the elevator tiles painted in the last stroke, and editing a level map reloads that level in the running preview at once; build 16) the same token-free way — see the procedure above. Release `0.17.0` followed the same token-free way on 23 Dec 2026: moving elevators on the right half of a level (columns 32–39) no longer show up again 32 tiles to the left in the exported ROM while the camera is on the left; build 17, with the refreshed browser ZIP uploaded with **Upload Browser Build** and the Windows ZIP (105 MB) with **Upload Downloadable Build**, **Windows** and **Windows 64-bit** ticked. Release `0.18.0` followed the same token-free way on 23 Dec 2026: respawning after scrolling back from the right end now redraws the whole 32-column background map so far-right blocks no longer stay behind on the left side of the screen, and levels 9–17 load their own level maps and enemy tables instead of a shifted neighbour's; build 18, with the refreshed browser ZIP uploaded with **Upload Browser Build** and the Windows ZIP (105 MB) with **Upload Downloadable Build**, **Windows** and **Windows 64-bit** ticked. Release `0.19.0` followed the same token-free way on 24 Dec 2026: build 19 bumps the versioned stylesheet and script URLs and footer so the fixed level 9–17 map loading and block-column redraw can never be served from an older cache; the refreshed browser ZIP was uploaded with **Upload Browser Build** at 1000×750 and the Windows ZIP (105 MB) with **Upload Downloadable Build**, **Windows** and **Windows 64-bit** ticked, both in the same release on the game page. Adding `GJPUSH_TOKEN` as the third repository secret switches automatic uploads on for every future push to `main`. The Windows exe joined the same `0.16.0` release from the dashboard on 23 Dec 2026 (the `upload` job had skipped it because the token is not set): the exe parts on the `windows-build` branch were fetched into the release edit tab, rebuilt into the exe, uploaded with **Upload Downloadable Build**, **Windows** and **Windows 64-bit** ticked, and the release saved — the game page now shows **Download (105 MB)** with the Windows icon next to **Play**, and the package lists `0.16.0` as 2 builds. A GJPush token request was emailed to yariv@gamejolt.com from christopherstones57@gmail.com with the profile and game page links (a nudge was sent on the same thread the next day); paste the token into that secret when the reply arrives. On 23 Dec 2026 the page's Windows download was switched from the bare exe to `GameBoyGameMaker-Windows.zip` in the same `0.16.0` release, because Chrome/Edge on a Windows laptop held the 105 MB `.exe` download at 100% as an `Unconfirmed….crdownload` file and restarted it from 0 bytes: the old exe build was removed with its build card's remove link, the ZIP was assembled in the release edit tab from the `windows-build` parts and uploaded with **Upload Downloadable Build**, **Windows** and **Windows 64-bit** were ticked on the new card, and the release saved — the Download button now serves the ZIP (105 MB, 110,492,309 bytes, stored, CRC32 `9bff9351`), which extracts to the same `GameBoyGameMaker-Windows.exe`.

## What the workflow does

`.github/workflows/gamejolt.yml` runs on every push to `main` and on **Actions → Publish to Game Jolt → Run workflow**. It has three jobs:

- **publish** (ubuntu) — the browser build:
  1. Regenerates the Game Jolt PNG artwork from the SVG sources in `artwork/` and commits any changes back to `main`.
  2. Builds `game-boy-game-maker-gamejolt.zip` from `index.html`, `styles.css`, `js/` and the icons.
  3. Commits the built ZIP into the repo at `gamejolt/game-boy-game-maker-gamejolt.zip.txt` (`[skip ci]` commit) so it can be fetched from raw.githubusercontent.com later — this is what makes the token-free upload below possible. The `.zip.txt` name is required: FreeMilk's web-app publisher refuses any repo file ending in `.zip`, and the ZIP's identity is restored when the browser build is uploaded.
  4. Attaches the browser ZIP and artwork PNGs to the workflow run as artifacts.
- **windows** (windows-latest) — the standalone app (exe + ZIP):
  1. Renders `artwork/app-icon.svg` to `desktop/build/icon.png` with ImageMagick (the app icon embedded in the exe).
  2. Installs Electron and electron-builder and builds `GameBoyGameMaker-Windows.exe` from `desktop/` as a portable exe (no installer). Only the root `index.html`, `styles.css`, `js/` and the icons are copied into the app.
  3. Wraps the exe in `GameBoyGameMaker-Windows.zip` (stored, so the ZIP is ready instantly) and attaches both files to the run as the `gamejolt-windows-build` artifact. The ZIP is the download to hand out: Chrome and Edge on Windows can hold a large unsigned `.exe` at 100% as an `Unconfirmed….crdownload` file and restart it from 0 bytes, while the ZIP finishes downloading and extracts to the same exe.
  4. Creates or refreshes the `windows-latest` GitHub Release with both the ZIP and the exe, so there is always a plain download link: <https://github.com/christopherstones57-tech/game-boy-game-maker/releases/tag/windows-latest>.
  5. Splits the ZIP into 50 MB parts and force-pushes them with `PARTS.txt` and `SHA256.txt` onto the one-commit `windows-build` branch, so the Game Jolt dashboard can fetch them from raw.githubusercontent.com for a manual **Upload Downloadable Build** (the ZIP) until `GJPUSH_TOKEN` is set.
- **upload** (ubuntu, runs after both): when the repository secrets below are set, downloads the browser ZIP and the exe and uploads both to the same Game Jolt release with Game Jolt's official [GJPush](https://github.com/gamejolt/cli) CLI. The browser ZIP goes first with `--browser` (creating the release); the exe follows without `--browser`, which is GJPush's downloadable desktop build mode — the `.exe` filename marks it as a Windows build. Game Jolt lets one release hold builds for several platforms, so the page keeps the in-browser play and gains the Windows download on the same release.

The workflow stays green without secrets: both builds are still made and attached as artifacts, and the upload job prints a notice instead of failing.

## Windows standalone app (ZIP + exe)

Every push builds `GameBoyGameMaker-Windows.exe` (about 100–120 MB, portable, no installation) on a Windows runner in GitHub Actions. The Electron shell in `desktop/` only opens the root `index.html`, `styles.css` and `js/` in a window, so the Web Audio preview, the saved project, the file inputs and the `.gb` export all behave as they do in the browser; saving the `.gb` opens a Save dialog. Projects and the best score are stored per Windows user. The workflow wraps the exe in `GameBoyGameMaker-Windows.zip` (about the same size) because Chrome and Edge on Windows can hold a 105 MB unsigned `.exe` download at 100% as an `Unconfirmed….crdownload` file and restart it from 0 bytes; the ZIP completes downloading and contains the same `GameBoyGameMaker-Windows.exe` to extract and run.

- **Automatic upload:** with the secrets set, the `upload` job attaches the exe to the same Game Jolt release as the browser build (a GJPush desktop build). Check the new build card in the release edit tab and tick **Windows** and **Windows 64-bit** if it reads `DownloadableIncomplete`; to serve the ZIP instead of the exe, remove that exe build and upload the ZIP from the `windows-build` parts as in the manual steps below. Until `GJPUSH_TOKEN` is set, the `upload` job only prints a notice — nothing is uploaded to Game Jolt automatically.
- **Manual upload (no token):** the Game Jolt page should serve the ZIP (`GameBoyGameMaker-Windows.zip`), not the bare exe: Chrome and Edge on Windows can leave a 105 MB unsigned `.exe` download at 100% as an `Unconfirmed….crdownload` file and restart it from 0 bytes, while the ZIP completes and extracts to the same `GameBoyGameMaker-Windows.exe`. The Game Jolt dashboard's **Upload Downloadable Build** input uploads the file the moment it changes, but the Game Jolt site tab can only download from `raw.githubusercontent.com`: the release download hosts (`release-assets.githubusercontent.com`) are unreachable from the in-app browser (no CORS headers, the fetch fails). So the `windows` job splits the ZIP into 50 MB parts and force-pushes them, with `PARTS.txt` and `SHA256.txt`, onto the `windows-build` branch, which `raw.githubusercontent.com` serves to the dashboard. In the release edit tab (`https://gamejolt.com/dashboard/games/1133972/packages/1167775/releases/<releaseId>/edit`):

  1. Remove the old exe (or any incomplete) download build first with the build card's small remove link (`.card-remove`) next to the exe row.
  2. Run this in the tab with `eval` — it fetches the parts, rebuilds `GameBoyGameMaker-Windows.zip` and hands it to the first **Upload File** input (the **Upload Downloadable Build** one):

     ```js
     const base = 'https://raw.githubusercontent.com/christopherstones57-tech/game-boy-game-maker/windows-build/';
     const names = (await (await fetch(base + 'PARTS.txt')).text()).trim().split('\n');
     const parts = [];
     for (const name of names) {
       const r = await fetch(base + name);
       if (!r.ok) throw new Error(name + ' ' + r.status);
       parts.push(await r.blob());
     }
     const file = new File(parts, 'GameBoyGameMaker-Windows.zip', { type: 'application/zip' });
     const dt = new DataTransfer(); dt.items.add(file);
     const input = document.querySelector('input[type=file]');
     input.files = dt.files;
     input.dispatchEvent(new Event('change', { bubbles: true }));
     ```

     The ~105 MB upload starts at once (a single XHR to `upload.gamejolt.com`); keep the tab open until the build card reads `DownloadableActive` (it shows `DownloadableIncomplete` while the upload or platform choice is unfinished). The fetch of the parts and the upload take a while — run the fetch in the background and check back.
  3. On the new build card tick **Windows 64-bit** (the exe inside the ZIP is x64; tick **Windows** too if you want the plain Windows label), leave **Is Installer?** off (it is a portable exe in the ZIP), then click **Save Release**. If Game Jolt asks for the executable, enter `GameBoyGameMaker-Windows.exe`.
  4. Reload the public game page and check the release offers the Windows download in the same `0.19.0` release as the browser build — the Download button now downloads `GameBoyGameMaker-Windows.zip` (105 MB); extract it and run `GameBoyGameMaker-Windows.exe`.
- Also downloadable without Game Jolt's dashboard: the [`windows-latest` GitHub Release](https://github.com/christopherstones57-tech/game-boy-game-maker/releases/tag/windows-latest) (the ZIP and the exe) and the `gamejolt-windows-build` artifact of the latest workflow run (both files).
- The exe is not code-signed, so Windows shows an "Unknown publisher" SmartScreen warning on first run; players choose **More info → Run anyway**.
- Local build (optional): `cd desktop && npm install && npm run build:win` writes the exe to `desktop/dist/`. The workflow renders the icon with ImageMagick; locally render `artwork/app-icon.svg` to a 512×512 `desktop/build/icon.png` first (for example `rsvg-convert -w 512 -h 512 -o desktop/build/icon.png artwork/app-icon.svg`). Without that PNG the build still works with Electron's default icon.

## Publishing a new release without the GJPush token (the proven browser path)

This is how `0.1.0` and `0.2.0` went live. It needs the repo pushed (so the built ZIP is on `main`) and gamejolt.com signed in as **Stonky73** in the in-app browser. No file downloads, no terminal.

1. **Push to `main`** (or run the workflow) so `gamejolt/game-boy-game-maker-gamejolt.zip.txt` on `main` matches the latest code. Check the workflow passed: `raw.githubusercontent.com` serves the file only after the `[skip ci]` commit lands.
2. **Create the release in the Game Jolt dashboard**: open `https://gamejolt.com/dashboard/games/1133972/packages/1167775` → **New Release**. Game Jolt auto-numbers the version (it bumped `0.1.10` to `0.2.0` — harmless); the edit page URL is `https://gamejolt.com/dashboard/games/1133972/packages/1167775/releases/<releaseId>/edit`. Game Jolt may show a human-verification check here that only the user can pass.
3. **Inject the ZIP into the Upload Browser Build input** (the *second* `input[type=file]`) with `eval` in the release edit tab:

   ```js
   const r = await fetch('https://raw.githubusercontent.com/christopherstones57-tech/game-boy-game-maker/main/gamejolt/game-boy-game-maker-gamejolt.zip.txt');
   const zip = new Uint8Array(await r.arrayBuffer());   // raw.githubusercontent.com sends CORS *
   const file = new File([zip], 'game-boy-game-maker-gamejolt.zip', { type: 'application/zip' });
   const dt = new DataTransfer(); dt.items.add(file);
   const input = document.querySelectorAll('input[type=file]')[1];
   input.files = dt.files;
   input.dispatchEvent(new Event('change', { bubbles: true }));
   ```

4. Fill **Width `1000`** and **Height `750`** (the build otherwise reads `HTMLIncomplete`) and click **Save Build** until it reads `HTMLActive`.
5. Click **Publish Release** → confirm **Yes** → "Release Published". Verify the public game page shows the new **Version:** line.

What does NOT work, learned on 22 Dec 2026: `fetch()` from the FreeMilk site inside the gamejolt.com tab (CORS/load failed); the clipboard bridge `writeText` on the site tab → `readText` on the gamejolt tab (clipboard read denied by the UA); returning the gzipped-base64 ZIP through `eval` (tool results cap at 20 000 characters — the ZIP is ~218 KB base64). Fetching the ZIP from `raw.githubusercontent.com` inside the gamejolt.com tab is the one path that works in a single step.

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

The primary token-free paths are the section above (browser build) and the Windows standalone app section (ZIP + exe). If raw.githubusercontent.com is unavailable, open the latest workflow run, download the `gamejolt-browser-build` artifact, and upload `game-boy-game-maker-gamejolt.zip` manually through the release's **Upload Browser Build** file input. This is how release `0.1.0` went live originally: after the ZIP is selected, fill in **Width** `1000` and **Height** `750`, click **Publish Release** and confirm, then publish the game page itself from the manage page's **Publish** button (it stays disabled until the Maturity rating is saved).

## Listing copy

**Game Boy Game Maker**

Make a tiny Game Boy game in your browser, preview it, and export a real 32 KB `.gb` ROM — no installs, accounts or uploads.

Draw 8×8 sprites and tiles, paint 17 wide scrolling platformer levels (twice the width of the screen) with six enemy types, notes, hazards, ice, crumbling blocks, conveyor belts, moving elevators and popping spikes, write a 64-step chiptune with a four-note bass line, switch on an optional B fire button the player can shoot with, pick a standard 8×8 hero or a taller 8×16 one, and play it right in the page. Then export a genuine battery-backed Game Boy ROM with your levels, art, music, sound effects and saved best score built in.

**Controls:** Left/right moves. A or START jumps. Collect notes for score, avoid hazards and enemies, and reach the Exit. Three hits and a GAME OVER screen shows your score and saved best for 5 seconds before the start screen returns.

**Tags:** `#gameboy`, `#pixelart`, `#gamedev`, `#chiptune`, `#platformer`, `#retro`, `#8bit`, `#maker`

## Artwork sources

- `artwork/gamejolt-thumbnail.svg` → `artwork/gamejolt-thumbnail.png` (1280×720)
- `artwork/gamejolt-header.svg` → `artwork/gamejolt-header.png` (1280×320)
- `artwork/gamejolt-screenshot-editor.svg` → `artwork/gamejolt-screenshot-editor.png` (1280×720)
- `artwork/gamejolt-screenshot-play.svg` → `artwork/gamejolt-screenshot-play.png` (1280×720)
- `artwork/app-icon.svg` → `desktop/build/icon.png` (512×512, rendered by the workflow on every push; the icon embedded in the Windows exe)

Regenerate locally with [librsvg](https://gitlab.gnome.org/GNOME/librsvg):

```sh
rsvg-convert -o artwork/gamejolt-thumbnail.png artwork/gamejolt-thumbnail.svg
rsvg-convert -o artwork/gamejolt-header.png artwork/gamejolt-header.svg
rsvg-convert -o artwork/gamejolt-screenshot-editor.png artwork/gamejolt-screenshot-editor.svg
rsvg-convert -o artwork/gamejolt-screenshot-play.png artwork/gamejolt-screenshot-play.svg
mkdir -p desktop/build && rsvg-convert -w 512 -h 512 -o desktop/build/icon.png artwork/app-icon.svg
```

# Game Boy Game Maker

A browser studio for making a small Game Boy game, hearing it, and exporting a real 32 KB `.gb` ROM.

## Make it
- Title up to 15 characters, shown on the title screen and in the ROM header.
- Two screen styles: **Midnight** and **Classic**.
- Three pace presets: **Chill**, **Normal** and **Rush** (snap the player speed to Slow, Normal and Fast).
- A player speed selector: **Slow** (one tile every 6 frames), **Normal** (4), **Fast** (3) or **Turbo** (2), and a jump height selector from **1 to 4 tiles** — both change how the hero moves in the preview and in the exported ROM.
- A 20×14 platformer map for each of 17 levels: paint solid blocks, jump-through platforms, bouncy pads, ice blocks, crumbling blocks, conveyor belts, notes, hazards, an exit, a game complete block, a start tile and six enemy types: walkers and sprinters pace the floor, chasers and hunters home in on you, while flyers and bouncers sweep the air. Zoom the map (100–400%) and use the scroll bars or Pan mode to work on a small area.
- A 16-step melody sequencer with a C-major note brush, a per-step **Pluck** or **Held** note length, tempo 72–180 BPM, and a bass pattern editor: four low bass notes plus a 16-step trigger grid for pulse 2.
- An 8×8 art editor for the hero (two frames), the shared enemy (two frames), bouncer, sprinter and hunter (two frames each), and every block: solid, platform, bouncy, note, hazard, exit, ice, crumble, belt right, belt left and game complete. **Erase selected art** clears the chosen frame or tile to transparent and **Fill selected art** fills it with the primary ink, so a sprite or tile can be redrawn from scratch.
- A saved best score: the cartridge keeps it in battery-backed RAM and shows it on the title and game-over screens; the browser preview keeps it between visits too.
- A saved project: the title, pace, 17 levels, tune, bass line and art are kept in this browser as you edit. **Save project so far** stores them immediately, **Download backup** saves a `.json` project file, and **Load project file** restores one.

## Play it
Press **START / A** in the preview. Left/right moves and A or START jumps. Collect notes for score and a bright noise blip. Hazards and enemies cost one of three lives and play a lower blip, then return you to Start. Solid blocks stop you; platforms are one-way; bouncy blocks launch you upward. Ice blocks make you slide one extra tile when you let go; crumbling blocks hold briefly underfoot before breaking until the level restarts; conveyor belts carry you left or right while you stand still. Walkers pace the floor and bounce off the screen edges, flyers bob up and down, chasers follow your row, bouncers bounce around the screen diagonally, sprinters race along at two tiles a step and hunters follow you up and down; every moving enemy bounces off solid blocks. Reach the Exit to load the next level, or touch a Game complete block to end the game right away with a GAME COMPLETE screen; clear all 17 levels to win. After game over or a win, press A or START to replay.

The browser preview uses Web Audio to play the melody and bass as square waves plus noise-based note/hurt effects. Pluck notes are short and held notes ring longer. Sound starts after a user gesture (as browsers require). Use **Sound test** or **Enable preview sound** to check the tune without starting a game. **Reset live preview** stops the game and returns the preview to its title screen so the next START / A plays the latest levels, art and tune from level 1.

## Export it
**Export .gb ROM** builds a 32 KB DMG ROM and downloads it. On iPhone, the Build the ROM panel also shows a **Share / save .gb** button that opens the share sheet so the ROM can be saved to Files. The ROM contains:
- A valid MBC1+RAM+BATTERY cartridge header with 8 KB battery-backed SRAM, Nintendo logo and fixed header/global checksums.
- An interrupt-driven VBlank loop with OAM DMA.
- Game code (tile-hop platforming, solid/platform/bouncy/ice/crumble/belt blocks, game complete block, notes, hazards, exits, 17 levels, enemy walkers/flyers/chasers/bouncers/sprinters/hunters, two-frame animation, score, saved high score, three lives, title, GAME COMPLETE and game-over screens).
- A real Game Boy sound engine: pulse 1 for the 16-step melody with short plucks and longer held envelopes, pulse 2 for the editable four-note bass loop and trigger pattern, and noise channel 4 for note/hurt blips.
- Your level maps, animated hero and enemy tiles (shared enemy, bouncer, sprinter and hunter frames), eleven world block tiles, font, screen layout, tune, player speed and jump height.

Run the ROM in any Game Boy emulator or flash cart. The title screen loops the tune immediately; press START or A to play.

## Put it on Game Jolt
Live at <https://gamejolt.com/games/game-boy-game-maker/1133972> (release 0.1.0, browser build playable in the page). Every push to `main` builds a browser ZIP and uploads it to Game Jolt through GJPush when the `GJPUSH_TOKEN`, `GAMEJOLT_GAME_ID` and `GAMEJOLT_PACKAGE_ID` repository secrets are set — `GAMEJOLT_GAME_ID` and `GAMEJOLT_PACKAGE_ID` are set, and adding `GJPUSH_TOKEN` turns automatic uploads on. The listing artwork lives in `artwork/` — a 1280×720 thumbnail, a 1280×320 header and two 1280×720 in-context shots — with SVG sources regenerated to PNG by the workflow. The one-time Game Jolt page, package, secret and listing setup is in [GAMEJOLT.md](GAMEJOLT.md).

# Game Boy Game Maker

A browser studio for making a small Game Boy game, hearing it, and exporting a real 32 KB `.gb` ROM.

## Make it
- Title up to 15 characters, shown on the title screen and in the ROM header.
- Two screen styles: **Midnight** and **Classic**.
- Three paces: **Chill**, **Normal** and **Rush** (changes how quickly the player steps).
- A 20×14 platformer map for each of six levels: paint solid blocks, jump-through platforms, bouncy pads, ice blocks, crumbling blocks, conveyor belts, notes, hazards, an exit, a game complete block, a start tile and three enemy types. Zoom the map (100–400%) and use the scroll bars or Pan mode to work on a small area.
- A 16-step melody sequencer with a C-major note brush, tempo 72–180 BPM, and a bass pattern editor: four low bass notes plus a 16-step trigger grid for pulse 2.
- An 8×8 art editor for the hero (two frames), enemy (two frames), and every block: solid, platform, bouncy, note, hazard, exit, ice, crumble, belt right, belt left and game complete. **Erase all blocks** clears every block tile to transparent and **Fill all blocks** fills every block tile with the primary ink, so a whole set of tiles can be redrawn from scratch.

## Play it
Press **START / A** in the preview. Left/right moves and A or START jumps. Collect notes for score and a bright noise blip. Hazards and enemies cost one of three lives and play a lower blip, then return you to Start. Solid blocks stop you; platforms are one-way; bouncy blocks launch you upward. Ice blocks make you slide one extra tile when you let go; crumbling blocks break underfoot until the level restarts; conveyor belts carry you left or right while you stand still. Reach the Exit to load the next level, or touch a Game complete block to end the game right away with a GAME COMPLETE screen; clear all six levels to win. After game over or a win, press A or START to replay.

The browser preview uses Web Audio to play the melody and bass as square waves plus noise-based note/hurt effects. Sound starts after a user gesture (as browsers require). Use **Sound test** or **Enable preview sound** to check the tune without starting a game.

## Export it
**Export .gb ROM** builds a 32 KB DMG ROM and downloads it. On iPhone, the Build the ROM panel also shows a **Share / save .gb** button that opens the share sheet so the ROM can be saved to Files. The ROM contains:
- A valid cartridge header, Nintendo logo and fixed header/global checksums.
- An interrupt-driven VBlank loop with OAM DMA.
- Game code (tile-hop platforming, solid/platform/bouncy/ice/crumble/belt blocks, game complete block, notes, hazards, exits, six levels, enemy walkers/flyers/chasers, two-frame animation, score, three lives, title, GAME COMPLETE and game-over screens).
- A real Game Boy sound engine: pulse 1 for the 16-step melody, pulse 2 for the editable four-note bass loop and trigger pattern, and noise channel 4 for note/hurt blips.
- Your level maps, animated hero and enemy tiles, eleven world block tiles, font, screen layout and tune.

Run the ROM in any Game Boy emulator or flash cart. The title screen loops the tune immediately; press START or A to play.

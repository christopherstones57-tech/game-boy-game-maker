# Game Boy Game Maker

A browser studio for making a small Game Boy game, hearing it, and exporting a real 32 KB `.gb` ROM.

## Make it
- Title up to 15 characters, shown on the title screen and in the ROM header.
- Two screen styles: **Midnight** and **Classic**.
- Three paces: **Chill**, **Normal** and **Rush** (changes how often beats arrive).
- A 16-step melody sequencer with a C-major note brush, tempo 72–180 BPM, and a bass pattern editor: four low bass notes plus a 16-step trigger grid for pulse 2.
- Two 8×8 sprite editors for the player and the falling collectible.

## Play it
Press **START / A** in the preview. Arrow keys or the on-screen ◀ ▶ buttons move the player. Catch falling beats with the player for a point and a bright noise blip. A miss costs one of three lives and plays a lower blip. After three misses, press A or START to replay.

The browser preview uses Web Audio to play the melody and bass as square waves plus noise-based catch/miss effects. Sound starts after a user gesture (as browsers require). Use **Sound test** or **Enable preview sound** to check the tune without starting a game.

## Export it
**Export .gb ROM** builds a 32 KB DMG ROM and downloads it. On iPhone, the Build the ROM panel also shows a **Share / save .gb** button that opens the share sheet so the ROM can be saved to Files. The ROM contains:
- A valid cartridge header, Nintendo logo and fixed header/global checksums.
- An interrupt-driven VBlank loop with OAM DMA.
- Game code (player movement, three falling notes, collision, score, three lives, title and game-over screens).
- A real Game Boy sound engine: pulse 1 for the 16-step melody, pulse 2 for the editable four-note bass loop and trigger pattern, and noise channel 4 for catch/miss blips.
- Your custom sprite tiles, font, screen layout and tune.

Run the ROM in any Game Boy emulator or flash cart. The title screen loops the tune immediately; press START or A to play.

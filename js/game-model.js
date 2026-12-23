/* Shared game model: sound data, difficulty, tile sprites and screen rows.
   Both the browser preview and the ROM builder use this, so they stay in sync. */
(function (global) {
  'use strict';

  var GBM = global.GBM = global.GBM || {};

  var TITLE_MAX = 15;
  var DEFAULT_TITLE = 'BEAT CATCHER';

  // 0 = rest, 1..15 = C major scale from C4 to C6.
  var NOTE_NAMES = ['REST', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'];
  var MELODY_FREQS = [0, 261.63, 293.66, 329.63, 349.23, 392.00, 440.00, 493.88, 523.25, 587.33, 659.25, 698.46, 783.99, 880.00, 987.77, 1046.50];
  // Four bass slots select from this low-note palette for pulse 2.
  var BASS_NOTE_NAMES = ['C2', 'D2', 'E2', 'G2', 'A2', 'C3', 'D3', 'E3', 'G3', 'A3'];
  var BASS_FREQS = [65.41, 73.42, 82.41, 98.00, 110.00, 130.81, 146.83, 164.81, 196.00, 220.00];
  var DEFAULT_BASS_NOTES = [5, 3, 5, 3]; // C3, G2, C3, G2

  var TUNE_STEPS = 64; // 64-step melody loop (four 16-step phrases)

  var DEFAULT_BASS_TRIGGERS = [
    1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0,
    1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0,
    1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0,
    1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0
  ];

  // A 64-step C-major hook: phrase A, phrase B, phrase A again, then a climb.
  var DEFAULT_TUNE = [
    8, 0, 10, 12, 0, 10, 9, 0, 8, 10, 0, 12, 13, 0, 12, 0,
    10, 0, 9, 8, 0, 10, 12, 0, 10, 9, 0, 8, 9, 0, 10, 0,
    8, 0, 10, 12, 0, 10, 9, 0, 8, 10, 0, 12, 13, 0, 12, 0,
    12, 0, 13, 12, 0, 10, 12, 0, 13, 0, 15, 13, 0, 12, 10, 0
  ];
  // 0 = short pluck, 1 = held note (slower envelope, longer ring).
  var DEFAULT_TUNE_HOLDS = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
  ];

  // Player speed presets: frames the hero waits between tile steps.
  var SPEEDS = {
    slow: { key: 'slow', label: 'Slow', moveDelay: 6, blurb: 'Slow: one tile every 6 frames.' },
    normal: { key: 'normal', label: 'Normal', moveDelay: 4, blurb: 'Normal: one tile every 4 frames.' },
    fast: { key: 'fast', label: 'Fast', moveDelay: 3, blurb: 'Fast: one tile every 3 frames.' },
    turbo: { key: 'turbo', label: 'Turbo', moveDelay: 2, blurb: 'Turbo: one tile every 2 frames.' }
  };

  // Pace presets snap the player speed to Slow, Normal or Fast.
  var DIFFICULTY = {
    chill: { key: 'chill', label: 'Chill', speed: 'slow', blurb: 'Chill: slower footing across the platforms.' },
    normal: { key: 'normal', label: 'Normal', speed: 'normal', blurb: 'Normal: a steady step across the platforms.' },
    rush: { key: 'rush', label: 'Rush', speed: 'fast', blurb: 'Rush: quick footing across the platforms.' }
  };

  var DEFAULT_SPEED = 'normal';
  var JUMP_MIN = 1;
  var JUMP_MAX = 4;
  var DEFAULT_JUMP_HEIGHT = 2;
  var BOUNCE_MULTIPLIER = 3; // bouncy blocks launch three times the jump height

  var LEVEL_COUNT = 17;
  var LEVEL_WIDTH = 40; // 40 tiles wide (two screens); the camera scrolls sideways
  var LEVEL_HEIGHT = 14;
  var VIEW_WIDTH = 20; // visible tiles across the 160-pixel screen

  // Elevator blocks: 4 directions x 8 travel distances. A painted elevator
  // tile stores its direction and distance in its level code.
  // Code = ELEVATOR_CODE_BASE + dir * ELEVATOR_DIST_MAX + (distance - 1).
  var ELEVATOR_CODE_BASE = 19;
  var ELEVATOR_DIST_MAX = 8;
  var ELEVATOR_DIRS = [
    { dir: 0, key: 'up', label: 'Up', dx: 0, dy: -1 },
    { dir: 1, key: 'down', label: 'Down', dx: 0, dy: 1 },
    { dir: 2, key: 'left', label: 'Left', dx: -1, dy: 0 },
    { dir: 3, key: 'right', label: 'Right', dx: 1, dy: 0 }
  ];
  var ELEVATOR_SHADOW_CODE = ELEVATOR_CODE_BASE; // cell marker while an elevator moves
  var ELEVATOR_STEP_FRAMES = 40; // one elevator tile step every 40 frames
  var ELEVATOR_SLOTS = 8; // elevators that move in the exported ROM (more stay still)
  // Animated spike block: pops up for half of every 2-second cycle.
  var SPIKE_CODE = ELEVATOR_CODE_BASE + ELEVATOR_DIRS.length * ELEVATOR_DIST_MAX; // 51
  var SPIKE_PERIOD = 120; // frames in one down + up cycle
  var SPIKE_UP_AT = 60; // frame in the cycle when the spikes pop up

  // Eight 16x16 background blocks (2x2 tiles each) that the hero and enemies
  // pass freely in front of. Codes 52..83 hold the four quadrant tiles.
  var BG_BLOCK_CODE_BASE = SPIKE_CODE + 1; // 52
  var BG_BLOCK_COUNT = 8;
  var BG_TILE_COUNT = BG_BLOCK_COUNT * 4;

  function bgBlockCode(block, quadrant) {
    return BG_BLOCK_CODE_BASE + block * 4 + quadrant;
  }

  function isBgBlockCode(code) {
    return code >= BG_BLOCK_CODE_BASE && code < BG_BLOCK_CODE_BASE + BG_TILE_COUNT;
  }

  function bgBlockIndexForBrush(code) {
    if (!isBgBlockCode(code) || (code - BG_BLOCK_CODE_BASE) % 4 !== 0) return -1;
    return (code - BG_BLOCK_CODE_BASE) / 4;
  }

  function elevatorCode(dir, dist) {
    var d = clampInt(dir, 0, ELEVATOR_DIRS.length - 1, 0);
    var n = clampInt(dist, 1, ELEVATOR_DIST_MAX, 1);
    return ELEVATOR_CODE_BASE + d * ELEVATOR_DIST_MAX + (n - 1);
  }

  function isElevatorCode(code) {
    return code >= ELEVATOR_CODE_BASE && code < SPIKE_CODE;
  }

  function decodeElevator(code) {
    var n = code - ELEVATOR_CODE_BASE;
    return { dir: n >> 3, dist: (n & 7) + 1 };
  }

  // Level enemy tiles: map code -> enemy type, art frames and palette letter.
  // Walker, flyer and chaser share the default enemy frames; bouncer,
  // sprinter and hunter each have their own two animation frames.
  var ENEMY_BRUSHES = [
    { code: 8, type: 1, label: 'Walker', letter: 'W', frames: ['enemy0', 'enemy1'] },
    { code: 9, type: 2, label: 'Flyer', letter: 'F', frames: ['enemy0', 'enemy1'] },
    { code: 10, type: 3, label: 'Chaser', letter: 'C', frames: ['enemy0', 'enemy1'] },
    { code: 16, type: 4, label: 'Bouncer', letter: 'B', frames: ['bouncer0', 'bouncer1'] },
    { code: 17, type: 5, label: 'Sprinter', letter: 'S', frames: ['sprinter0', 'sprinter1'] },
    { code: 18, type: 6, label: 'Hunter', letter: 'H', frames: ['hunter0', 'hunter1'] }
  ];

  // Codes painted in the level editor.
  // 0 empty, 1 solid, 2 platform, 3 bouncy, 4 note, 5 hazard,
  // 6 exit, 7 start, 8 walker, 9 flyer, 10 chaser,
  // 11 ice, 12 crumble, 13 belt right, 14 belt left, 15 game complete,
  // 16 bouncer, 17 sprinter, 18 hunter, 19..50 elevators (dir + distance),
  // 51 animated spikes, 52..83 eight 16x16 background blocks (2x2 tiles each).
  var LEVEL_BRUSHES = [
    { code: 0, label: 'Empty' },
    { code: 1, label: 'Solid' },
    { code: 2, label: 'Platform' },
    { code: 3, label: 'Bounce' },
    { code: 4, label: 'Note' },
    { code: 5, label: 'Hazard' },
    { code: 6, label: 'Exit' },
    { code: 7, label: 'Start' }
  ];
  for (var enemyIndex = 0; enemyIndex < ENEMY_BRUSHES.length; enemyIndex++) {
    LEVEL_BRUSHES.push({ code: ENEMY_BRUSHES[enemyIndex].code, label: ENEMY_BRUSHES[enemyIndex].label });
  }
  LEVEL_BRUSHES.push(
    { code: 11, label: 'Ice' },
    { code: 12, label: 'Crumble' },
    { code: 13, label: 'Belt right' },
    { code: 14, label: 'Belt left' },
    { code: 15, label: 'Game complete' },
    { code: ELEVATOR_CODE_BASE, label: 'Elevator' },
    { code: SPIKE_CODE, label: 'Spikes' },
    { code: BG_BLOCK_CODE_BASE, label: 'Back house' },
    { code: BG_BLOCK_CODE_BASE + 4, label: 'Back tree' },
    { code: BG_BLOCK_CODE_BASE + 8, label: 'Back rock' },
    { code: BG_BLOCK_CODE_BASE + 12, label: 'Back castle' },
    { code: BG_BLOCK_CODE_BASE + 16, label: 'Back hill' },
    { code: BG_BLOCK_CODE_BASE + 20, label: 'Back bush' },
    { code: BG_BLOCK_CODE_BASE + 24, label: 'Back fence' },
    { code: BG_BLOCK_CODE_BASE + 28, label: 'Back cloud' }
  );

  function enemyBrushForCode(code) {
    for (var i = 0; i < ENEMY_BRUSHES.length; i++) {
      if (ENEMY_BRUSHES[i].code === code) return ENEMY_BRUSHES[i];
    }
    return null;
  }

  function enemyBrushForType(type) {
    for (var i = 0; i < ENEMY_BRUSHES.length; i++) {
      if (ENEMY_BRUSHES[i].type === type) return ENEMY_BRUSHES[i];
    }
    return null;
  }

  function enemyTypeForCode(code) {
    var brush = enemyBrushForCode(code);
    return brush ? brush.type : 0;
  }

  // Level codes -> Game Boy BG tile index (0 = empty; enemies are sprites).
  // World tiles are 11 blocks plus the elevator tile and two spike frames.
  var LEVEL_TILE_BASE = 60;
  var ELEVATOR_TILE = LEVEL_TILE_BASE + 11; // 71
  var SPIKE_DOWN_TILE = LEVEL_TILE_BASE + 12; // 72
  var SPIKE_TILE = LEVEL_TILE_BASE + 13; // 73
  var WORLD_TILE_COUNT = 14; // solid, platform, bouncy, note, hazard, exit, ice, crumble, belt right, belt left, game complete, elevator, spikes down, spikes up
  var ACTOR_TILE_COUNT = 11; // hero A/B/C, shared enemy A/B, bouncer A/B, sprinter A/B, hunter A/B
  var BG_TILE_BASE = LEVEL_TILE_BASE + WORLD_TILE_COUNT + ACTOR_TILE_COUNT; // 85..116
  var LEVEL_BG_TILES = [0, 60, 61, 62, 63, 64, 65, 0, 0, 0, 0, 66, 67, 68, 69, 70, 0, 0, 0];
  for (var levelTileCode = ELEVATOR_CODE_BASE; levelTileCode < SPIKE_CODE; levelTileCode++) {
    LEVEL_BG_TILES[levelTileCode] = ELEVATOR_TILE;
  }
  LEVEL_BG_TILES[SPIKE_CODE] = SPIKE_TILE;
  for (var bgCode = BG_BLOCK_CODE_BASE; bgCode < BG_BLOCK_CODE_BASE + BG_TILE_COUNT; bgCode++) {
    LEVEL_BG_TILES[bgCode] = BG_TILE_BASE + (bgCode - BG_BLOCK_CODE_BASE);
  }

  // The shot a player fires with B. Kept as 8x8 pixel art so the preview and
  // the exported ROM draw exactly the same sprite (VRAM tile BULLET_TILE).
  var BULLET_TILE = BG_TILE_BASE + BG_TILE_COUNT;
  function defaultBulletGrid() {
    return [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 1, 1, 0, 0, 0],
      [0, 0, 1, 2, 2, 1, 0, 0],
      [0, 1, 2, 3, 3, 2, 1, 0],
      [0, 1, 2, 3, 3, 2, 1, 0],
      [0, 0, 1, 2, 2, 1, 0, 0],
      [0, 0, 0, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ];
  }

  // A second, taller hero: three 8-pixel-wide by 16-pixel-high frames, each two
  // 8x8 tiles stacked. Its feet stay in the hero's tile cell, so the shot still
  // leaves from the hero's own row and reaches the enemies standing on it.
  var TALL_HERO_TILE_BASE = BULLET_TILE + 1; // 98
  var TALL_HERO_TILE_COUNT = 6; // three frames, upper and lower tile each
  var TALL_HERO_FRAMES = 3;
  function defaultTallHeroGrids() {
    // Head, torso and arms (rows 0-12) are shared; only the legs differ, so the
    // three frames read as stride, pass, opposite stride. The arms and hands sit
    // in the lower tile (rows 8-11), the row the shot fires along.
    var top = [
      [0, 0, 1, 1, 1, 1, 0, 0],
      [0, 1, 2, 3, 3, 2, 1, 0],
      [0, 1, 2, 2, 2, 2, 1, 0],
      [0, 1, 1, 2, 2, 1, 1, 0],
      [0, 0, 1, 1, 1, 1, 0, 0],
      [0, 1, 2, 2, 2, 2, 1, 0],
      [1, 1, 2, 2, 2, 2, 1, 1],
      [1, 2, 2, 3, 3, 2, 2, 1],
      [1, 2, 2, 3, 3, 2, 2, 1],
      [1, 2, 2, 2, 2, 2, 2, 1],
      [0, 1, 2, 2, 2, 2, 1, 0],
      [0, 1, 2, 2, 2, 2, 1, 0],
      [0, 0, 1, 2, 2, 1, 0, 0]
    ];
    var legs = [
      [
        [0, 1, 1, 0, 0, 1, 1, 0],
        [0, 1, 0, 0, 0, 0, 1, 0],
        [1, 1, 0, 0, 0, 0, 1, 1]
      ],
      [
        [0, 0, 1, 0, 0, 1, 0, 0],
        [0, 0, 1, 0, 0, 1, 0, 0],
        [0, 1, 1, 0, 0, 1, 1, 0]
      ],
      [
        [0, 1, 1, 0, 0, 1, 1, 0],
        [0, 0, 1, 0, 1, 0, 0, 0],
        [0, 0, 1, 1, 1, 1, 0, 0]
      ]
    ];
    var out = [];
    for (var f = 0; f < TALL_HERO_FRAMES; f++) out.push(top.concat(legs[f]));
    return out;
  }

  var THEMES = {
    midnight: {
      key: 'midnight',
      label: 'Midnight',
      bgp: 0x1B,
      obp: 0x90,
      pageBg: '#10130e',
      bg: '#0d100b',
      fg: '#f2ecd8',
      bgShades: { 0: '#0d100b', 1: '#666a58', 2: '#a4a692', 3: '#f2ecd8' },
      spriteShades: { 1: '#f2ecd8', 2: '#a4a692', 3: '#666a58' }
    },
    classic: {
      key: 'classic',
      label: 'Classic',
      bgp: 0xE4,
      obp: 0x6C,
      pageBg: '#e0efc8',
      bg: '#e0efc8',
      fg: '#0f180c',
      bgShades: { 0: '#e0efc8', 1: '#9bbc7a', 2: '#53623f', 3: '#0f180c' },
      spriteShades: { 1: '#0f180c', 2: '#53623f', 3: '#9bbc7a' }
    }
  };

  function defaultPlayerGrid() {
    return [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 1, 0, 0, 0, 0, 1, 0],
      [0, 1, 2, 2, 2, 2, 1, 0],
      [0, 1, 2, 3, 3, 2, 1, 0],
      [1, 2, 2, 2, 2, 2, 2, 1],
      [1, 2, 2, 1, 1, 2, 2, 1],
      [0, 1, 2, 2, 2, 2, 1, 0],
      [0, 0, 1, 1, 1, 1, 0, 0]
    ];
  }

  function defaultNoteGrid() {
    return [
      [0, 0, 0, 1, 1, 0, 0, 0],
      [0, 0, 1, 2, 2, 1, 0, 0],
      [0, 1, 2, 3, 3, 2, 1, 0],
      [1, 2, 3, 2, 2, 3, 2, 1],
      [1, 2, 3, 2, 2, 3, 2, 1],
      [0, 1, 2, 3, 3, 2, 1, 0],
      [0, 0, 1, 2, 2, 1, 0, 0],
      [0, 0, 0, 1, 1, 0, 0, 0]
    ];
  }

  // Convert a frequency in Hz to an 11-bit Game Boy channel register value.
  function gbFreqValue(hz) {
    if (!hz) return 0;
    var value = Math.round(2048 - 131072 / hz);
    if (value < 0) value = 0;
    if (value > 2047) value = 2047;
    return value & 0x7FF;
  }

  function clampInt(value, min, max, fallback) {
    var n = Number(value);
    if (!isFinite(n)) n = fallback;
    n = Math.round(n);
    if (n < min) n = min;
    if (n > max) n = max;
    return n;
  }

  function cloneGrid(grid) {
    return cloneGridSize(grid, 8);
  }

  function cloneGridSize(grid, size) {
    return cloneGridShape(grid, size, size);
  }

  // Copy a grid to an exact rows-by-columns shape, keeping any extra rows
  // (a tall 8x16 sprite) and clearing anything outside it.
  function cloneGridShape(grid, rows, cols) {
    var out = [];
    for (var y = 0; y < rows; y++) {
      var row = [];
      for (var x = 0; x < cols; x++) {
        var v = grid && grid[y] && grid[y][x] ? Number(grid[y][x]) : 0;
        row.push((v >= 0 && v <= 3) ? (v | 0) : 0);
      }
      out.push(row);
    }
    return out;
  }

  function levelCharToCode(ch) {
    if (ch === '#') return 1;
    if (ch === '-') return 2;
    if (ch === '=') return 3;
    if (ch === '*') return 4;
    if (ch === '^') return 5;
    if (ch === 'E') return 6;
    if (ch === 'P') return 7;
    if (ch === 'W') return 8;
    if (ch === 'F') return 9;
    if (ch === 'C') return 10;
    if (ch === 'I') return 11;
    if (ch === 'X') return 12;
    if (ch === '>') return 13;
    if (ch === '<') return 14;
    if (ch === 'G') return 15;
    if (ch === 'B') return 16;
    if (ch === 'S') return 17;
    if (ch === 'H') return 18;
    return 0;
  }

  function parseLevelRows(rows) {
    var out = [];
    for (var y = 0; y < LEVEL_HEIGHT; y++) {
      var row = [];
      var text = rows && rows[y] != null ? String(rows[y]) : '';
      for (var x = 0; x < LEVEL_WIDTH; x++) {
        row.push(levelCharToCode(text.charAt(x)));
      }
      out.push(row);
    }
    return out;
  }

  function makeDefaultLevel(index) {
    var level = [];
    for (var y = 0; y < LEVEL_HEIGHT; y++) {
      var row = [];
      for (var x = 0; x < LEVEL_WIDTH; x++) row.push(0);
      level.push(row);
    }
    function set(x, y, code) {
      if (x >= 0 && x < LEVEL_WIDTH && y >= 0 && y < LEVEL_HEIGHT) level[y][x] = code;
    }
    function setBgBlock(x, y, block) {
      for (var by = 0; by < 2; by++) {
        for (var bx = 0; bx < 2; bx++) set(x + bx, y + by, bgBlockCode(block, by * 2 + bx));
      }
    }

    // Ground across the whole 40-tile width.
    for (var gx = 0; gx < LEVEL_WIDTH; gx++) set(gx, 13, 1);
    // One-way platforms in the left and right halves.
    for (var p1 = 4; p1 <= 7; p1++) set(p1, 11, 2);
    for (var p2 = 13; p2 <= 16; p2++) set(p2, 11, 2);
    for (var p3 = 8; p3 <= 11; p3++) set(p3, 9, 2);
    for (var p4 = 4; p4 <= 6; p4++) set(p4, 7, 2);
    for (var p5 = 14; p5 <= 16; p5++) set(p5, 7, 2);
    for (var p6 = 24; p6 <= 27; p6++) set(p6, 11, 2);
    for (var p7 = 33; p7 <= 36; p7++) set(p7, 11, 2);
    for (var p8 = 28; p8 <= 31; p8++) set(p8, 9, 2);
    for (var p9 = 24; p9 <= 26; p9++) set(p9, 7, 2);
    for (var p10 = 34; p10 <= 36; p10++) set(p10, 7, 2);

    // Notes on the platforms, five in each half.
    set(5, 10, 4);
    set(14, 10, 4);
    set(9, 8, 4);
    set(5, 6, 4);
    set(15, 6, 4);
    set(25, 10, 4);
    set(34, 10, 4);
    set(29, 8, 4);
    set(25, 6, 4);
    set(35, 6, 4);

    set(1, 12, 7); // start
    set(38, 12, 6); // exit at the far right of the wide level

    if (index === 0) {
      set(12, 12, 8); // walker on the ground
      set(28, 12, 8); // walker in the right half
      setBgBlock(10, 11, 0); // background house: the hero runs in front
      setBgBlock(20, 11, 1); // background tree
      setBgBlock(30, 11, 2); // background rock
    } else if (index === 1) {
      set(9, 12, 5); // hazard
      set(10, 4, 9); // flyer
      set(4, 4, 16); // bouncer
      set(11, 13, 11); // ice on the ground
      set(6, 12, SPIKE_CODE); // popping spikes on the ground
      set(26, 12, 8); // walker in the right half
      set(30, 4, 9); // flyer in the right half
    } else if (index === 2) {
      set(9, 12, 5);
      set(6, 12, 8);
      set(14, 12, 10); // chaser
      set(15, 11, 12); // crumble platform
      set(12, 12, elevatorCode(0, 3)); // elevator riding up 3 tiles
      set(28, 12, 8); // walker in the right half
    } else if (index === 3) {
      set(6, 11, 3); // bouncy platform
      set(12, 12, 5);
      set(15, 10, 8); // walker on a platform
      set(10, 4, 9);
      set(4, 12, 17); // sprinter on the ground
      set(14, 11, 13); // belt right
      set(26, 12, 8); // walker in the right half
      set(30, 4, 9); // flyer in the right half
    } else if (index === 4) {
      set(9, 9, 3); // bouncy platform
      set(7, 12, 5);
      set(14, 12, 10);
      set(10, 4, 9);
      set(4, 6, 18); // hunter patrolling the air
      set(10, 9, 14); // belt left
      set(28, 12, 8); // walker in the right half
      set(36, 4, 16); // bouncer in the right half
    } else {
      set(6, 11, 3);
      set(15, 11, 3);
      set(7, 12, 5);
      set(12, 12, 5);
      set(16, 12, 10);
      set(15, 10, 8);
      set(10, 4, 9);
      set(5, 11, 12); // crumble platform
      set(8, 13, 11); // ice on the ground
      set(15, 5, 15); // game complete block above the top platform
      set(26, 12, 8); // walker in the right half
      set(30, 4, 9); // flyer in the right half
      if (index >= 8) set(22, 12, elevatorCode(0, 3)); // right-half elevator
      if (index >= 6) {
        // Later levels add the newer enemies and a few extra hazards.
        var extra = (index - 6) % 4;
        if (extra === 0) {
          set(4, 12, 17); // sprinter
        } else if (extra === 1) {
          set(4, 6, 18); // hunter
        } else if (extra === 2) {
          set(12, 4, 16); // bouncer
        } else {
          set(4, 12, 17); // sprinter
          set(12, 4, 16); // bouncer
        }
        if (index >= 10) set(9, 12, 5); // extra hazard
        if (index >= 13) set(4, 4, 16); // extra bouncer
      }
    }

    // New background scenery on the later levels: castle, hill, bush, fence
    // and cloud, alongside the starter level's house, tree and rock.
    if (index === 1) {
      setBgBlock(18, 11, 3); // castle
      setBgBlock(18, 3, 7); // cloud
    } else if (index === 2) {
      setBgBlock(18, 11, 4); // hill
    } else if (index === 3) {
      setBgBlock(18, 11, 5); // bush
    } else if (index === 4) {
      setBgBlock(18, 11, 6); // fence
    } else if (index >= 5) {
      var bgPick = (index - 5) % 5;
      if (bgPick === 4) setBgBlock(18, 3, 7); // cloud
      else setBgBlock(18, 11, 3 + bgPick); // castle, hill, bush or fence
    }
    return level;
  }

  function defaultLevels() {
    var out = [];
    for (var i = 0; i < LEVEL_COUNT; i++) out.push(makeDefaultLevel(i));
    return out;
  }

  function normalizeLevel(level) {
    var out = [];
    for (var y = 0; y < LEVEL_HEIGHT; y++) {
      var row = [];
      var srcRow = level && level[y];
      var isStringRow = typeof srcRow === 'string';
      for (var x = 0; x < LEVEL_WIDTH; x++) {
        var value = 0;
        if (isStringRow) {
          value = levelCharToCode(srcRow.charAt(x));
        } else if (srcRow) {
          value = Number(srcRow[x]);
        }
        if (!isFinite(value)) value = 0;
        value = Math.round(value);
        if (value < 0 || value > LEVEL_BG_TILES.length - 1) value = 0;
        row.push(value | 0);
      }
      out.push(row);
    }
    return out;
  }

  function makeLevelBgMap(level) {
    var map = new Uint8Array(LEVEL_WIDTH * LEVEL_HEIGHT);
    for (var y = 0; y < LEVEL_HEIGHT; y++) {
      for (var x = 0; x < LEVEL_WIDTH; x++) {
        var code = level[y][x] | 0;
        var tile = LEVEL_BG_TILES[code];
        map[y * LEVEL_WIDTH + x] = tile == null ? 0 : tile;
      }
    }
    return map;
  }

  function findLevelStart(level) {
    for (var y = 0; y < LEVEL_HEIGHT; y++) {
      for (var x = 0; x < LEVEL_WIDTH; x++) {
        if (level[y][x] === 7) return { x: x, y: y };
      }
    }
    return { x: 1, y: 12 };
  }

  function defaultBgHouseGrid() {
    return [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 1, 1, 2, 2, 1, 1, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 1, 1, 2, 2, 2, 2, 1, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 1, 1, 0, 0, 0],
      [0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 0, 0],
      [0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 0],
      [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
      [0, 0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0, 0],
      [0, 0, 1, 2, 3, 3, 2, 2, 2, 2, 3, 3, 2, 1, 0, 0],
      [0, 0, 1, 2, 3, 3, 2, 2, 2, 2, 3, 3, 2, 1, 0, 0],
      [0, 0, 1, 2, 2, 2, 2, 3, 3, 2, 2, 2, 2, 1, 0, 0],
      [0, 0, 1, 2, 2, 2, 2, 3, 3, 2, 2, 2, 2, 1, 0, 0],
      [0, 0, 1, 2, 2, 2, 2, 3, 3, 2, 2, 2, 2, 1, 0, 0],
      [0, 0, 1, 1, 1, 1, 1, 3, 3, 1, 1, 1, 1, 1, 0, 0]
    ];
  }

  function defaultBgTreeGrid() {
    return [
      [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 1, 1, 2, 2, 1, 1, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 1, 1, 2, 2, 2, 2, 1, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 1, 1, 0, 0, 0],
      [0, 0, 1, 1, 2, 2, 2, 3, 3, 2, 2, 2, 1, 1, 0, 0],
      [0, 0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0, 0],
      [0, 1, 1, 2, 2, 3, 2, 2, 2, 2, 3, 2, 2, 1, 1, 0],
      [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0],
      [0, 0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0, 0],
      [0, 0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 0, 1, 1, 2, 2, 1, 1, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 1, 3, 3, 1, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 1, 3, 3, 1, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 1, 3, 3, 1, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 1, 3, 3, 1, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 1, 1, 3, 3, 1, 1, 0, 0, 0, 0, 0]
    ];
  }

  function defaultBgRockGrid() {
    return [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 1, 1, 2, 2, 2, 2, 1, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 1, 2, 2, 2, 3, 2, 2, 1, 1, 0, 0, 0],
      [0, 0, 1, 1, 2, 2, 3, 3, 3, 2, 2, 2, 1, 1, 0, 0],
      [0, 0, 1, 2, 2, 2, 3, 3, 2, 2, 2, 2, 2, 1, 0, 0],
      [0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 0, 0],
      [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0, 0],
      [0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 0, 0],
      [0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 1, 1, 0, 0, 0],
      [0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0]
    ];
  }

  function defaultBgCastleGrid() {
    return [
      [0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0],
      [0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0],
      [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
      [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0],
      [0, 1, 2, 3, 3, 2, 2, 2, 2, 2, 2, 3, 3, 2, 1, 0],
      [0, 1, 2, 3, 3, 2, 2, 2, 2, 2, 2, 3, 3, 2, 1, 0],
      [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0],
      [0, 1, 2, 1, 2, 2, 1, 2, 2, 1, 2, 2, 1, 2, 1, 0],
      [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0],
      [0, 1, 2, 2, 2, 1, 1, 1, 1, 1, 1, 2, 2, 2, 1, 0],
      [0, 1, 2, 2, 2, 1, 3, 3, 3, 3, 1, 2, 2, 2, 1, 0],
      [0, 1, 2, 2, 2, 1, 3, 3, 3, 3, 1, 2, 2, 2, 1, 0],
      [0, 1, 2, 2, 2, 1, 3, 3, 3, 3, 1, 2, 2, 2, 1, 0],
      [0, 1, 2, 2, 2, 1, 3, 3, 3, 3, 1, 2, 2, 2, 1, 0],
      [0, 1, 1, 1, 1, 1, 3, 3, 3, 3, 1, 1, 1, 1, 1, 0],
      [0, 1, 1, 1, 1, 1, 3, 3, 3, 3, 1, 1, 1, 1, 1, 0]
    ];
  }

  function defaultBgHillGrid() {
    return [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 1, 1, 2, 2, 1, 1, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 1, 1, 2, 2, 2, 2, 1, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 1, 1, 0, 0, 0],
      [0, 0, 1, 1, 2, 2, 3, 3, 3, 3, 2, 2, 1, 1, 0, 0],
      [0, 0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0, 0],
      [0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 0],
      [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0],
      [0, 1, 2, 2, 3, 2, 2, 2, 2, 2, 2, 3, 2, 2, 1, 0],
      [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0],
      [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0],
      [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0],
      [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
      [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0]
    ];
  }

  function defaultBgBushGrid() {
    return [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 1, 1, 2, 2, 1, 1, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 1, 1, 2, 2, 2, 2, 1, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 1, 2, 3, 2, 2, 3, 2, 1, 1, 0, 0, 0],
      [0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 0, 0],
      [0, 0, 1, 2, 2, 3, 2, 2, 2, 2, 3, 2, 2, 1, 0, 0],
      [0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 0],
      [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0],
      [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0],
      [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0],
      [0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 0],
      [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
      [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0]
    ];
  }

  function defaultBgFenceGrid() {
    return [
      [0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0],
      [0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0],
      [0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0],
      [0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0],
      [0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0],
      [1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0],
      [0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0],
      [0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0],
      [1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0],
      [0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0],
      [0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0],
      [0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0, 0, 1, 2, 0, 0]
    ];
  }

  function defaultBgCloudGrid() {
    return [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 1, 1, 2, 2, 1, 1, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 1, 1, 2, 2, 2, 2, 1, 1, 0, 0, 0, 0],
      [0, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 1, 1, 0, 0, 0],
      [0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 0, 0],
      [0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 0],
      [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0],
      [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 0],
      [0, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 0],
      [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    ];
  }

  function defaultArt() {
    var tallHero = defaultTallHeroGrids();
    return {
      hero0: defaultPlayerGrid(),
      heroTall0: tallHero[0],
      heroTall1: tallHero[1],
      heroTall2: tallHero[2],
      hero1: [
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 1, 0, 0, 0, 0, 1, 0],
        [0, 1, 2, 2, 2, 2, 1, 0],
        [0, 1, 2, 3, 3, 2, 1, 0],
        [1, 2, 2, 2, 2, 2, 2, 1],
        [1, 2, 2, 1, 1, 2, 2, 1],
        [0, 1, 2, 2, 2, 2, 1, 0],
        [0, 1, 1, 0, 0, 1, 1, 0]
      ],
      // Mid-stride: arms tucked in and both feet under the body, so the walk
      // reads as three poses (stride, pass, opposite stride).
      hero2: [
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 1, 0, 0, 0, 0, 1, 0],
        [0, 1, 2, 2, 2, 2, 1, 0],
        [0, 1, 2, 3, 3, 2, 1, 0],
        [1, 2, 2, 2, 2, 2, 2, 1],
        [0, 1, 2, 1, 1, 2, 1, 0],
        [0, 1, 2, 2, 2, 2, 1, 0],
        [0, 0, 1, 0, 0, 1, 0, 0]
      ],
      enemy0: [
        [0, 1, 0, 0, 0, 0, 1, 0],
        [0, 1, 1, 0, 0, 1, 1, 0],
        [0, 1, 2, 2, 2, 2, 1, 0],
        [1, 2, 3, 3, 3, 3, 2, 1],
        [1, 2, 2, 3, 3, 2, 2, 1],
        [0, 1, 2, 2, 2, 2, 1, 0],
        [0, 0, 1, 1, 1, 1, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0]
      ],
      enemy1: [
        [1, 1, 1, 0, 0, 1, 1, 1],
        [0, 1, 1, 0, 0, 1, 1, 0],
        [0, 1, 2, 2, 2, 2, 1, 0],
        [0, 2, 3, 3, 3, 3, 2, 0],
        [1, 2, 2, 3, 3, 2, 2, 1],
        [0, 1, 2, 2, 2, 2, 1, 0],
        [1, 0, 1, 1, 1, 1, 0, 1],
        [0, 0, 0, 0, 0, 0, 0, 0]
      ],
      bouncer0: [
        [0, 0, 1, 0, 0, 1, 0, 0],
        [0, 1, 2, 1, 1, 2, 1, 0],
        [1, 2, 3, 3, 3, 3, 2, 1],
        [0, 1, 3, 2, 2, 3, 1, 0],
        [0, 1, 3, 2, 2, 3, 1, 0],
        [1, 2, 3, 3, 3, 3, 2, 1],
        [0, 1, 2, 1, 1, 2, 1, 0],
        [0, 0, 1, 0, 0, 1, 0, 0]
      ],
      bouncer1: [
        [0, 1, 0, 0, 0, 0, 1, 0],
        [1, 2, 1, 1, 1, 1, 2, 1],
        [0, 1, 3, 3, 3, 3, 1, 0],
        [1, 3, 3, 2, 2, 3, 3, 1],
        [1, 3, 3, 2, 2, 3, 3, 1],
        [0, 1, 3, 3, 3, 3, 1, 0],
        [1, 2, 1, 1, 1, 1, 2, 1],
        [0, 1, 0, 0, 0, 0, 1, 0]
      ],
      sprinter0: [
        [0, 0, 0, 1, 1, 1, 0, 0],
        [0, 0, 1, 2, 2, 2, 1, 0],
        [0, 1, 2, 2, 3, 2, 2, 1],
        [1, 2, 2, 2, 3, 2, 2, 1],
        [1, 2, 2, 2, 3, 2, 2, 1],
        [0, 1, 2, 2, 3, 2, 2, 1],
        [0, 0, 1, 2, 2, 2, 1, 0],
        [0, 0, 0, 1, 1, 1, 0, 0]
      ],
      sprinter1: [
        [0, 0, 0, 1, 1, 1, 0, 0],
        [0, 0, 1, 2, 2, 2, 1, 0],
        [0, 1, 2, 2, 2, 2, 2, 1],
        [1, 2, 3, 3, 3, 3, 2, 1],
        [1, 2, 3, 3, 3, 3, 2, 1],
        [0, 1, 2, 2, 2, 2, 2, 1],
        [0, 0, 1, 2, 2, 2, 1, 0],
        [0, 0, 0, 1, 1, 1, 0, 0]
      ],
      hunter0: [
        [1, 0, 0, 0, 0, 0, 0, 1],
        [1, 1, 0, 1, 1, 0, 1, 1],
        [0, 1, 1, 2, 2, 1, 1, 0],
        [0, 0, 1, 3, 3, 1, 0, 0],
        [0, 1, 2, 3, 3, 2, 1, 0],
        [0, 1, 2, 2, 2, 2, 1, 0],
        [0, 0, 1, 1, 1, 1, 0, 0],
        [0, 0, 0, 1, 1, 0, 0, 0]
      ],
      hunter1: [
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 1, 1, 1, 1, 0, 0],
        [0, 1, 2, 2, 2, 2, 1, 0],
        [0, 1, 2, 3, 3, 2, 1, 0],
        [0, 0, 1, 3, 3, 1, 0, 0],
        [1, 1, 1, 2, 2, 1, 1, 1],
        [1, 0, 1, 1, 1, 1, 0, 1],
        [0, 0, 0, 0, 0, 0, 0, 0]
      ],
      solid: [
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 2, 2, 2, 2, 2, 2, 1],
        [1, 2, 3, 3, 3, 3, 2, 1],
        [1, 2, 2, 2, 2, 2, 2, 1],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 2, 2, 2, 2, 2, 2, 1],
        [1, 2, 2, 2, 2, 2, 2, 1],
        [1, 1, 1, 1, 1, 1, 1, 1]
      ],
      platform: [
        [1, 1, 1, 1, 1, 1, 1, 1],
        [2, 2, 2, 2, 2, 2, 2, 2],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0]
      ],
      bouncy: [
        [0, 0, 1, 1, 1, 1, 0, 0],
        [0, 1, 2, 2, 2, 2, 1, 0],
        [1, 2, 3, 2, 2, 3, 2, 1],
        [1, 2, 2, 2, 2, 2, 2, 1],
        [0, 1, 2, 2, 2, 2, 1, 0],
        [0, 0, 1, 1, 1, 1, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0]
      ],
      note: defaultNoteGrid(),
      hazard: [
        [0, 0, 0, 0, 1, 0, 0, 0],
        [0, 0, 0, 1, 1, 1, 0, 0],
        [0, 0, 1, 1, 2, 1, 1, 0],
        [0, 1, 1, 2, 2, 2, 1, 1],
        [1, 1, 2, 2, 2, 2, 2, 1],
        [1, 2, 2, 2, 2, 2, 2, 2],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [0, 0, 0, 0, 0, 0, 0, 0]
      ],
      exit: [
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 1, 0, 0, 0, 0],
        [0, 0, 0, 1, 1, 0, 0, 0],
        [1, 1, 1, 1, 1, 1, 1, 0],
        [1, 1, 1, 1, 1, 1, 1, 1],
        [0, 0, 0, 1, 1, 0, 0, 0],
        [0, 0, 0, 1, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0]
      ],
      ice: [
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 2, 2, 2, 2, 2, 2, 1],
        [1, 2, 1, 2, 2, 1, 2, 1],
        [1, 2, 2, 1, 1, 2, 2, 1],
        [1, 2, 2, 1, 1, 2, 2, 1],
        [1, 2, 1, 2, 2, 1, 2, 1],
        [1, 2, 2, 2, 2, 2, 2, 1],
        [1, 1, 1, 1, 1, 1, 1, 1]
      ],
      crumble: [
        [1, 1, 1, 1, 1, 1, 0, 0],
        [1, 2, 2, 2, 2, 2, 1, 0],
        [1, 2, 3, 3, 2, 2, 2, 1],
        [1, 2, 2, 3, 3, 2, 2, 1],
        [1, 2, 2, 2, 3, 3, 2, 1],
        [1, 2, 2, 2, 2, 3, 2, 1],
        [1, 2, 2, 2, 2, 2, 2, 1],
        [1, 1, 1, 1, 1, 1, 1, 1]
      ],
      beltR: [
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 2, 2, 2, 2, 2, 2, 1],
        [1, 2, 3, 2, 2, 2, 2, 1],
        [1, 2, 2, 3, 2, 2, 2, 1],
        [1, 2, 2, 2, 3, 2, 2, 1],
        [1, 2, 2, 3, 2, 2, 2, 1],
        [1, 2, 3, 2, 2, 2, 2, 1],
        [1, 1, 1, 1, 1, 1, 1, 1]
      ],
      beltL: [
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 2, 2, 2, 2, 2, 2, 1],
        [1, 2, 2, 2, 2, 3, 2, 1],
        [1, 2, 2, 2, 3, 2, 2, 1],
        [1, 2, 2, 3, 2, 2, 2, 1],
        [1, 2, 2, 2, 3, 2, 2, 1],
        [1, 2, 2, 2, 2, 3, 2, 1],
        [1, 1, 1, 1, 1, 1, 1, 1]
      ],
      complete: [
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 2, 1, 2, 1, 2, 1],
        [1, 2, 1, 2, 1, 2, 1, 1],
        [1, 1, 2, 1, 2, 1, 2, 1],
        [1, 2, 1, 2, 1, 2, 1, 1],
        [1, 1, 2, 1, 2, 1, 2, 1],
        [1, 2, 1, 2, 1, 2, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1]
      ],
      elevator: [
        [1, 1, 1, 1, 1, 1, 1, 1],
        [1, 2, 2, 2, 2, 2, 2, 1],
        [1, 2, 3, 2, 2, 3, 2, 1],
        [1, 2, 2, 3, 3, 2, 2, 1],
        [1, 2, 2, 3, 3, 2, 2, 1],
        [1, 2, 3, 2, 2, 3, 2, 1],
        [1, 2, 2, 2, 2, 2, 2, 1],
        [1, 1, 1, 1, 1, 1, 1, 1]
      ],
      spikesDown: [
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [1, 0, 1, 0, 1, 0, 1, 0],
        [2, 1, 2, 1, 2, 1, 2, 1]
      ],
      spikesUp: [
        [0, 0, 0, 0, 0, 0, 0, 0],
        [1, 0, 1, 0, 1, 0, 1, 0],
        [1, 0, 1, 0, 1, 0, 1, 0],
        [2, 1, 2, 1, 2, 1, 2, 1],
        [2, 1, 2, 1, 2, 1, 2, 1],
        [3, 2, 3, 2, 3, 2, 3, 2],
        [3, 2, 3, 2, 3, 2, 3, 2],
        [2, 2, 2, 2, 2, 2, 2, 2]
      ],
      bgHouse: defaultBgHouseGrid(),
      bgTree: defaultBgTreeGrid(),
      bgRock: defaultBgRockGrid(),
      bgCastle: defaultBgCastleGrid(),
      bgHill: defaultBgHillGrid(),
      bgBush: defaultBgBushGrid(),
      bgFence: defaultBgFenceGrid(),
      bgCloud: defaultBgCloudGrid()
    };
  }

  function makeArt(rawArt) {
    var def = defaultArt();
    var out = {};
    var names = ['hero0', 'hero1', 'hero2', 'enemy0', 'enemy1', 'bouncer0', 'bouncer1', 'sprinter0', 'sprinter1', 'hunter0', 'hunter1', 'solid', 'platform', 'bouncy', 'note', 'hazard', 'exit', 'ice', 'crumble', 'beltR', 'beltL', 'complete', 'elevator', 'spikesDown', 'spikesUp'];
    for (var i = 0; i < names.length; i++) {
      var name = names[i];
      out[name] = rawArt && rawArt[name] ? cloneGrid(rawArt[name]) : def[name];
    }
    var bgNames = ['bgHouse', 'bgTree', 'bgRock', 'bgCastle', 'bgHill', 'bgBush', 'bgFence', 'bgCloud'];
    for (var b = 0; b < bgNames.length; b++) {
      var bgName = bgNames[b];
      out[bgName] = rawArt && rawArt[bgName] ? cloneGridSize(rawArt[bgName], 16) : def[bgName];
    }
    var tallNames = ['heroTall0', 'heroTall1', 'heroTall2'];
    for (var t = 0; t < tallNames.length; t++) {
      var tallName = tallNames[t];
      out[tallName] = rawArt && rawArt[tallName] ? cloneGridShape(rawArt[tallName], 16, 8) : def[tallName];
    }
    return out;
  }

  // Three 8x16 frames -> six 8x8 tiles, frame by frame: upper tile then lower
  // tile, so a frame starts at TALL_HERO_TILE_BASE + frame * 2.
  function makeTallHeroTiles(art) {
    var font = GBM.font;
    var names = ['heroTall0', 'heroTall1', 'heroTall2'];
    var out = new Uint8Array(TALL_HERO_TILE_COUNT * 16);
    for (var i = 0; i < names.length; i++) {
      var grid = art[names[i]];
      out.set(font.pixelGridToTileBytes(grid.slice(0, 8)), i * 32);
      out.set(font.pixelGridToTileBytes(grid.slice(8, 16)), i * 32 + 16);
    }
    return out;
  }

  function invertGrid(grid) {
    var out = [];
    for (var y = 0; y < 8; y++) {
      var row = [];
      for (var x = 0; x < 8; x++) {
        var ink = grid[y][x] | 0;
        row.push(ink ? 4 - ink : 0);
      }
      out.push(row);
    }
    return out;
  }

  function makeWorldTiles(art) {
    var font = GBM.font;
    var names = ['solid', 'platform', 'bouncy', 'note', 'hazard', 'exit', 'ice', 'crumble', 'beltR', 'beltL', 'complete', 'elevator', 'spikesDown', 'spikesUp'];
    var out = new Uint8Array(WORLD_TILE_COUNT * 16);
    for (var i = 0; i < names.length; i++) {
      out.set(font.pixelGridToTileBytes(invertGrid(art[names[i]])), i * 16);
    }
    return out;
  }

  function makeActorTiles(art) {
    var font = GBM.font;
    var names = ['hero0', 'hero1', 'hero2', 'enemy0', 'enemy1', 'bouncer0', 'bouncer1', 'sprinter0', 'sprinter1', 'hunter0', 'hunter1'];
    var out = new Uint8Array(ACTOR_TILE_COUNT * 16);
    for (var i = 0; i < names.length; i++) {
      out.set(font.pixelGridToTileBytes(art[names[i]]), i * 16);
    }
    return out;
  }

  function makeBgTiles(art) {
    var font = GBM.font;
    var names = ['bgHouse', 'bgTree', 'bgRock', 'bgCastle', 'bgHill', 'bgBush', 'bgFence', 'bgCloud'];
    var out = new Uint8Array(BG_TILE_COUNT * 16);
    for (var b = 0; b < names.length; b++) {
      var grid = art[names[b]];
      for (var q = 0; q < 4; q++) {
        var qx = (q & 1) * 8;
        var qy = (q >> 1) * 8;
        var sub = [];
        for (var y = 0; y < 8; y++) {
          var row = [];
          for (var x = 0; x < 8; x++) {
            var line = grid[qy + y];
            row.push(line && line[qx + x] ? line[qx + x] | 0 : 0);
          }
          sub.push(row);
        }
        out.set(font.pixelGridToTileBytes(invertGrid(sub)), (b * 4 + q) * 16);
      }
    }
    return out;
  }

  function makeFreqTable() {
    var table = new Uint8Array(32); // 16 little-endian entries; entry 0 = rest
    for (var i = 0; i < MELODY_FREQS.length; i++) {
      var value = gbFreqValue(MELODY_FREQS[i]);
      table[i * 2] = value & 0xFF;
      table[i * 2 + 1] = (value >>> 8) & 0xFF;
    }
    return table;
  }

  function makeBassTable(bassNotes) {
    var table = new Uint8Array(8); // four little-endian entries selected by the bass slots
    for (var i = 0; i < 4; i++) {
      var index = clampInt(bassNotes[i], 0, BASS_FREQS.length - 1, DEFAULT_BASS_NOTES[i]);
      var value = gbFreqValue(BASS_FREQS[index]);
      table[i * 2] = value & 0xFF;
      table[i * 2 + 1] = (value >>> 8) & 0xFF;
    }
    return table;
  }

  function makeBassTriggerTable(bassTriggers) {
    var table = new Uint8Array(TUNE_STEPS);
    for (var i = 0; i < TUNE_STEPS; i++) {
      table[i] = clampInt(bassTriggers[i], 0, 1, DEFAULT_BASS_TRIGGERS[i]) ? 1 : 0;
    }
    return table;
  }

  function slugifyTitle(title) {
    var slug = String(title || '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return (slug || 'beat-catcher').slice(0, 36);
  }

  function makeModel(raw, options) {
    raw = raw || {};
    options = options || {};
    var font = GBM.font;
    if (!font) throw new Error('Font module is not loaded');

    var safeTitle = font.sanitizeTitle(raw.title, TITLE_MAX);
    if (!safeTitle) safeTitle = DEFAULT_TITLE;

    var themeKey = raw.theme === 'classic' ? 'classic' : 'midnight';
    var difficultyKey = DIFFICULTY[raw.difficulty] ? raw.difficulty : 'normal';
    var difficulty = DIFFICULTY[difficultyKey];
    var speedKey = SPEEDS[raw.playerSpeed] ? raw.playerSpeed : difficulty.speed;
    if (!SPEEDS[speedKey]) speedKey = DEFAULT_SPEED;
    var speed = SPEEDS[speedKey];
    var jumpHeight = clampInt(raw.jumpHeight, JUMP_MIN, JUMP_MAX, DEFAULT_JUMP_HEIGHT);
    var bounceHeight = jumpHeight * BOUNCE_MULTIPLIER;
    // Optional fire button: off unless the maker turns it on.
    var canShoot = raw.shoot === true || raw.shoot === 1 || raw.shoot === 'on' || raw.shoot === 'true';
    // Alternative hero sprite: the standard 8x8 hero unless the taller 8x16 is picked.
    var heroTall = raw.heroTall === true || raw.heroTall === 1 || raw.heroTall === 'tall' || raw.heroTall === 'true';
    var bulletGrid = defaultBulletGrid();
    var theme = THEMES[themeKey];

    var bpm = clampInt(raw.bpm, 72, 180, 112);
    var sourceSteps = raw.steps && raw.steps.length ? raw.steps : DEFAULT_TUNE;
    var steps = [];
    for (var i = 0; i < TUNE_STEPS; i++) {
      var note = clampInt(sourceSteps[i], 0, 15, DEFAULT_TUNE[i]);
      steps.push(note);
    }

    var sourceHolds = raw.stepHolds && raw.stepHolds.length ? raw.stepHolds : DEFAULT_TUNE_HOLDS;
    var stepHolds = [];
    for (var sh = 0; sh < TUNE_STEPS; sh++) {
      var held = clampInt(sourceHolds[sh], 0, 1, DEFAULT_TUNE_HOLDS[sh]) ? 1 : 0;
      stepHolds.push(steps[sh] ? held : 0);
    }

    var sourceBassNotes = raw.bassNotes && raw.bassNotes.length ? raw.bassNotes : DEFAULT_BASS_NOTES;
    var bassNotes = [];
    for (var bn = 0; bn < 4; bn++) {
      bassNotes.push(clampInt(sourceBassNotes[bn], 0, BASS_NOTE_NAMES.length - 1, DEFAULT_BASS_NOTES[bn]));
    }

    var sourceBassTriggers = raw.bassTriggers && raw.bassTriggers.length ? raw.bassTriggers : DEFAULT_BASS_TRIGGERS;
    var bassTriggers = [];
    for (var bt = 0; bt < TUNE_STEPS; bt++) {
      bassTriggers.push(clampInt(sourceBassTriggers[bt], 0, 1, DEFAULT_BASS_TRIGGERS[bt]) ? 1 : 0);
    }

    var sourceArt = raw.art || null;
    if (!sourceArt && (raw.playerGrid || raw.noteGrid)) {
      sourceArt = { hero0: raw.playerGrid, note: raw.noteGrid };
    }
    var art = makeArt(sourceArt);

    var sourceLevels = raw.levels && raw.levels.length ? raw.levels : [];
    var fallbackLevels = defaultLevels();
    var levels = [];
    for (var lv = 0; lv < LEVEL_COUNT; lv++) {
      levels.push(sourceLevels[lv] ? normalizeLevel(sourceLevels[lv]) : fallbackLevels[lv]);
    }

    var levelBgMaps = [];
    var levelStartPoints = [];
    var levelStarts = new Uint8Array(LEVEL_COUNT * 2);
    var levelEnemies = new Uint8Array(LEVEL_COUNT * 8 * 3);
    for (var lm = 0; lm < LEVEL_COUNT; lm++) {
      levelBgMaps.push(makeLevelBgMap(levels[lm]));
      var startPoint = findLevelStart(levels[lm]);
      levelStartPoints.push(startPoint);
      levelStarts[lm * 2] = startPoint.x;
      levelStarts[lm * 2 + 1] = startPoint.y;

      var slot = 0;
      for (var ey = 0; ey < LEVEL_HEIGHT; ey++) {
        for (var ex = 0; ex < LEVEL_WIDTH; ex++) {
          var ecode = levels[lm][ey][ex];
          var etype = enemyTypeForCode(ecode);
          if (etype && slot < 8) {
            var ebase = lm * 24 + slot * 3;
            levelEnemies[ebase] = etype; // 1 walker, 2 flyer, 3 chaser, 4 bouncer, 5 sprinter, 6 hunter
            levelEnemies[ebase + 1] = ex;
            levelEnemies[ebase + 2] = ey;
            slot++;
          }
        }
      }
    }

    var worldTiles = makeWorldTiles(art);
    var actorTiles = makeActorTiles(art);
    var bgTiles = makeBgTiles(art);

    // The font occupies tiles 1..59. Font tiles start at VRAM 0x8010 (tile 1).
    var fontTiles = new Uint8Array(font.TILE_COUNT * 16);
    for (var t = 0; t < font.TILE_COUNT; t++) {
      var ch = String.fromCharCode(font.FIRST + t);
      fontTiles.set(font.glyphToTileBytes(ch), t * 16);
    }

    var statusTitle = font.rowTiles('PRESS START TO PLAY', 'center', 20);
    var statusPlay = font.rowTiles('SCORE 000 LIVES 3', 'left', 20);
    var row1Title = font.rowTiles('BEST 000', 'center', 20);
    var row1Level = font.rowTiles('LEVEL 1', 'center', 20);
    var row1Win = font.rowTiles('GAME COMPLETE', 'center', 20);
    var row2Win = font.rowTiles('SCORE 000  PRESS A', 'center', 20);
    var row1Over = font.rowTiles('GAME OVER', 'center', 20);
    var row2Over = font.rowTiles('SCORE 000', 'center', 20);
    var row3Over = font.rowTiles('BEST 000', 'center', 20);
    var row4Over = font.rowTiles('PLEASE WAIT', 'center', 20);
    var controlsRow = font.rowTiles(canShoot ? 'A:JUMP B:FIRE D-PAD' : 'D-PAD MOVE  A: JUMP', 'center', 20);
    var titleRow = font.rowTiles(safeTitle, 'center', 20);

    // Full 20x18 background layout, stored in 32-column BG map rows.
    var bgMap = new Uint8Array(1024);
    function putRow(row, tiles) {
      var offset = row * 32;
      for (var c = 0; c < 20; c++) bgMap[offset + c] = tiles[c] | 0;
    }
    putRow(0, titleRow);
    putRow(1, row1Title);
    putRow(15, statusTitle);
    putRow(17, controlsRow);

    return {
      title: safeTitle,
      themeKey: themeKey,
      theme: theme,
      difficultyKey: difficultyKey,
      difficulty: difficulty,
      speedKey: speedKey,
      speed: speed,
      jumpHeight: jumpHeight,
      bounceHeight: bounceHeight,
      canShoot: canShoot,
      heroTall: heroTall,
      tallHeroTiles: makeTallHeroTiles(art),
      tallHeroTileBase: TALL_HERO_TILE_BASE,
      bulletGrid: bulletGrid,
      bulletTileBytes: font.pixelGridToTileBytes(bulletGrid),
      bulletTile: BULLET_TILE,
      bpm: bpm,
      tuneSteps: TUNE_STEPS,
      steps: steps,
      stepsArray: new Uint8Array(steps),
      stepHolds: stepHolds,
      moveDelay: speed.moveDelay,
      melodyFreqs: MELODY_FREQS,
      bassFreqs: BASS_FREQS,
      bassNoteNames: BASS_NOTE_NAMES,
      bassNotes: bassNotes,
      bassTriggers: bassTriggers,
      noteNames: NOTE_NAMES,
      art: art,
      playerGrid: art.hero0,
      noteGrid: art.note,
      levels: levels,
      levelBgMaps: levelBgMaps,
      levelStartPoints: levelStartPoints,
      levelStarts: levelStarts,
      levelEnemies: levelEnemies,
      worldTiles: worldTiles,
      actorTiles: actorTiles,
      bgTiles: bgTiles,
      levelTiles: worldTiles,
      playerTileBytes: font.pixelGridToTileBytes(art.hero0),
      noteTileBytes: font.pixelGridToTileBytes(art.note),
      fontTiles: fontTiles,
      freqTable: makeFreqTable(),
      bassTable: makeBassTable(bassNotes),
      bassTriggerTable: makeBassTriggerTable(bassTriggers),
      melodyTable: new Uint8Array(steps),
      holdTable: new Uint8Array(stepHolds),
      statusTitle: statusTitle,
      statusPlay: statusPlay,
      row1Title: row1Title,
      row1Level: row1Level,
      row1Win: row1Win,
      row2Win: row2Win,
      row1Over: row1Over,
      row2Over: row2Over,
      row3Over: row3Over,
      row4Over: row4Over,
      controlsRow: controlsRow,
      titleRow: titleRow,
      bgMap: bgMap,
      fileSlug: slugifyTitle(safeTitle),
      fileName: slugifyTitle(safeTitle) + '.gb',
      // Byte-exact OAM DMA routine copied into HRAM at 0xFF80.
      dmaRoutine: new Uint8Array([0xE0, 0x46, 0x3E, 0x28, 0x3D, 0x20, 0xFD, 0xC9]),
      // Screen layout constants shared with the ROM program.
      layout: {
        tileSize: 8,
        playfieldX: 0,
        playfieldY: 24,
        levelRows: LEVEL_HEIGHT,
        levelCols: LEVEL_WIDTH
      }
    };
  }

  GBM.Model = {
    TITLE_MAX: TITLE_MAX,
    DEFAULT_TITLE: DEFAULT_TITLE,
    NOTE_NAMES: NOTE_NAMES,
    MELODY_FREQS: MELODY_FREQS,
    BASS_NOTE_NAMES: BASS_NOTE_NAMES,
    BASS_FREQS: BASS_FREQS,
    DEFAULT_BASS_NOTES: DEFAULT_BASS_NOTES,
    DEFAULT_BASS_TRIGGERS: DEFAULT_BASS_TRIGGERS,
    TUNE_STEPS: TUNE_STEPS,
    DEFAULT_TUNE: DEFAULT_TUNE,
    DEFAULT_TUNE_HOLDS: DEFAULT_TUNE_HOLDS,
    SPEEDS: SPEEDS,
    DEFAULT_SPEED: DEFAULT_SPEED,
    JUMP_MIN: JUMP_MIN,
    JUMP_MAX: JUMP_MAX,
    DEFAULT_JUMP_HEIGHT: DEFAULT_JUMP_HEIGHT,
    BOUNCE_MULTIPLIER: BOUNCE_MULTIPLIER,
    DIFFICULTY: DIFFICULTY,
    THEMES: THEMES,
    LEVEL_COUNT: LEVEL_COUNT,
    LEVEL_WIDTH: LEVEL_WIDTH,
    LEVEL_HEIGHT: LEVEL_HEIGHT,
    VIEW_WIDTH: VIEW_WIDTH,
    ELEVATOR_CODE_BASE: ELEVATOR_CODE_BASE,
    ELEVATOR_DIST_MAX: ELEVATOR_DIST_MAX,
    ELEVATOR_DIRS: ELEVATOR_DIRS,
    ELEVATOR_SHADOW_CODE: ELEVATOR_SHADOW_CODE,
    ELEVATOR_STEP_FRAMES: ELEVATOR_STEP_FRAMES,
    ELEVATOR_SLOTS: ELEVATOR_SLOTS,
    SPIKE_CODE: SPIKE_CODE,
    SPIKE_PERIOD: SPIKE_PERIOD,
    SPIKE_UP_AT: SPIKE_UP_AT,
    elevatorCode: elevatorCode,
    isElevatorCode: isElevatorCode,
    decodeElevator: decodeElevator,
    LEVEL_BRUSHES: LEVEL_BRUSHES,
    ENEMY_BRUSHES: ENEMY_BRUSHES,
    enemyBrushForCode: enemyBrushForCode,
    enemyBrushForType: enemyBrushForType,
    enemyTypeForCode: enemyTypeForCode,
    BG_BLOCK_CODE_BASE: BG_BLOCK_CODE_BASE,
    BG_BLOCK_COUNT: BG_BLOCK_COUNT,
    BG_TILE_BASE: BG_TILE_BASE,
    BG_TILE_COUNT: BG_TILE_COUNT,
    bgBlockCode: bgBlockCode,
    bgBlockIndexForBrush: bgBlockIndexForBrush,
    isBgBlockCode: isBgBlockCode,
    LEVEL_BG_TILES: LEVEL_BG_TILES,
    LEVEL_TILE_BASE: LEVEL_TILE_BASE,
    ELEVATOR_TILE: ELEVATOR_TILE,
    SPIKE_DOWN_TILE: SPIKE_DOWN_TILE,
    SPIKE_TILE: SPIKE_TILE,
    WORLD_TILE_COUNT: WORLD_TILE_COUNT,
    ACTOR_TILE_COUNT: ACTOR_TILE_COUNT,
    defaultArt: defaultArt,
    defaultLevels: defaultLevels,
    normalizeLevel: normalizeLevel,
    defaultPlayerGrid: defaultPlayerGrid,
    defaultNoteGrid: defaultNoteGrid,
    defaultBulletGrid: defaultBulletGrid,
    BULLET_TILE: BULLET_TILE,
    defaultTallHeroGrids: defaultTallHeroGrids,
    TALL_HERO_TILE_BASE: TALL_HERO_TILE_BASE,
    TALL_HERO_TILE_COUNT: TALL_HERO_TILE_COUNT,
    TALL_HERO_FRAMES: TALL_HERO_FRAMES,
    gbFreqValue: gbFreqValue,
    clampInt: clampInt,
    cloneGrid: cloneGrid,
    makeModel: makeModel
  };
})(window);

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
  var DEFAULT_BASS_TRIGGERS = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

  // A bright 16-step C-major hook: C5 . E5 G5 . E5 D5 . C5 E5 . G5 A5 . G5 .
  var DEFAULT_TUNE = [8, 0, 10, 12, 0, 10, 9, 0, 8, 10, 0, 12, 13, 0, 12, 0];

  var DIFFICULTY = {
    chill: { key: 'chill', label: 'Chill', moveDelay: 6, blurb: 'Chill: slower footing across the platforms.' },
    normal: { key: 'normal', label: 'Normal', moveDelay: 4, blurb: 'Normal: a steady step across the platforms.' },
    rush: { key: 'rush', label: 'Rush', moveDelay: 3, blurb: 'Rush: quick footing across the platforms.' }
  };

  var LEVEL_COUNT = 6;
  var LEVEL_WIDTH = 20;
  var LEVEL_HEIGHT = 14;

  // Codes painted in the level editor.
  // 0 empty, 1 solid, 2 platform, 3 bouncy, 4 note, 5 hazard,
  // 6 exit, 7 start, 8 walker, 9 flyer, 10 chaser,
  // 11 ice, 12 crumble, 13 belt right, 14 belt left, 15 game complete.
  var LEVEL_BRUSHES = [
    { code: 0, label: 'Empty' },
    { code: 1, label: 'Solid' },
    { code: 2, label: 'Platform' },
    { code: 3, label: 'Bounce' },
    { code: 4, label: 'Note' },
    { code: 5, label: 'Hazard' },
    { code: 6, label: 'Exit' },
    { code: 7, label: 'Start' },
    { code: 8, label: 'Walker' },
    { code: 9, label: 'Flyer' },
    { code: 10, label: 'Chaser' },
    { code: 11, label: 'Ice' },
    { code: 12, label: 'Crumble' },
    { code: 13, label: 'Belt right' },
    { code: 14, label: 'Belt left' },
    { code: 15, label: 'Game complete' }
  ];

  // Level codes -> Game Boy BG tile index (0 = empty).
  var LEVEL_BG_TILES = [0, 60, 61, 62, 63, 64, 65, 0, 0, 0, 0, 66, 67, 68, 69, 70];
  var LEVEL_TILE_BASE = 60;
  var WORLD_TILE_COUNT = 11; // solid, platform, bouncy, note, hazard, exit, ice, crumble, belt right, belt left, game complete
  var ACTOR_TILE_COUNT = 4; // hero A, hero B, enemy A, enemy B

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
    var out = [];
    for (var y = 0; y < 8; y++) {
      var row = [];
      for (var x = 0; x < 8; x++) {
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

    // Ground.
    for (var gx = 0; gx < LEVEL_WIDTH; gx++) set(gx, 13, 1);
    // One-way platforms.
    for (var p1 = 4; p1 <= 7; p1++) set(p1, 11, 2);
    for (var p2 = 13; p2 <= 16; p2++) set(p2, 11, 2);
    for (var p3 = 8; p3 <= 11; p3++) set(p3, 9, 2);
    for (var p4 = 4; p4 <= 6; p4++) set(p4, 7, 2);
    for (var p5 = 14; p5 <= 16; p5++) set(p5, 7, 2);

    // Notes on the platforms.
    set(5, 10, 4);
    set(14, 10, 4);
    set(9, 8, 4);
    set(5, 6, 4);
    set(15, 6, 4);

    set(1, 12, 7); // start
    set(18, 12, 6); // exit

    if (index === 0) {
      set(12, 12, 8); // walker on the ground
    } else if (index === 1) {
      set(9, 12, 5); // hazard
      set(10, 4, 9); // flyer
      set(11, 13, 11); // ice on the ground
    } else if (index === 2) {
      set(9, 12, 5);
      set(6, 12, 8);
      set(14, 12, 10); // chaser
      set(15, 11, 12); // crumble platform
    } else if (index === 3) {
      set(6, 11, 3); // bouncy platform
      set(12, 12, 5);
      set(15, 10, 8); // walker on a platform
      set(10, 4, 9);
      set(14, 11, 13); // belt right
    } else if (index === 4) {
      set(9, 9, 3); // bouncy platform
      set(7, 12, 5);
      set(14, 12, 10);
      set(10, 4, 9);
      set(10, 9, 14); // belt left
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
        if (value < 0 || value > 15) value = 0;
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

  function defaultArt() {
    return {
      hero0: defaultPlayerGrid(),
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
      ]
    };
  }

  function makeArt(rawArt) {
    var def = defaultArt();
    var out = {};
    var names = ['hero0', 'hero1', 'enemy0', 'enemy1', 'solid', 'platform', 'bouncy', 'note', 'hazard', 'exit', 'ice', 'crumble', 'beltR', 'beltL', 'complete'];
    for (var i = 0; i < names.length; i++) {
      var name = names[i];
      out[name] = rawArt && rawArt[name] ? cloneGrid(rawArt[name]) : def[name];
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
    var names = ['solid', 'platform', 'bouncy', 'note', 'hazard', 'exit', 'ice', 'crumble', 'beltR', 'beltL', 'complete'];
    var out = new Uint8Array(WORLD_TILE_COUNT * 16);
    for (var i = 0; i < names.length; i++) {
      out.set(font.pixelGridToTileBytes(invertGrid(art[names[i]])), i * 16);
    }
    return out;
  }

  function makeActorTiles(art) {
    var font = GBM.font;
    var names = ['hero0', 'hero1', 'enemy0', 'enemy1'];
    var out = new Uint8Array(ACTOR_TILE_COUNT * 16);
    for (var i = 0; i < names.length; i++) {
      out.set(font.pixelGridToTileBytes(art[names[i]]), i * 16);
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
    var table = new Uint8Array(16);
    for (var i = 0; i < 16; i++) {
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
    var theme = THEMES[themeKey];

    var bpm = clampInt(raw.bpm, 72, 180, 112);
    var sourceSteps = raw.steps && raw.steps.length ? raw.steps : DEFAULT_TUNE;
    var steps = [];
    for (var i = 0; i < 16; i++) {
      var note = clampInt(sourceSteps[i], 0, 15, DEFAULT_TUNE[i]);
      steps.push(note);
    }

    var sourceBassNotes = raw.bassNotes && raw.bassNotes.length ? raw.bassNotes : DEFAULT_BASS_NOTES;
    var bassNotes = [];
    for (var bn = 0; bn < 4; bn++) {
      bassNotes.push(clampInt(sourceBassNotes[bn], 0, BASS_NOTE_NAMES.length - 1, DEFAULT_BASS_NOTES[bn]));
    }

    var sourceBassTriggers = raw.bassTriggers && raw.bassTriggers.length ? raw.bassTriggers : DEFAULT_BASS_TRIGGERS;
    var bassTriggers = [];
    for (var bt = 0; bt < 16; bt++) {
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
          if (ecode >= 8 && ecode <= 10 && slot < 8) {
            var ebase = lm * 24 + slot * 3;
            levelEnemies[ebase] = ecode - 7; // 1 walker, 2 flyer, 3 chaser
            levelEnemies[ebase + 1] = ex;
            levelEnemies[ebase + 2] = ey;
            slot++;
          }
        }
      }
    }

    var worldTiles = makeWorldTiles(art);
    var actorTiles = makeActorTiles(art);

    // The font occupies tiles 1..59. Font tiles start at VRAM 0x8010 (tile 1).
    var fontTiles = new Uint8Array(font.TILE_COUNT * 16);
    for (var t = 0; t < font.TILE_COUNT; t++) {
      var ch = String.fromCharCode(font.FIRST + t);
      fontTiles.set(font.glyphToTileBytes(ch), t * 16);
    }

    var statusTitle = font.rowTiles('PRESS START', 'center', 20);
    var statusPlay = font.rowTiles('SCORE 000 LIVES 3', 'left', 20);
    var row1Title = font.rowTiles('REACH THE EXIT', 'center', 20);
    var row1Level = font.rowTiles('LEVEL 1', 'center', 20);
    var row1Win = font.rowTiles('GAME COMPLETE', 'center', 20);
    var row2Win = font.rowTiles('SCORE 000  PRESS A', 'center', 20);
    var row1Over = font.rowTiles('GAME OVER  SCORE 000', 'left', 20);
    var row2Over = font.rowTiles('PRESS A TO REPLAY', 'center', 20);
    var controlsRow = font.rowTiles('D-PAD MOVE  A: JUMP', 'center', 20);
    var titleRow = font.rowTiles(safeTitle, 'center', 20);

    // Full 20x18 background layout, stored in 32-column BG map rows.
    var bgMap = new Uint8Array(1024);
    function putRow(row, tiles) {
      var offset = row * 32;
      for (var c = 0; c < 20; c++) bgMap[offset + c] = tiles[c] | 0;
    }
    putRow(0, titleRow);
    putRow(1, row1Title);
    putRow(2, statusTitle);
    putRow(17, controlsRow);

    return {
      title: safeTitle,
      themeKey: themeKey,
      theme: theme,
      difficultyKey: difficultyKey,
      difficulty: difficulty,
      bpm: bpm,
      steps: steps,
      stepsArray: new Uint8Array(steps),
      moveDelay: difficulty.moveDelay,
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
      levelTiles: worldTiles,
      playerTileBytes: font.pixelGridToTileBytes(art.hero0),
      noteTileBytes: font.pixelGridToTileBytes(art.note),
      fontTiles: fontTiles,
      freqTable: makeFreqTable(),
      bassTable: makeBassTable(bassNotes),
      bassTriggerTable: makeBassTriggerTable(bassTriggers),
      melodyTable: new Uint8Array(steps),
      statusTitle: statusTitle,
      statusPlay: statusPlay,
      row1Title: row1Title,
      row1Level: row1Level,
      row1Win: row1Win,
      row2Win: row2Win,
      row1Over: row1Over,
      row2Over: row2Over,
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
    DEFAULT_TUNE: DEFAULT_TUNE,
    DIFFICULTY: DIFFICULTY,
    THEMES: THEMES,
    LEVEL_COUNT: LEVEL_COUNT,
    LEVEL_WIDTH: LEVEL_WIDTH,
    LEVEL_HEIGHT: LEVEL_HEIGHT,
    LEVEL_BRUSHES: LEVEL_BRUSHES,
    LEVEL_BG_TILES: LEVEL_BG_TILES,
    LEVEL_TILE_BASE: LEVEL_TILE_BASE,
    WORLD_TILE_COUNT: WORLD_TILE_COUNT,
    ACTOR_TILE_COUNT: ACTOR_TILE_COUNT,
    defaultArt: defaultArt,
    defaultLevels: defaultLevels,
    normalizeLevel: normalizeLevel,
    defaultPlayerGrid: defaultPlayerGrid,
    defaultNoteGrid: defaultNoteGrid,
    gbFreqValue: gbFreqValue,
    clampInt: clampInt,
    cloneGrid: cloneGrid,
    makeModel: makeModel
  };
})(window);

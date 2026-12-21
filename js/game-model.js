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
    chill: { key: 'chill', label: 'Chill', moveDelay: 10, blurb: 'Chill: the player takes a slower step across the map.' },
    normal: { key: 'normal', label: 'Normal', moveDelay: 7, blurb: 'Normal: a steady step across the map.' },
    rush: { key: 'rush', label: 'Rush', moveDelay: 5, blurb: 'Rush: the player steps quickly across the map.' }
  };

  var LEVEL_COUNT = 3;
  var LEVEL_WIDTH = 20;
  var LEVEL_HEIGHT = 14;

  // Codes painted in the level editor.
  var LEVEL_BRUSHES = [
    { code: 0, label: 'Floor' },
    { code: 1, label: 'Wall' },
    { code: 2, label: 'Note' },
    { code: 3, label: 'Hazard' },
    { code: 4, label: 'Exit' },
    { code: 5, label: 'Start' }
  ];

  // Level codes -> Game Boy BG tile index. Start renders as floor.
  var LEVEL_BG_TILES = [0, 61, 60, 62, 63, 0];
  var LEVEL_TILE_BASE = 60;

  var DEFAULT_LEVEL_ROWS = [
    [
      '####################',
      '#..................#',
      '#...*..........*...#',
      '#..................#',
      '#....####....####..#',
      '#..................#',
      '#..*............*..#',
      '#..................#',
      '#....####....####..#',
      '#..................#',
      '#...*..........*...#',
      '#..................#',
      '#P................E#',
      '####################'
    ],
    [
      '####################',
      '#..................#',
      '#..*............*..#',
      '#..................#',
      '#....####....####..#',
      '#..................#',
      '#..^............^..#',
      '#..................#',
      '#....####....####..#',
      '#..................#',
      '#..*............*..#',
      '#..................#',
      '#P................E#',
      '####################'
    ],
    [
      '####################',
      '#..................#',
      '#..*............*..#',
      '#..................#',
      '#....####....####..#',
      '#..................#',
      '#..^............^..#',
      '#..................#',
      '#....####....####..#',
      '#..................#',
      '#..*............*..#',
      '#..................#',
      '#P.......#.......E.#',
      '####################'
    ]
  ];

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
    if (ch === '*') return 2;
    if (ch === '^') return 3;
    if (ch === 'E') return 4;
    if (ch === 'P') return 5;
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

  function defaultLevels() {
    var out = [];
    for (var i = 0; i < DEFAULT_LEVEL_ROWS.length; i++) {
      out.push(parseLevelRows(DEFAULT_LEVEL_ROWS[i]));
    }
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
        if (value < 0 || value > 5) value = 0;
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
        if (level[y][x] === 5) return { x: x, y: y };
      }
    }
    return { x: 1, y: 12 };
  }

  function makeLevelTileData(noteGrid) {
    var noteBg = [];
    for (var y = 0; y < 8; y++) {
      var row = [];
      for (var x = 0; x < 8; x++) {
        var ink = noteGrid[y][x] | 0;
        row.push(ink ? 4 - ink : 0);
      }
      noteBg.push(row);
    }

    var wallGrid = [
      [3, 3, 3, 3, 3, 3, 3, 3],
      [3, 2, 2, 2, 2, 2, 2, 3],
      [3, 2, 2, 2, 2, 2, 2, 3],
      [3, 2, 2, 2, 2, 2, 2, 3],
      [3, 3, 3, 3, 3, 3, 3, 3],
      [3, 2, 2, 2, 2, 2, 2, 3],
      [3, 2, 2, 2, 2, 2, 2, 3],
      [3, 3, 3, 3, 3, 3, 3, 3]
    ];

    var hazardGrid = [
      [3, 3, 3, 3, 3, 3, 3, 3],
      [3, 2, 2, 2, 2, 2, 2, 3],
      [3, 2, 3, 2, 2, 3, 2, 3],
      [3, 2, 2, 3, 3, 2, 2, 3],
      [3, 2, 2, 3, 3, 2, 2, 3],
      [3, 2, 3, 2, 2, 3, 2, 3],
      [3, 2, 2, 2, 2, 2, 2, 3],
      [3, 3, 3, 3, 3, 3, 3, 3]
    ];

    var exitGrid = [
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 3, 0, 0, 0, 0],
      [0, 0, 0, 3, 3, 0, 0, 0],
      [3, 3, 3, 3, 3, 3, 3, 0],
      [3, 3, 3, 3, 3, 3, 3, 3],
      [0, 0, 0, 3, 3, 0, 0, 0],
      [0, 0, 0, 3, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0]
    ];

    var font = GBM.font;
    var out = new Uint8Array(64);
    out.set(font.pixelGridToTileBytes(noteBg), 0);
    out.set(font.pixelGridToTileBytes(wallGrid), 16);
    out.set(font.pixelGridToTileBytes(hazardGrid), 32);
    out.set(font.pixelGridToTileBytes(exitGrid), 48);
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

    var playerGrid = raw.playerGrid ? cloneGrid(raw.playerGrid) : defaultPlayerGrid();
    var noteGrid = raw.noteGrid ? cloneGrid(raw.noteGrid) : defaultNoteGrid();

    var sourceLevels = raw.levels && raw.levels.length ? raw.levels : [];
    var fallbackLevels = defaultLevels();
    var levels = [];
    for (var lv = 0; lv < LEVEL_COUNT; lv++) {
      levels.push(sourceLevels[lv] ? normalizeLevel(sourceLevels[lv]) : fallbackLevels[lv]);
    }

    var levelBgMaps = [];
    var levelStartPoints = [];
    var levelStarts = new Uint8Array(LEVEL_COUNT * 2);
    for (var lm = 0; lm < LEVEL_COUNT; lm++) {
      levelBgMaps.push(makeLevelBgMap(levels[lm]));
      var startPoint = findLevelStart(levels[lm]);
      levelStartPoints.push(startPoint);
      levelStarts[lm * 2] = startPoint.x;
      levelStarts[lm * 2 + 1] = startPoint.y;
    }

    var levelTiles = makeLevelTileData(noteGrid);

    // The font occupies tiles 1..59. Font tiles start at VRAM 0x8010 (tile 1).
    var fontTiles = new Uint8Array(font.TILE_COUNT * 16);
    for (var t = 0; t < font.TILE_COUNT; t++) {
      var ch = String.fromCharCode(font.FIRST + t);
      fontTiles.set(font.glyphToTileBytes(ch), t * 16);
    }

    var statusTitle = font.rowTiles('PRESS START', 'center', 20);
    var statusPlay = font.rowTiles('SCORE 000 LIVES 3', 'left', 20);
    var row1Title = font.rowTiles('COLLECT THE NOTES', 'center', 20);
    var row1Level = font.rowTiles('LEVEL 1', 'center', 20);
    var row1Win = font.rowTiles('ALL CLEAR  SCORE 000', 'left', 20);
    var row1Over = font.rowTiles('GAME OVER  SCORE 000', 'left', 20);
    var row2Over = font.rowTiles('PRESS A TO REPLAY', 'center', 20);
    var controlsRow = font.rowTiles('D-PAD: MOVE TO EXIT', 'center', 20);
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
      playerGrid: playerGrid,
      noteGrid: noteGrid,
      levels: levels,
      levelBgMaps: levelBgMaps,
      levelStartPoints: levelStartPoints,
      levelStarts: levelStarts,
      levelTiles: levelTiles,
      playerTileBytes: font.pixelGridToTileBytes(playerGrid),
      noteTileBytes: font.pixelGridToTileBytes(noteGrid),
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

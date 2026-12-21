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
    chill: { key: 'chill', label: 'Chill', spawnFrames: 64, initialSpawn: 42, blurb: 'Chill: beats drift in slowly, giving you room to line up every catch.' },
    normal: { key: 'normal', label: 'Normal', spawnFrames: 44, initialSpawn: 28, blurb: 'Normal: a steady stream of beats. Three misses and the round is over.' },
    rush: { key: 'rush', label: 'Rush', spawnFrames: 30, initialSpawn: 18, blurb: 'Rush: beats arrive fast. Three misses and the round is over.' }
  };

  var THEMES = {
    midnight: {
      key: 'midnight',
      label: 'Midnight',
      bgp: 0x1B,
      obp: 0x90,
      pageBg: '#10130e',
      bg: '#0d100b',
      fg: '#f2ecd8',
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

    // The font occupies tiles 1..59. Font tiles start at VRAM 0x8010 (tile 1).
    var fontTiles = new Uint8Array(font.TILE_COUNT * 16);
    for (var t = 0; t < font.TILE_COUNT; t++) {
      var ch = String.fromCharCode(font.FIRST + t);
      fontTiles.set(font.glyphToTileBytes(ch), t * 16);
    }

    var statusTitle = font.rowTiles('PRESS START', 'center', 20);
    var statusPlay = font.rowTiles('SCORE 000 LIVES 3', 'left', 20);
    var row1Title = font.rowTiles('CATCH THE NOTES', 'center', 20);
    var row1Over = font.rowTiles('GAME OVER  SCORE 000', 'left', 20);
    var row2Over = font.rowTiles('PRESS A TO REPLAY', 'center', 20);
    var controlsRow = font.rowTiles('LEFT / RIGHT TO MOVE', 'left', 20);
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
      spawnFrames: difficulty.spawnFrames,
      initialSpawn: difficulty.initialSpawn,
      melodyFreqs: MELODY_FREQS,
      bassFreqs: BASS_FREQS,
      bassNoteNames: BASS_NOTE_NAMES,
      bassNotes: bassNotes,
      bassTriggers: bassTriggers,
      noteNames: NOTE_NAMES,
      playerGrid: playerGrid,
      noteGrid: noteGrid,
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
        playerY: 128,
        noteStartY: 24,
        noteCatchY: 120,
        noteMissY: 137,
        noteSlots: 3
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
    defaultPlayerGrid: defaultPlayerGrid,
    defaultNoteGrid: defaultNoteGrid,
    gbFreqValue: gbFreqValue,
    clampInt: clampInt,
    cloneGrid: cloneGrid,
    makeModel: makeModel
  };
})(window);

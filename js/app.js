/* GB maker: editor UI, browser preview game, Web Audio preview and ROM export. */
(function (global) {
  'use strict';

  var GBM = global.GBM;
  var FRAME_MS = 1000 / 59.73; // Game Boy DMG frame rate
  var TITLE_MAX = 15;

  var state = null;
  var model = null;
  var audio = null;
  var audioEnabled = false;
  var audioSupported = true;
  var audioUserDisabled = false;
  var keys = { left: false, right: false };
  var game = null;
  var buildState = { result: null, error: null };
  var buildTimer = null;
  var dom = {};
  var paletteButtons = [];
  var stepButtons = [];
  var bassSlotButtons = [];
  var bassPaletteButtons = [];
  var bassStepButtons = [];
  var playerCells = [];
  var noteCells = [];
  var bgCanvas = null;
  var bgCtx = null;
  var bgDirty = true;
  var toastTimer = null;
  var glyphCache = Object.create(null);
  var lastTs = 0;
  var accumulator = 0;
  var lastDownloadUrl = null;

  function $(id) { return document.getElementById(id); }

  function init() {
    if (!GBM || !GBM.Model || !GBM.font || !GBM.CodeBuilder || !GBM.buildRom || !GBM.AudioPreview) {
      fatal('Builder modules did not load. Check the script files and reload.');
      return;
    }

    state = {
      title: 'BEAT CATCHER',
      theme: 'midnight',
      difficulty: 'normal',
      steps: GBM.Model.DEFAULT_TUNE.slice(),
      bpm: 112,
      brush: 8,
      bassNotes: GBM.Model.DEFAULT_BASS_NOTES.slice(),
      bassTriggers: GBM.Model.DEFAULT_BASS_TRIGGERS.slice(),
      bassSlot: 0,
      playerGrid: GBM.Model.defaultPlayerGrid(),
      noteGrid: GBM.Model.defaultNoteGrid()
    };

    game = {
      mode: 'title',
      playerX: 72,
      score: 0,
      lives: 3,
      notes: makeNotes(),
      spawnTimer: 28,
      randSeed: 0x3F
    };

    cacheDom();
    setupAudio();
    setupCanvas();
    bindUi();
    buildNotePalette();
    buildTuneGrid();
    buildBassEditor();
    buildSpriteGrid(dom.playerGrid, true);
    buildSpriteGrid(dom.noteGrid, false);
    renderSpriteCells();

    dom.titleInput.value = state.title;
    dom.tempoInput.value = String(state.bpm);
    dom.tempoValue.textContent = state.bpm + ' BPM';

    syncThemeButtons();
    syncDifficultyButtons();
    refreshModel();
    syncAudioUi();
    updateOverlay();
    updatePreviewCaption();
    runBuild();

    lastTs = 0;
    accumulator = 0;
    global.requestAnimationFrame(frameLoop);
  }

  function fatal(message) {
    var log = document.getElementById('buildLog');
    var badge = document.getElementById('buildBadge');
    if (log) log.textContent = message;
    if (badge) {
      badge.textContent = 'Load error';
      badge.classList.add('warn');
    }
    if (global.console && console.error) console.error(message);
  }

  function cacheDom() {
    dom.titleInput = $('titleInput');
    dom.titleCount = $('titleCount');
    dom.themeControl = $('themeControl');
    dom.difficultyControl = $('difficultyControl');
    dom.paceHelp = $('paceHelp');
    dom.notePalette = $('notePalette');
    dom.tuneGrid = $('tuneGrid');
    dom.bassSlots = $('bassSlots');
    dom.bassPalette = $('bassPalette');
    dom.bassGrid = $('bassGrid');
    dom.bassClearBtn = $('bassClearBtn');
    dom.tempoInput = $('tempoInput');
    dom.tempoValue = $('tempoValue');
    dom.tunePlayBtn = $('tunePlayBtn');
    dom.tuneClearBtn = $('tuneClearBtn');
    dom.tuneResetBtn = $('tuneResetBtn');
    dom.playerGrid = $('playerGrid');
    dom.noteGrid = $('noteGrid');
    dom.resetArtBtn = $('resetArtBtn');
    dom.previewCanvas = $('previewCanvas');
    dom.canvasOverlay = $('canvasOverlay');
    dom.leftBtn = $('leftBtn');
    dom.rightBtn = $('rightBtn');
    dom.startBtn = $('startBtn');
    dom.previewCaption = $('previewCaption');
    dom.soundToggleBtn = $('soundToggleBtn');
    dom.soundToggleLabel = $('soundToggleLabel');
    dom.audioStatus = $('audioStatus');
    dom.buildPanel = $('buildPanel');
    dom.buildBadge = $('buildBadge');
    dom.buildChecks = $('buildChecks');
    dom.buildLog = $('buildLog');
    dom.buildDetails = $('buildDetails');
    dom.romFileName = $('romFileName');
    dom.exportBtn = $('exportBtn');
    dom.topExportBtn = $('topExportBtn');
    dom.topSoundBtn = $('topSoundBtn');
    dom.copyNotesBtn = $('copyNotesBtn');
    dom.toast = $('toast');
    dom.downloadFallback = $('downloadFallback');
  }

  function setupAudio() {
    audio = new GBM.AudioPreview({
      getConfig: function () {
        return {
          steps: state.steps,
          bpm: state.bpm,
          bassNotes: state.bassNotes,
          bassTriggers: state.bassTriggers
        };
      },
      shouldResumeLoop: function () {
        return audioEnabled && (game.mode === 'title' || game.mode === 'playing');
      },
      onChange: function () {
        syncAudioUi();
      }
    });
    audioSupported = audio.isSupported();
  }

  function setupCanvas() {
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = 160;
    bgCanvas.height = 144;
    bgCtx = bgCanvas.getContext('2d');
    bgCtx.imageSmoothingEnabled = false;
    dom.previewCanvas.getContext('2d').imageSmoothingEnabled = false;
  }

  function rawConfig() {
    return {
      title: state.title,
      theme: state.theme,
      difficulty: state.difficulty,
      steps: state.steps,
      bpm: state.bpm,
      bassNotes: state.bassNotes,
      bassTriggers: state.bassTriggers,
      playerGrid: state.playerGrid,
      noteGrid: state.noteGrid
    };
  }

  function refreshModel() {
    model = GBM.Model.makeModel(rawConfig());
    document.body.dataset.theme = model.themeKey;
    dom.romFileName.textContent = model.fileName;
    dom.titleCount.textContent = GBM.font.sanitizeTitle(state.title, TITLE_MAX).length + '/' + TITLE_MAX;
    dom.paceHelp.textContent = model.difficulty.blurb;
    dom.tempoValue.textContent = state.bpm + ' BPM';
    bgDirty = true;
    scheduleBuild();
  }

  // ------------------------------------------------------------------
  // Editor controls
  // ------------------------------------------------------------------
  function bindUi() {
    dom.titleInput.addEventListener('input', function () {
      state.title = dom.titleInput.value;
      refreshModel();
    });

    Array.prototype.forEach.call(dom.themeControl.querySelectorAll('[data-theme]'), function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.dataset.theme;
        if (!GBM.Model.THEMES[key]) return;
        state.theme = key;
        syncThemeButtons();
        refreshModel();
      });
    });

    Array.prototype.forEach.call(dom.difficultyControl.querySelectorAll('[data-difficulty]'), function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.dataset.difficulty;
        if (!GBM.Model.DIFFICULTY[key]) return;
        state.difficulty = key;
        syncDifficultyButtons();
        refreshModel();
      });
    });

    dom.tempoInput.addEventListener('input', function () {
      state.bpm = GBM.Model.clampInt(dom.tempoInput.value, 72, 180, 112);
      refreshModel();
    });

    dom.tunePlayBtn.addEventListener('click', function () {
      auditionTune('Playing your 16-step tune');
    });

    dom.topSoundBtn.addEventListener('click', function () {
      auditionTune('Sound test: playing your tune');
    });

    dom.tuneClearBtn.addEventListener('click', function () {
      state.steps = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      renderTuneGrid();
      refreshModel();
      toast('Tune cleared. Paint notes to build a new loop.');
    });

    dom.tuneResetBtn.addEventListener('click', function () {
      state.steps = GBM.Model.DEFAULT_TUNE.slice();
      renderTuneGrid();
      refreshModel();
      toast('Tune reset to the default hook.');
    });

    dom.bassClearBtn.addEventListener('click', function () {
      state.bassTriggers = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      renderBassGrid();
      refreshModel();
      toast('Bass triggers cleared. Switch steps back on to bring the bass in.');
    });

    dom.resetArtBtn.addEventListener('click', function () {
      state.playerGrid = GBM.Model.defaultPlayerGrid();
      state.noteGrid = GBM.Model.defaultNoteGrid();
      renderSpriteCells();
      refreshModel();
      toast('Sprite art reset.');
    });

    dom.exportBtn.addEventListener('click', exportRom);
    dom.topExportBtn.addEventListener('click', exportRom);
    dom.copyNotesBtn.addEventListener('click', copyTestNotes);

    dom.soundToggleBtn.addEventListener('click', function () {
      if (!audioSupported) {
        toast('Audio is not available in this browser');
        return;
      }
      if (audioEnabled) {
        audioEnabled = false;
        audioUserDisabled = true;
        audio.stopMusic();
        syncAudioUi();
        toast('Preview sound off. Catch blips and music are muted.');
        return;
      }
      if (!unlockAudio(false)) {
        toast('Audio is not available in this browser');
        return;
      }
      if (game.mode === 'title' || game.mode === 'playing') {
        audio.startLoop(true);
      } else {
        audio.playOnce();
      }
      syncAudioUi();
      toast('Preview sound on.');
    });

    bindHold(dom.leftBtn, 'left');
    bindHold(dom.rightBtn, 'right');

    dom.startBtn.addEventListener('click', function () {
      if (game.mode !== 'playing') startGame();
    });

    dom.previewCanvas.addEventListener('click', function () {
      if (game.mode !== 'playing') startGame();
    });

    global.addEventListener('keydown', onKeyDown);
    global.addEventListener('keyup', onKeyUp);
    global.addEventListener('blur', function () {
      keys.left = false;
      keys.right = false;
      dom.leftBtn.classList.remove('held');
      dom.rightBtn.classList.remove('held');
    });
  }

  function syncThemeButtons() {
    Array.prototype.forEach.call(dom.themeControl.querySelectorAll('[data-theme]'), function (btn) {
      var active = btn.dataset.theme === state.theme;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function syncDifficultyButtons() {
    Array.prototype.forEach.call(dom.difficultyControl.querySelectorAll('[data-difficulty]'), function (btn) {
      var active = btn.dataset.difficulty === state.difficulty;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function buildNotePalette() {
    dom.notePalette.textContent = '';
    paletteButtons = [];
    for (var i = 0; i < 16; i++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-btn';
      btn.dataset.note = String(i);
      btn.textContent = i === 0 ? 'REST' : GBM.Model.NOTE_NAMES[i];
      btn.setAttribute('aria-label', i === 0 ? 'Brush: rest' : 'Brush: ' + GBM.Model.NOTE_NAMES[i]);
      bindPaletteButton(btn, i);
      dom.notePalette.appendChild(btn);
      paletteButtons.push(btn);
    }
    renderPalette();
  }

  function bindPaletteButton(btn, index) {
    btn.addEventListener('click', function () {
      state.brush = index;
      renderPalette();
    });
  }

  function renderPalette() {
    paletteButtons.forEach(function (btn, i) {
      var active = i === state.brush;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function buildTuneGrid() {
    dom.tuneGrid.textContent = '';
    stepButtons = [];
    for (var i = 0; i < 16; i++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'step-btn';
      btn.dataset.step = String(i + 1);
      bindStepButton(btn, i);
      dom.tuneGrid.appendChild(btn);
      stepButtons.push(btn);
    }
    renderTuneGrid();
  }

  function bindStepButton(btn, index) {
    btn.addEventListener('click', function () {
      paintStep(index);
    });
  }

  function paintStep(index) {
    state.steps[index] = state.brush;
    renderTuneGrid();
    refreshModel();
  }

  function renderTuneGrid() {
    stepButtons.forEach(function (btn, i) {
      var note = state.steps[i] | 0;
      btn.dataset.note = String(note);
      btn.textContent = note === 0 ? '—' : GBM.Model.NOTE_NAMES[note];
      btn.setAttribute('aria-label', 'Step ' + (i + 1) + ': ' + (note === 0 ? 'rest' : GBM.Model.NOTE_NAMES[note]));
    });
  }

  function buildBassEditor() {
    dom.bassSlots.textContent = '';
    bassSlotButtons = [];
    for (var i = 0; i < 4; i++) {
      var slotBtn = document.createElement('button');
      slotBtn.type = 'button';
      slotBtn.className = 'bass-slot-btn';
      var small = document.createElement('small');
      small.textContent = 'BASS ' + (i + 1);
      var strong = document.createElement('strong');
      strong.textContent = '—';
      slotBtn.appendChild(small);
      slotBtn.appendChild(strong);
      bindBassSlotButton(slotBtn, i);
      dom.bassSlots.appendChild(slotBtn);
      bassSlotButtons.push(slotBtn);
    }

    dom.bassPalette.textContent = '';
    bassPaletteButtons = [];
    var names = GBM.Model.BASS_NOTE_NAMES;
    for (var n = 0; n < names.length; n++) {
      var noteBtn = document.createElement('button');
      noteBtn.type = 'button';
      noteBtn.className = 'palette-btn';
      noteBtn.textContent = names[n];
      noteBtn.setAttribute('aria-label', 'Bass note ' + names[n]);
      bindBassPaletteButton(noteBtn, n);
      dom.bassPalette.appendChild(noteBtn);
      bassPaletteButtons.push(noteBtn);
    }

    dom.bassGrid.textContent = '';
    bassStepButtons = [];
    for (var s = 0; s < 16; s++) {
      var stepBtn = document.createElement('button');
      stepBtn.type = 'button';
      stepBtn.className = 'bass-step-btn';
      stepBtn.dataset.step = String(s + 1);
      bindBassStepButton(stepBtn, s);
      dom.bassGrid.appendChild(stepBtn);
      bassStepButtons.push(stepBtn);
    }

    renderBassEditor();
  }

  function bindBassSlotButton(btn, index) {
    btn.addEventListener('click', function () {
      state.bassSlot = index;
      renderBassSlots();
      renderBassPalette();
    });
  }

  function bindBassPaletteButton(btn, index) {
    btn.addEventListener('click', function () {
      state.bassNotes[state.bassSlot] = index;
      renderBassSlots();
      renderBassPalette();
      refreshModel();
    });
  }

  function bindBassStepButton(btn, index) {
    btn.addEventListener('click', function () {
      state.bassTriggers[index] = state.bassTriggers[index] ? 0 : 1;
      renderBassGrid();
      refreshModel();
    });
  }

  function renderBassEditor() {
    renderBassSlots();
    renderBassPalette();
    renderBassGrid();
  }

  function renderBassSlots() {
    var names = GBM.Model.BASS_NOTE_NAMES;
    bassSlotButtons.forEach(function (btn, i) {
      var noteIndex = state.bassNotes[i] | 0;
      var name = names[noteIndex] || '—';
      var strong = btn.querySelector('strong');
      if (strong) strong.textContent = name;
      var active = i === state.bassSlot;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.setAttribute('aria-label', 'Bass slot ' + (i + 1) + ': ' + name + (active ? ', selected' : ''));
    });
  }

  function renderBassPalette() {
    var current = state.bassNotes[state.bassSlot] | 0;
    bassPaletteButtons.forEach(function (btn, i) {
      var active = i === current;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function renderBassGrid() {
    bassStepButtons.forEach(function (btn, i) {
      var active = !!state.bassTriggers[i];
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-label', 'Bass trigger step ' + (i + 1) + ': ' + (active ? 'on' : 'off'));
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function buildSpriteGrid(container, isPlayer) {
    container.textContent = '';
    var cells = [];
    for (var i = 0; i < 64; i++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pixel-cell';
      btn.dataset.index = String(i);
      container.appendChild(btn);
      cells.push(btn);
    }
    if (isPlayer) playerCells = cells;
    else noteCells = cells;

    container.addEventListener('click', function (event) {
      if (!event.target || !event.target.closest) return;
      var cell = event.target.closest('.pixel-cell');
      if (!cell) return;
      var index = Number(cell.dataset.index);
      var grid = isPlayer ? state.playerGrid : state.noteGrid;
      var row = Math.floor(index / 8);
      var col = index % 8;
      grid[row][col] = (grid[row][col] + 1) & 3;
      updateSpriteCell(cell, grid[row][col], index);
      refreshModel();
    });
  }

  function updateSpriteCell(cell, value, index) {
    var row = Math.floor(index / 8) + 1;
    var col = index % 8 + 1;
    var names = ['transparent', 'ink 1', 'ink 2', 'ink 3'];
    cell.dataset.ink = String(value);
    cell.setAttribute('aria-label', 'Pixel row ' + row + ', column ' + col + ': ' + names[value]);
  }

  function renderSpriteCells() {
    for (var i = 0; i < 64; i++) {
      var row = Math.floor(i / 8);
      var col = i % 8;
      if (playerCells[i]) updateSpriteCell(playerCells[i], state.playerGrid[row][col], i);
      if (noteCells[i]) updateSpriteCell(noteCells[i], state.noteGrid[row][col], i);
    }
  }

  // ------------------------------------------------------------------
  // Build and export
  // ------------------------------------------------------------------
  function scheduleBuild() {
    if (dom.buildBadge) {
      dom.buildBadge.textContent = 'Checking…';
      dom.buildBadge.classList.add('warn');
    }
    if (buildTimer) clearTimeout(buildTimer);
    buildTimer = setTimeout(runBuild, 90);
  }

  function runBuild() {
    if (buildTimer) {
      clearTimeout(buildTimer);
      buildTimer = null;
    }
    var result = null;
    var error = null;
    try {
      result = GBM.buildRom(rawConfig());
    } catch (err) {
      error = err || new Error('Unknown build error');
    }

    if (error) {
      buildState.result = null;
      buildState.error = error;
      dom.buildLog.textContent = 'BUILD FAILED\n\n' + (error.message || String(error)) + '\n\nThe preview still works, but export is paused until this is fixed.';
      dom.buildChecks.querySelectorAll('li').forEach(function (li) {
        li.className = 'fail';
      });
      dom.buildBadge.textContent = 'Check build';
      dom.buildBadge.classList.add('warn');
      if (dom.buildDetails) dom.buildDetails.open = true;
      return;
    }

    buildState.result = result;
    buildState.error = null;
    dom.buildLog.textContent = result.log;
    dom.buildChecks.querySelectorAll('li').forEach(function (li) {
      li.className = result.checks[li.dataset.check] ? 'ok' : 'fail';
    });
    dom.buildBadge.textContent = 'Ready';
    dom.buildBadge.classList.remove('warn');
    dom.romFileName.textContent = result.filename;
  }

  function exportRom() {
    runBuild();
    if (!buildState.result) {
      toast('Build needs a fix. Open Build log for details.');
      if (dom.buildPanel && dom.buildPanel.scrollIntoView) {
        dom.buildPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    var result = buildState.result;
    var blob = new Blob([result.rom], { type: 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    if (lastDownloadUrl) URL.revokeObjectURL(lastDownloadUrl);
    lastDownloadUrl = url;
    triggerDownload(url, result.filename);
    showDownloadFallback(url, result.filename, result.rom);
    toast('Exported ' + result.filename + ' — 32 KB. If it did not save, use the link in Build the ROM.');
  }

  function triggerDownload(url, filename) {
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function showDownloadFallback(url, filename, romBytes) {
    if (!dom.downloadFallback) return;
    dom.downloadFallback.textContent = '';
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.textContent = 'Download ' + filename + ' again';
    link.className = 'download-link';
    dom.downloadFallback.appendChild(link);

    // On iPhone, the share sheet is a reliable way to save a .gb to Files.
    try {
      if (global.File && global.navigator && global.navigator.share && global.navigator.canShare) {
        var file = new global.File([romBytes], filename, { type: 'application/octet-stream' });
        if (global.navigator.canShare({ files: [file] })) {
          var shareBtn = document.createElement('button');
          shareBtn.type = 'button';
          shareBtn.className = 'text-btn';
          shareBtn.textContent = 'Share / save .gb';
          shareBtn.addEventListener('click', function () {
            try {
              var shared = global.navigator.share({
                files: [file],
                title: filename,
                text: 'Game Boy ROM built with GBM-1'
              });
              if (shared && shared.catch) {
                shared.catch(function () { /* user dismissed the share sheet */ });
              }
            } catch (err) {
              toast('Sharing is not available here. Use the download link.');
            }
          });
          dom.downloadFallback.appendChild(shareBtn);
        }
      }
    } catch (err) { /* share is optional */ }
  }

  function copyTestNotes() {
    runBuild();
    var result = buildState.result;
    var lines = [];
    lines.push('GBM-1 · GAME BOY GAME MAKER · TEST NOTES');
    lines.push('ROM: ' + (result ? result.filename : model.fileName));
    lines.push('Title: ' + model.title);
    lines.push('Screen style: ' + model.theme.label);
    lines.push('Pace: ' + model.difficulty.label);
    lines.push('Tune: 16 steps at ' + state.bpm + ' BPM');
    lines.push('Bass: ' + model.bassNotes.map(function (index) {
      return GBM.Model.BASS_NOTE_NAMES[index] || '?';
    }).join(' > ') + ' | ' + state.bassTriggers.filter(function (v) { return v; }).length + ' trigger steps');
    lines.push('Sound: pulse 1 melody, pulse 2 bass, noise channel 4 SFX');
    lines.push('');
    lines.push('BROWSER CHECK');
    lines.push('1. In the live preview, press START / A. Sound unlocks on that tap.');
    lines.push('2. The 16-step tune loops, with the bass line on your lit trigger steps. Arrow keys or the ◀ ▶ buttons move.');
    lines.push('3. Catch a falling beat: score + bright noise blip.');
    lines.push('4. Miss a beat: one of 3 lives lost + lower noise blip.');
    lines.push('5. Three misses: game over and music stops. Press A or START to replay.');
    lines.push('');
    lines.push('ROM CHECK');
    lines.push('1. Export the .gb and load it in a Game Boy emulator or flash cart.');
    lines.push('2. The title screen plays the tune. Press START / A to begin.');
    lines.push('3. Left / Right moves the player. Catch the falling notes.');
    lines.push('4. Noise SFX on catch and miss. Melody and bass continue until game over.');
    lines.push('');
    lines.push('BUILD CHECKS');
    if (result) {
      lines.push(result.log);
    } else if (buildState.error) {
      lines.push('Build failed: ' + (buildState.error.message || String(buildState.error)));
    } else {
      lines.push('Build not run yet.');
    }
    var text = lines.join('\n');

    if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast('Test notes copied to the clipboard.');
      }).catch(function () {
        fallbackCopy(text);
      });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    try {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(area);
      toast(ok ? 'Test notes copied to the clipboard.' : 'Could not copy automatically. Select the build log to copy.');
    } catch (err) {
      toast('Could not copy automatically. Select the build log to copy.');
    }
  }

  // ------------------------------------------------------------------
  // Audio UI
  // ------------------------------------------------------------------
  function unlockAudio(enableIfIdle) {
    var ok = audio.ensure();
    audioSupported = ok;
    if (!ok) {
      audioEnabled = false;
      syncAudioUi();
      return false;
    }
    if (enableIfIdle) {
      if (!audioUserDisabled) audioEnabled = true;
    } else {
      audioUserDisabled = false;
      audioEnabled = true;
    }
    syncAudioUi();
    return true;
  }

  function auditionTune(message) {
    if (!unlockAudio(false)) {
      toast('Audio is not available in this browser');
      return;
    }
    audio.playOnce();
    syncAudioUi();
    toast(message || 'Playing your tune');
  }

  function syncAudioUi() {
    if (!dom.soundToggleBtn) return;
    if (!audioSupported) {
      dom.soundToggleBtn.disabled = true;
      dom.soundToggleBtn.setAttribute('aria-pressed', 'false');
      dom.soundToggleLabel.textContent = 'Preview sound unavailable';
      dom.audioStatus.textContent = 'Audio: unavailable';
    } else {
      dom.soundToggleBtn.disabled = false;
      dom.soundToggleBtn.setAttribute('aria-pressed', audioEnabled ? 'true' : 'false');
      dom.soundToggleLabel.textContent = audioEnabled ? 'Disable preview sound' : 'Enable preview sound';
      var status = 'Audio: ';
      if (!audioEnabled) {
        status += audioUserDisabled ? 'off' : 'waiting for a tap';
      } else if (audio.isAuditioning()) {
        status += 'on · tune preview';
      } else if (audio.isLooping()) {
        status += 'on · music playing';
      } else {
        status += 'on';
      }
      dom.audioStatus.textContent = status;
    }
    if (dom.tunePlayBtn) {
      dom.tunePlayBtn.setAttribute('aria-pressed', audio.isAuditioning() ? 'true' : 'false');
    }
  }

  // ------------------------------------------------------------------
  // Browser game preview
  // ------------------------------------------------------------------
  function makeNotes() {
    return [
      { active: false, x: 0, y: 0 },
      { active: false, x: 0, y: 0 },
      { active: false, x: 0, y: 0 }
    ];
  }

  function randomByte() {
    var a = game.randSeed & 0xFF;
    var carry = a & 1;
    a = a >> 1;
    if (carry) a ^= 0xB4;
    a &= 0xFF;
    if (a === 0) a = 0x3F;
    game.randSeed = a;
    return a;
  }

  function spawnNote() {
    for (var i = 0; i < 3; i++) {
      if (!game.notes[i].active) {
        var r = randomByte();
        var x = (((((r & 0x1F) * 5) >> 3) & 0x1F) << 3);
        game.notes[i].active = true;
        game.notes[i].x = x;
        game.notes[i].y = 24;
        return true;
      }
    }
    return false;
  }

  function startGame() {
    if (game.mode === 'playing') return;

    unlockAudio(true);

    game.mode = 'playing';
    game.playerX = 72;
    game.score = 0;
    game.lives = 3;
    game.notes = makeNotes();
    game.spawnTimer = model ? model.initialSpawn : 28;
    game.randSeed = 0x3F;
    keys.left = false;
    keys.right = false;
    bgDirty = true;

    updateOverlay();
    updatePreviewCaption();

    if (audioEnabled) {
      audio.startLoop(true);
      audio.sfxStart();
    }
    syncAudioUi();
  }

  function endGame() {
    game.mode = 'over';
    game.notes.forEach(function (note) { note.active = false; });
    audio.stopMusic();
    bgDirty = true;
    updateOverlay();
    updatePreviewCaption();
    syncAudioUi();
  }

  function stepGame() {
    if (game.mode !== 'playing') return;

    // Match the ROM's input order: right first, then left.
    if (keys.right && game.playerX < 152) game.playerX += 2;
    if (keys.left && game.playerX >= 2) game.playerX -= 2;

    if (game.spawnTimer === 0) {
      game.spawnTimer = spawnNote() ? model.spawnFrames : 8;
    } else {
      game.spawnTimer--;
    }

    for (var i = 0; i < game.notes.length; i++) {
      var note = game.notes[i];
      if (!note.active) continue;
      note.y += 1;

      if (note.y >= 137) {
        note.active = false;
        if (audioEnabled) audio.sfxMiss();
        game.lives--;
        bgDirty = true;
        if (game.lives <= 0) {
          endGame();
          return;
        }
      } else if (note.y >= 120) {
        if (game.playerX + 8 > note.x && game.playerX < note.x + 8) {
          note.active = false;
          game.score = Math.min(999, game.score + 1);
          if (audioEnabled) audio.sfxCatch();
          bgDirty = true;
        }
      }
    }
  }

  function frameLoop(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(120, ts - lastTs);
    lastTs = ts;
    accumulator += dt;

    var guard = 0;
    while (accumulator >= FRAME_MS && guard < 5) {
      stepGame();
      accumulator -= FRAME_MS;
      guard++;
    }
    if (guard >= 5) accumulator = 0;

    drawFrame();
    global.requestAnimationFrame(frameLoop);
  }

  // ------------------------------------------------------------------
  // Preview renderer: same screen layout and art as the exported ROM.
  // ------------------------------------------------------------------
  function glyphPixels(ch) {
    if (!glyphCache[ch]) glyphCache[ch] = GBM.font.glyphToPixels(ch);
    return glyphCache[ch];
  }

  function tileIndexForDigit(digit) {
    return GBM.font.tileIndexForChar(String(digit));
  }

  function threeDigits(value) {
    var text = String(Math.max(0, Math.min(999, value | 0)));
    while (text.length < 3) text = '0' + text;
    return text;
  }

  function drawStatusPlayRow() {
    var row = model.statusPlay.slice();
    var score = threeDigits(game.score);
    row[6] = tileIndexForDigit(score.charAt(0));
    row[7] = tileIndexForDigit(score.charAt(1));
    row[8] = tileIndexForDigit(score.charAt(2));
    row[16] = tileIndexForDigit(Math.max(0, game.lives));
    return row;
  }

  function drawOverRow1() {
    var row = model.row1Over.slice();
    var score = threeDigits(game.score);
    row[17] = tileIndexForDigit(score.charAt(0));
    row[18] = tileIndexForDigit(score.charAt(1));
    row[19] = tileIndexForDigit(score.charAt(2));
    return row;
  }

  function drawBackground() {
    if (!bgCtx || !model) return;
    var theme = model.theme;
    bgCtx.fillStyle = theme.bg;
    bgCtx.fillRect(0, 0, 160, 144);
    bgCtx.fillStyle = theme.fg;

    var row0 = model.titleRow;
    var row1;
    var row2;
    if (game.mode === 'playing') {
      row1 = model.row1Title;
      row2 = drawStatusPlayRow();
    } else if (game.mode === 'over') {
      row1 = drawOverRow1();
      row2 = model.row2Over;
    } else {
      row1 = model.row1Title;
      row2 = model.statusTitle;
    }

    drawTileRow(row0, 0);
    drawTileRow(row1, 1);
    drawTileRow(row2, 2);
    drawTileRow(model.controlsRow, 17);

    bgDirty = false;
  }

  function drawTileRow(tiles, rowIndex) {
    var yBase = rowIndex * 8;
    for (var col = 0; col < 20; col++) {
      var tile = tiles[col];
      if (!tile || tile === 1) continue;
      var ch = GBM.font.charFromTile(tile);
      var pixels = glyphPixels(ch);
      for (var y = 0; y < 8; y++) {
        for (var x = 0; x < 5; x++) {
          if (pixels[y][x + 1] === 3) {
            bgCtx.fillRect(col * 8 + x + 1, yBase + y, 1, 1);
          }
        }
      }
    }
  }

  function drawSprite(grid, screenX, screenY) {
    if (!grid || !model) return;
    var ctx = dom.previewCanvas.getContext('2d');
    var shades = model.theme.spriteShades;
    var lastColor = null;
    for (var y = 0; y < 8; y++) {
      for (var x = 0; x < 8; x++) {
        var value = grid[y][x] | 0;
        if (value === 0) continue;
        var color = shades[value];
        if (!color) continue;
        if (color !== lastColor) {
          ctx.fillStyle = color;
          lastColor = color;
        }
        ctx.fillRect(screenX + x, screenY + y, 1, 1);
      }
    }
  }

  function drawFrame() {
    if (!dom.previewCanvas) return;
    var ctx = dom.previewCanvas.getContext('2d');
    if (bgDirty) drawBackground();
    ctx.drawImage(bgCanvas, 0, 0);

    if (game.mode === 'playing') {
      for (var i = 0; i < game.notes.length; i++) {
        var note = game.notes[i];
        if (note.active) drawSprite(model.noteGrid, note.x, note.y);
      }
      drawSprite(model.playerGrid, game.playerX, model.layout.playerY);
    }
  }

  function updateOverlay() {
    if (!dom.canvasOverlay) return;
    if (game.mode === 'playing') {
      dom.canvasOverlay.classList.add('hidden');
    } else if (game.mode === 'over') {
      dom.canvasOverlay.classList.remove('hidden');
      dom.canvasOverlay.firstElementChild.textContent = 'PRESS A TO REPLAY';
    } else {
      dom.canvasOverlay.classList.remove('hidden');
      dom.canvasOverlay.firstElementChild.textContent = 'TAP START TO PLAY';
    }
  }

  function updatePreviewCaption() {
    if (!dom.previewCaption) return;
    if (game.mode === 'playing') {
      dom.previewCaption.textContent = 'Arrow keys or the ◀ ▶ buttons move. Catch every beat — three misses ends the round.';
    } else if (game.mode === 'over') {
      dom.previewCaption.textContent = 'Round over. Press A or START to replay. Music is off until you restart.';
    } else {
      dom.previewCaption.textContent = 'Press START / A to begin. Sound unlocks after that tap. Arrow keys or ◀ ▶ move; catch the falling beats.';
    }
  }

  // ------------------------------------------------------------------
  // Preview input
  // ------------------------------------------------------------------
  function bindHold(button, keyName) {
    function press(event) {
      if (event) event.preventDefault();
      keys[keyName] = true;
      button.classList.add('held');
      try {
        if (event && button.setPointerCapture) button.setPointerCapture(event.pointerId);
      } catch (err) { /* pointer capture is optional */ }
    }
    function release() {
      keys[keyName] = false;
      button.classList.remove('held');
    }
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('contextmenu', function (event) { event.preventDefault(); });
  }

  function isTypingTarget(target) {
    if (!target || !target.tagName) return false;
    var tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  function isInteractiveTarget(target) {
    if (!target || !target.closest) return false;
    return !!target.closest('button, a, summary, input, select, textarea, [contenteditable="true"]');
  }

  function onKeyDown(event) {
    if (isTypingTarget(event.target)) return;

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      if (game.mode === 'playing') {
        if (event.key === 'ArrowLeft') keys.left = true;
        else keys.right = true;
        event.preventDefault();
      }
      return;
    }

    if (event.code === 'Space' || event.key === 'Enter') {
      if (isInteractiveTarget(event.target)) return; // let focused buttons work normally
      event.preventDefault();
      if (game.mode !== 'playing') startGame();
      return;
    }

    if (event.code === 'KeyA') {
      event.preventDefault();
      if (game.mode !== 'playing') startGame();
    }
  }

  function onKeyUp(event) {
    if (event.key === 'ArrowLeft') keys.left = false;
    if (event.key === 'ArrowRight') keys.right = false;
  }

  function toast(message) {
    if (!dom.toast) return;
    dom.toast.textContent = message;
    dom.toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      dom.toast.classList.remove('show');
    }, 3200);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);

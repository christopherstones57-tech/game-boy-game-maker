/* GB maker: editor UI, browser preview game, Web Audio preview and ROM export. */
(function (global) {
  'use strict';

  var GBM = global.GBM;
  var FRAME_MS = 1000 / 59.73; // Game Boy DMG frame rate
  var TITLE_MAX = 15;
  var BEST_SCORE_KEY = 'gbm-best-score';
  var PROJECT_KEY = 'gbm-project';
  var PROJECT_FORMAT = 'gbm-project';
  var PROJECT_VERSION = 1;
  var SAVE_DELAY_MS = 420;

  var state = null;
  var model = null;
  var audio = null;
  var audioEnabled = false;
  var audioSupported = true;
  var audioUserDisabled = false;
  var keys = { left: false, right: false, up: false, down: false, jump: false, shoot: false };
  var kbdKeys = { left: false, right: false, up: false, down: false, jump: false, shoot: false };
  var padKeys = { left: false, right: false, up: false, down: false, jump: false, shoot: false };
  var touchKeys = Object.create(null);
  var pointerKeys = Object.create(null);
  var game = null;
  var buildState = { result: null, error: null };
  var buildTimer = null;
  var dom = {};
  var paletteButtons = [];
  var stepButtons = [];
  var bassSlotButtons = [];
  var bassPaletteButtons = [];
  var bassStepButtons = [];
  var levelTabButtons = [];
  var levelBrushButtons = [];
  var tileCanvasCache = Object.create(null);
  var recentElevatorPaints = []; // elevator tiles painted since the buttons last changed
  var previewLevelStamp = ''; // level codes the live preview is playing, to spot edits
  var artCells = [];
  var ART_ASSETS = [
    { key: 'hero0', label: 'Hero frame A' },
    { key: 'hero1', label: 'Hero frame B' },
    { key: 'hero2', label: 'Hero frame C' },
    { key: 'heroTall0', label: 'Tall hero frame A', tall: true },
    { key: 'heroTall1', label: 'Tall hero frame B', tall: true },
    { key: 'heroTall2', label: 'Tall hero frame C', tall: true },
    { key: 'enemy0', label: 'Enemy frame A' },
    { key: 'enemy1', label: 'Enemy frame B' },
    { key: 'bouncer0', label: 'Bouncer frame A' },
    { key: 'bouncer1', label: 'Bouncer frame B' },
    { key: 'sprinter0', label: 'Sprinter frame A' },
    { key: 'sprinter1', label: 'Sprinter frame B' },
    { key: 'hunter0', label: 'Hunter frame A' },
    { key: 'hunter1', label: 'Hunter frame B' },
    { key: 'solid', label: 'Solid block', block: true },
    { key: 'platform', label: 'Platform block', block: true },
    { key: 'bouncy', label: 'Bouncy block', block: true },
    { key: 'note', label: 'Note', block: true },
    { key: 'hazard', label: 'Hazard', block: true },
    { key: 'exit', label: 'Exit door', block: true },
    { key: 'ice', label: 'Ice block', block: true },
    { key: 'crumble', label: 'Crumble block', block: true },
    { key: 'beltR', label: 'Belt right', block: true },
    { key: 'beltL', label: 'Belt left', block: true },
    { key: 'complete', label: 'Game complete', block: true },
    { key: 'elevator', label: 'Elevator block', block: true },
    { key: 'spikesDown', label: 'Spikes retracted', block: true },
    { key: 'spikesUp', label: 'Spikes raised', block: true },
    { key: 'bgHouse', label: 'Background house (16×16)', size: 16, background: true },
    { key: 'bgTree', label: 'Background tree (16×16)', size: 16, background: true },
    { key: 'bgRock', label: 'Background rock (16×16)', size: 16, background: true },
    { key: 'bgCastle', label: 'Background castle (16×16)', size: 16, background: true },
    { key: 'bgHill', label: 'Background hill (16×16)', size: 16, background: true },
    { key: 'bgBush', label: 'Background bush (16×16)', size: 16, background: true },
    { key: 'bgFence', label: 'Background fence (16×16)', size: 16, background: true },
    { key: 'bgCloud', label: 'Background cloud (16×16)', size: 16, background: true }
  ];
  var bgCanvas = null;
  var bgCtx = null;
  var bgDirty = true;
  var toastTimer = null;
  var glyphCache = Object.create(null);
  var lastTs = 0;
  var accumulator = 0;
  var lastDownloadUrl = null;
  var lastProjectUrl = null;
  var autosaveReady = false;
  var saveTimer = null;
  var lastSavedAt = 0;
  var saveFailed = false;
  var LEVEL_ZOOMS = [1, 1.5, 2, 3, 4];
  var levelZoomIndex = 0;
  var levelPanMode = false;

  function $(id) { return document.getElementById(id); }

  // The exported ROM keeps the best score in battery-backed SRAM; the preview
  // mirrors that save with localStorage so it survives a reload.
  function loadBestScore() {
    try {
      if (!global.localStorage) return 0;
      var raw = global.localStorage.getItem(BEST_SCORE_KEY);
      var value = parseInt(raw, 10);
      if (!isFinite(value) || value <= 0) return 0;
      return Math.min(999, value | 0);
    } catch (err) {
      return 0;
    }
  }

  function saveBestScore(value) {
    try {
      if (!global.localStorage) return;
      global.localStorage.setItem(BEST_SCORE_KEY, String(value | 0));
    } catch (err) { /* storage may be unavailable */ }
  }

  function validArtAsset(key) {
    for (var i = 0; i < ART_ASSETS.length; i++) {
      if (ART_ASSETS[i].key === key) return true;
    }
    return false;
  }

  function validLevelBrush(code) {
    var value = Number(code);
    for (var i = 0; i < GBM.Model.LEVEL_BRUSHES.length; i++) {
      if (GBM.Model.LEVEL_BRUSHES[i].code === value) return true;
    }
    return false;
  }

  function saveClock(ts) {
    try {
      var d = new Date(ts);
      var h = d.getHours();
      var m = d.getMinutes();
      return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
    } catch (err) {
      return 'just now';
    }
  }

  // Snapshot every editable part of the project for the browser save and backups.
  function projectData() {
    return {
      format: PROJECT_FORMAT,
      version: PROJECT_VERSION,
      savedAt: Date.now(),
      title: state.title,
      theme: state.theme,
      difficulty: state.difficulty,
      playerSpeed: state.playerSpeed,
      jumpHeight: state.jumpHeight,
      shoot: state.shoot,
      heroTall: state.heroTall,
      bpm: state.bpm,
      steps: state.steps.slice(),
      stepHolds: state.stepHolds.slice(),
      bassNotes: state.bassNotes.slice(),
      bassTriggers: state.bassTriggers.slice(),
      levels: state.levels,
      art: state.art,
      artAsset: state.artAsset,
      levelIndex: state.levelIndex,
      bassSlot: state.bassSlot,
      levelBrush: state.levelBrush,
      elevatorDir: state.elevatorDir,
      elevatorDist: state.elevatorDist,
      brush: state.brush,
      holdBrush: state.holdBrush
    };
  }

  function readProjectSource(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (parsed.format && parsed.format !== PROJECT_FORMAT) return null;
    if (parsed.format !== PROJECT_FORMAT &&
      !parsed.levels && !parsed.art && !parsed.steps && typeof parsed.title !== 'string') return null;
    return parsed;
  }

  function loadStoredProject() {
    try {
      if (!global.localStorage) return null;
      var raw = global.localStorage.getItem(PROJECT_KEY);
      if (!raw) return null;
      var source = readProjectSource(JSON.parse(raw));
      if (!source) return null;
      return { source: source, savedAt: Number(source.savedAt) || 0 };
    } catch (err) {
      return null;
    }
  }

  // Feed a saved snapshot through the shared model so every field is validated
  // and older or partial project files still open with sensible defaults.
  function applyProjectState(source, savedAt) {
    source = source || {};
    var loaded = GBM.Model.makeModel(source);
    state.title = loaded.title;
    state.theme = loaded.themeKey;
    state.difficulty = loaded.difficultyKey;
    state.playerSpeed = loaded.speedKey;
    state.jumpHeight = loaded.jumpHeight;
    state.shoot = loaded.canShoot;
    state.heroTall = loaded.heroTall;
    state.bpm = loaded.bpm;
    state.steps = loaded.steps.slice();
    state.stepHolds = loaded.stepHolds.slice();
    state.bassNotes = loaded.bassNotes.slice();
    state.bassTriggers = loaded.bassTriggers.slice();
    state.levels = loaded.levels;
    state.art = loaded.art;
    recentElevatorPaints = [];

    var levelIndex = Number(source.levelIndex);
    if (!isFinite(levelIndex)) levelIndex = 0;
    state.levelIndex = Math.max(0, Math.min(GBM.Model.LEVEL_COUNT - 1, Math.round(levelIndex)));

    state.elevatorDir = GBM.Model.clampInt(source.elevatorDir, 0, GBM.Model.ELEVATOR_DIRS.length - 1, state.elevatorDir);
    state.elevatorDist = GBM.Model.clampInt(source.elevatorDist, 1, GBM.Model.ELEVATOR_DIST_MAX, state.elevatorDist);

    var bassSlot = Number(source.bassSlot);
    if (!isFinite(bassSlot)) bassSlot = 0;
    state.bassSlot = Math.max(0, Math.min(3, Math.round(bassSlot)));

    if (validArtAsset(source.artAsset)) state.artAsset = source.artAsset;
    if (validLevelBrush(source.levelBrush)) state.levelBrush = Number(source.levelBrush);
    state.brush = GBM.Model.clampInt(source.brush, 0, 15, state.brush);
    state.holdBrush = GBM.Model.clampInt(source.holdBrush, 0, 1, state.holdBrush);

    lastSavedAt = savedAt || 0;
  }

  function syncSaveUi() {
    if (!dom.saveStatus || !dom.saveBadge) return;
    if (saveFailed) {
      dom.saveBadge.textContent = 'Not saved';
      dom.saveBadge.classList.add('warn');
      dom.saveStatus.textContent = 'Saving is unavailable in this browser. Use Download backup to keep your project.';
      dom.saveStatus.classList.add('warn');
      return;
    }
    if (lastSavedAt) {
      var time = saveClock(lastSavedAt);
      dom.saveBadge.textContent = 'Saved ' + time;
      dom.saveBadge.classList.remove('warn');
      dom.saveStatus.textContent = 'Saved in this browser at ' + time + '. Changes auto-save as you edit.';
      dom.saveStatus.classList.remove('warn');
    } else {
      dom.saveBadge.textContent = 'Not saved';
      dom.saveBadge.classList.remove('warn');
      dom.saveStatus.textContent = 'No saved project yet. Make an edit and it will be saved in this browser automatically.';
      dom.saveStatus.classList.remove('warn');
    }
  }

  function saveProjectToStorage(showMessage) {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    try {
      if (!global.localStorage) throw new Error('storage unavailable');
      var data = projectData();
      global.localStorage.setItem(PROJECT_KEY, JSON.stringify(data));
      lastSavedAt = data.savedAt;
      saveFailed = false;
      syncSaveUi();
      if (showMessage) {
        toast('Project saved so far — ' + data.title + '. Kept in this browser.');
      }
      return true;
    } catch (err) {
      saveFailed = true;
      syncSaveUi();
      if (showMessage) toast('Could not save in this browser. Download a backup instead.');
      return false;
    }
  }

  function scheduleProjectSave() {
    if (!autosaveReady) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      saveProjectToStorage(false);
    }, SAVE_DELAY_MS);
  }

  function flushProjectSave() {
    if (!autosaveReady) return;
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    saveProjectToStorage(false);
  }

  function syncEditorUiFromState() {
    if (!dom.titleInput) return;
    dom.titleInput.value = state.title;
    dom.tempoInput.value = String(state.bpm);
    dom.tempoValue.textContent = state.bpm + ' BPM';
    syncThemeButtons();
    syncDifficultyButtons();
    syncSpeedButtons();
    syncJumpButtons();
    syncShootButtons();
    syncHeroSpriteButtons();
    syncLengthButtons();
    syncElevatorButtons();
    renderPalette();
    renderTuneGrid();
    renderBassEditor();
    if (dom.artAsset) dom.artAsset.value = state.artAsset;
    buildArtCells();
    renderArtGrid();
    renderLevelTabs();
    renderLevelPalette();
    refreshModel();
    resetPreview(false);
  }

  function loadProjectFile(event) {
    var input = event.target;
    var file = input && input.files ? input.files[0] : null;
    if (!file) return;
    if (!global.FileReader) {
      toast('Loading project files is not available in this browser.');
      try { input.value = ''; } catch (e) { /* ignore */ }
      return;
    }
    var reader = new global.FileReader();
    reader.onload = function () {
      try {
        var source = readProjectSource(JSON.parse(String(reader.result)));
        if (!source) throw new Error('not a project');
        applyProjectState(source, Date.now());
        syncEditorUiFromState();
        saveProjectToStorage(false);
        toast('Loaded ' + file.name + ' — ' + model.title + '.');
      } catch (err) {
        toast('Could not load that project file. Choose a .json backup saved from GBM-1.');
      }
      try { input.value = ''; } catch (e) { /* ignore */ }
    };
    reader.onerror = function () {
      toast('Could not read that project file.');
      try { input.value = ''; } catch (e) { /* ignore */ }
    };
    reader.readAsText(file);
  }

  // Clear game: wipe every level, graphic and note and restore the starter
  // game. Two taps are required, so an accidental tap can't destroy a project.
  var clearGameArmedAt = 0;
  var clearGameDisarmTimer = null;

  function disarmClearGame() {
    clearGameArmedAt = 0;
    if (clearGameDisarmTimer) {
      clearTimeout(clearGameDisarmTimer);
      clearGameDisarmTimer = null;
    }
    dom.clearGameBtn.classList.remove('armed');
    dom.clearGameBtn.textContent = '✕ Clear game';
  }

  function armClearGame() {
    var now = Date.now();
    if (clearGameArmedAt && now - clearGameArmedAt < 6000) {
      disarmClearGame();
      clearGameProject();
      return;
    }
    disarmClearGame();
    clearGameArmedAt = now;
    clearGameDisarmTimer = setTimeout(disarmClearGame, 6000);
    dom.clearGameBtn.classList.add('armed');
    dom.clearGameBtn.textContent = '✕ Tap again to delete everything';
    toast('Clear game deletes all 17 levels, the graphics and the tune. Tap again to confirm.');
  }

  function clearGameProject() {
    state.title = 'BEAT CATCHER';
    state.theme = 'midnight';
    state.difficulty = 'normal';
    state.playerSpeed = GBM.Model.DEFAULT_SPEED;
    state.jumpHeight = GBM.Model.DEFAULT_JUMP_HEIGHT;
    state.shoot = false;
    state.heroTall = false;
    state.steps = GBM.Model.DEFAULT_TUNE.slice();
    state.stepHolds = GBM.Model.DEFAULT_TUNE_HOLDS.slice();
    state.bpm = 112;
    state.brush = 8;
    state.holdBrush = 0;
    state.bassNotes = GBM.Model.DEFAULT_BASS_NOTES.slice();
    state.bassTriggers = GBM.Model.DEFAULT_BASS_TRIGGERS.slice();
    state.bassSlot = 0;
    state.levels = GBM.Model.defaultLevels();
    state.levelIndex = 0;
    state.levelBrush = 1;
    state.elevatorDir = 0;
    state.elevatorDist = 1;
    recentElevatorPaints = [];
    state.art = GBM.Model.defaultArt();
    state.artAsset = 'hero0';
    syncEditorUiFromState();
    saveProjectToStorage(false);
    toast('Game cleared: the starter levels, graphics and tune are back.');
  }

  function showProjectDownloadFallback(url, filename, text) {
    if (!dom.projectDownloadFallback) return;
    dom.projectDownloadFallback.textContent = '';
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.textContent = 'Download ' + filename + ' again';
    link.className = 'download-link';
    dom.projectDownloadFallback.appendChild(link);

    // On iPhone, the share sheet saves a project backup to Files.
    try {
      if (global.File && global.navigator && global.navigator.share && global.navigator.canShare) {
        var file = new global.File([text], filename, { type: 'application/json' });
        if (global.navigator.canShare({ files: [file] })) {
          var shareBtn = document.createElement('button');
          shareBtn.type = 'button';
          shareBtn.className = 'text-btn';
          shareBtn.textContent = 'Share / save project file';
          shareBtn.addEventListener('click', function () {
            try {
              var shared = global.navigator.share({
                files: [file],
                title: filename,
                text: 'Game Boy Game Maker project backup'
              });
              if (shared && shared.catch) shared.catch(function () { /* user dismissed the share sheet */ });
            } catch (err) {
              toast('Sharing is not available here. Use the download link.');
            }
          });
          dom.projectDownloadFallback.appendChild(shareBtn);
        }
      }
    } catch (err) { /* share is optional */ }
  }

  function downloadProjectFile() {
    var data = projectData();
    var text = JSON.stringify(data, null, 2);
    var filename = (model && model.fileSlug ? model.fileSlug : 'game-boy-game') + '-project.json';
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    if (lastProjectUrl) URL.revokeObjectURL(lastProjectUrl);
    lastProjectUrl = url;
    triggerDownload(url, filename);
    showProjectDownloadFallback(url, filename, text);
    toast('Downloaded ' + filename + '. Use Load project file to bring it back.');
  }

  // The host preview injects a "Made with FreeMilk" badge after the app markup.
  // Remove it from the DOM (and keep it out if it is appended later).
  function removeHostBadge() {
    var badges = document.querySelectorAll('freemilk-badge');
    for (var i = 0; i < badges.length; i++) {
      if (badges[i].parentNode) badges[i].parentNode.removeChild(badges[i]);
    }
  }

  function watchHostBadge() {
    removeHostBadge();
    if (!global.MutationObserver || !document.body) return;
    try {
      var observer = new global.MutationObserver(removeHostBadge);
      observer.observe(document.body, { childList: true });
      global.addEventListener('load', removeHostBadge);
    } catch (err) { /* badge removal is optional */ }
  }

  function init() {
    watchHostBadge();
    if (!GBM || !GBM.Model || !GBM.font || !GBM.CodeBuilder || !GBM.buildRom || !GBM.AudioPreview) {
      fatal('Builder modules did not load. Check the script files and reload.');
      return;
    }

    state = {
      title: 'BEAT CATCHER',
      theme: 'midnight',
      difficulty: 'normal',
      playerSpeed: GBM.Model.DEFAULT_SPEED,
      jumpHeight: GBM.Model.DEFAULT_JUMP_HEIGHT,
      shoot: false,
      heroTall: false,
      steps: GBM.Model.DEFAULT_TUNE.slice(),
      stepHolds: GBM.Model.DEFAULT_TUNE_HOLDS.slice(),
      bpm: 112,
      brush: 8,
      holdBrush: 0,
      bassNotes: GBM.Model.DEFAULT_BASS_NOTES.slice(),
      bassTriggers: GBM.Model.DEFAULT_BASS_TRIGGERS.slice(),
      bassSlot: 0,
      levels: GBM.Model.defaultLevels(),
      levelIndex: 0,
      levelBrush: 1,
      elevatorDir: 0,
      elevatorDist: 1,
      art: GBM.Model.defaultArt(),
      artAsset: 'hero0'
    };

    // Restore the latest saved project from this browser before the UI is built.
    var storedProject = loadStoredProject();
    if (storedProject) applyProjectState(storedProject.source, storedProject.savedAt);

    game = {
      mode: 'title',
      win: false,
      levelIndex: 0,
      heroX: 1,
      heroY: 12,
      startX: 1,
      startY: 12,
      jumpLeft: 0,
      vertDelay: 3,
      moveDelay: 0,
      prevJump: false,
      prevUp: false,
      jumpQueued: false,
      shootQueued: false,
      prevShoot: false,
      facing: 1,
      bullet: null,
      score: 0,
      best: loadBestScore(),
      lives: 3,
      map: null,
      enemies: [],
      animTick: 0,
      animFrame: 0,
      enemyFrame: 0,
      slideDir: 0,
      crumbleTimer: 0,
      overTimer: 0,
      cameraX: 0,
      elevators: [],
      elevTick: 0,
      spikeTick: 0,
      spikeUp: false
    };

    cacheDom();
    setupAudio();
    setupCanvas();
    bindUi();
    setupPageScrollbar();
    buildNotePalette();
    buildTuneGrid();
    buildBassEditor();
    buildArtEditor();

    dom.titleInput.value = state.title;
    dom.tempoInput.value = String(state.bpm);
    dom.tempoValue.textContent = state.bpm + ' BPM';

    syncThemeButtons();
    syncDifficultyButtons();
    syncSpeedButtons();
    syncJumpButtons();
    syncShootButtons();
    syncHeroSpriteButtons();
    syncLengthButtons();
    refreshModel();
    buildLevelEditor();
    syncAudioUi();
    updateOverlay();
    updatePreviewCaption();
    runBuild();

    autosaveReady = true;
    syncSaveUi();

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
    dom.speedControl = $('speedControl');
    dom.jumpControl = $('jumpControl');
    dom.shootControl = $('shootControl');
    dom.heroSpriteControl = $('heroSpriteControl');
    dom.heroSpriteHelp = $('heroSpriteHelp');
    dom.heroSwatch = $('heroSwatch');
    dom.shootHelp = $('shootHelp');
    dom.bBtn = $('bBtn');
    dom.paceHelp = $('paceHelp');
    dom.notePalette = $('notePalette');
    dom.lengthControl = $('lengthControl');
    dom.tuneGrid = $('tuneGrid');
    dom.levelTabs = $('levelTabs');
    dom.levelScroll = $('levelScroll');
    dom.levelCanvas = $('levelCanvas');
    dom.zoomOutBtn = $('zoomOutBtn');
    dom.zoomInBtn = $('zoomInBtn');
    dom.zoomFitBtn = $('zoomFitBtn');
    dom.zoomValue = $('zoomValue');
    dom.panToggleBtn = $('panToggleBtn');
    dom.levelPalette = $('levelPalette');
    dom.levelStatus = $('levelStatus');
    dom.levelBorderBtn = $('levelBorderBtn');
    dom.levelResetBtn = $('levelResetBtn');
    dom.levelClearBtn = $('levelClearBtn');
    dom.elevatorDirControl = $('elevatorDirControl');
    dom.elevatorDistControl = $('elevatorDistControl');
    dom.bassSlots = $('bassSlots');
    dom.bassPalette = $('bassPalette');
    dom.bassGrid = $('bassGrid');
    dom.bassClearBtn = $('bassClearBtn');
    dom.tempoInput = $('tempoInput');
    dom.tempoValue = $('tempoValue');
    dom.tunePlayBtn = $('tunePlayBtn');
    dom.tuneClearBtn = $('tuneClearBtn');
    dom.tuneResetBtn = $('tuneResetBtn');
    dom.artAsset = $('artAsset');
    dom.artGrid = $('artGrid');
    dom.artKindLabel = $('artKindLabel');
    dom.resetArtBtn = $('resetArtBtn');
    dom.artEraseBlocksBtn = $('artEraseBlocksBtn');
    dom.artFillBlocksBtn = $('artFillBlocksBtn');
    dom.previewCanvas = $('previewCanvas');
    dom.canvasOverlay = $('canvasOverlay');
    dom.upBtn = $('upBtn');
    dom.downBtn = $('downBtn');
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
    dom.topSaveBtn = $('topSaveBtn');
    dom.saveBadge = $('saveBadge');
    dom.saveStatus = $('saveStatus');
    dom.saveProjectBtn = $('saveProjectBtn');
    dom.downloadProjectBtn = $('downloadProjectBtn');
    dom.loadProjectFileBtn = $('loadProjectFileBtn');
    dom.projectFileInput = $('projectFileInput');
    dom.projectDownloadFallback = $('projectDownloadFallback');
    dom.clearGameBtn = $('clearGameBtn');
    dom.resetPreviewBtn = $('resetPreviewBtn');
    dom.pageScrollbar = $('pageScrollbar');
    dom.pageScrollUpBtn = $('pageScrollUpBtn');
    dom.pageScrollDownBtn = $('pageScrollDownBtn');
    dom.pageScrollTrack = $('pageScrollTrack');
    dom.pageScrollThumb = $('pageScrollThumb');
  }

  function setupAudio() {
    audio = new GBM.AudioPreview({
      getConfig: function () {
        return {
          steps: state.steps,
          stepHolds: state.stepHolds,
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
      playerSpeed: state.playerSpeed,
      jumpHeight: state.jumpHeight,
      shoot: state.shoot,
      heroTall: state.heroTall,
      steps: state.steps,
      stepHolds: state.stepHolds,
      bpm: state.bpm,
      bassNotes: state.bassNotes,
      bassTriggers: state.bassTriggers,
      levels: state.levels,
      art: state.art
    };
  }

  function refreshModel() {
    model = GBM.Model.makeModel(rawConfig());
    document.body.dataset.theme = model.themeKey;
    dom.romFileName.textContent = model.fileName;
    dom.titleCount.textContent = GBM.font.sanitizeTitle(state.title, TITLE_MAX).length + '/' + TITLE_MAX;
    dom.paceHelp.textContent = 'Player speed ' + model.speed.label + ': one tile every ' + model.moveDelay +
      ' frames. Jump height ' + model.jumpHeight + (model.jumpHeight === 1 ? ' tile' : ' tiles') +
      '. Three hits and the game is over.';
    dom.tempoValue.textContent = state.bpm + ' BPM';
    if (dom.shootHelp) {
      dom.shootHelp.textContent = model.canShoot
        ? 'Shooting is on: B fires a single shot in the direction the player last walked. It crosses the screen, stops at solid blocks, and destroys the enemy it hits — in the preview and in the exported ROM.'
        : 'Shooting is off: A and START jump, and the B / FIRE button does nothing. Turn it on and B fires a single shot in the direction the player last walked — it crosses the screen, stops at solid blocks, and destroys the enemy it hits, in the preview and in the exported ROM.';
    }
    if (dom.heroSpriteHelp) {
      dom.heroSpriteHelp.textContent = model.heroTall
        ? 'Hero sprite 8×16: the taller alternative hero, two tiles high with its feet in the hero\'s tile, its own three walk frames in the art editor (Tall hero frame A, B, C) and its shots still leave along its own row, at hand height. Pick 8×8 for the standard one-tile hero.'
        : 'Hero sprite 8×8: the standard one-tile hero with three walk frames. Pick 8×16 for the taller alternative hero — two tiles high with its feet in the same tile, its own three walk frames, and shots still along its own row.';
    }
    drawHeroSwatch();
    syncShootPad();
    tileCanvasCache = Object.create(null);
    bgDirty = true;
    syncPreviewLevel();
    if (dom.levelCanvas) renderLevelEditor();
    scheduleBuild();
    scheduleProjectSave();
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
        setPlayerSpeed(GBM.Model.DIFFICULTY[key].speed);
      });
    });

    Array.prototype.forEach.call(dom.speedControl.querySelectorAll('[data-speed]'), function (btn) {
      btn.addEventListener('click', function () {
        setPlayerSpeed(btn.dataset.speed);
      });
    });

    Array.prototype.forEach.call(dom.jumpControl.querySelectorAll('[data-jump]'), function (btn) {
      btn.addEventListener('click', function () {
        state.jumpHeight = GBM.Model.clampInt(btn.dataset.jump, GBM.Model.JUMP_MIN, GBM.Model.JUMP_MAX, GBM.Model.DEFAULT_JUMP_HEIGHT);
        syncJumpButtons();
        refreshModel();
      });
    });

    Array.prototype.forEach.call(dom.shootControl.querySelectorAll('[data-shoot]'), function (btn) {
      btn.addEventListener('click', function () {
        state.shoot = Number(btn.dataset.shoot) ? true : false;
        syncShootButtons();
        refreshModel();
        toast(state.shoot
          ? 'Shooting is on. B fires a shot while you play.'
          : 'Shooting is off. A and START jump; B does nothing.');
      });
    });

    Array.prototype.forEach.call(dom.heroSpriteControl.querySelectorAll('[data-hero]'), function (btn) {
      btn.addEventListener('click', function () {
        state.heroTall = btn.dataset.hero === 'tall';
        syncHeroSpriteButtons();
        followHeroSpriteArt();
        refreshModel();
        toast(state.heroTall
          ? 'Tall hero (8×16): two tiles high, its own three walk frames. Its shots still leave along its own row.'
          : 'Standard hero (8×8) selected: one tile high, three walk frames.');
      });
    });

    Array.prototype.forEach.call(dom.lengthControl.querySelectorAll('[data-length]'), function (btn) {
      btn.addEventListener('click', function () {
        state.holdBrush = Number(btn.dataset.length) ? 1 : 0;
        syncLengthButtons();
        scheduleProjectSave();
      });
    });

    Array.prototype.forEach.call(dom.elevatorDirControl.querySelectorAll('[data-elevdir]'), function (btn) {
      btn.addEventListener('click', function () {
        state.elevatorDir = GBM.Model.clampInt(btn.dataset.elevdir, 0, GBM.Model.ELEVATOR_DIRS.length - 1, 0);
        syncElevatorButtons();
        retargetRecentElevators();
        scheduleProjectSave();
      });
    });

    Array.prototype.forEach.call(dom.elevatorDistControl.querySelectorAll('[data-elevdist]'), function (btn) {
      btn.addEventListener('click', function () {
        state.elevatorDist = GBM.Model.clampInt(btn.dataset.elevdist, 1, GBM.Model.ELEVATOR_DIST_MAX, 1);
        syncElevatorButtons();
        retargetRecentElevators();
        scheduleProjectSave();
      });
    });

    dom.tempoInput.addEventListener('input', function () {
      state.bpm = GBM.Model.clampInt(dom.tempoInput.value, 72, 180, 112);
      refreshModel();
    });

    dom.tunePlayBtn.addEventListener('click', function () {
      auditionTune('Playing your 64-step tune');
    });

    dom.topSoundBtn.addEventListener('click', function () {
      auditionTune('Sound test: playing your tune');
    });

    dom.tuneClearBtn.addEventListener('click', function () {
      var zeroSteps = [];
      for (var i = 0; i < GBM.Model.TUNE_STEPS; i++) zeroSteps.push(0);
      state.steps = zeroSteps;
      state.stepHolds = zeroSteps.slice();
      renderTuneGrid();
      refreshModel();
      toast('Tune cleared. Paint notes to build a new loop.');
    });

    dom.tuneResetBtn.addEventListener('click', function () {
      state.steps = GBM.Model.DEFAULT_TUNE.slice();
      state.stepHolds = GBM.Model.DEFAULT_TUNE_HOLDS.slice();
      renderTuneGrid();
      refreshModel();
      toast('Tune reset to the default hook.');
    });

    dom.bassClearBtn.addEventListener('click', function () {
      var zeroTriggers = [];
      for (var i = 0; i < GBM.Model.TUNE_STEPS; i++) zeroTriggers.push(0);
      state.bassTriggers = zeroTriggers;
      renderBassGrid();
      refreshModel();
      toast('Bass triggers cleared. Switch steps back on to bring the bass in.');
    });

    dom.levelBorderBtn.addEventListener('click', function () {
      var level = state.levels[state.levelIndex];
      var lastX = GBM.Model.LEVEL_WIDTH - 1;
      var lastY = GBM.Model.LEVEL_HEIGHT - 1;
      for (var y = 0; y <= lastY; y++) {
        for (var x = 0; x <= lastX; x++) {
          if (x === 0 || y === 0 || x === lastX || y === lastY) level[y][x] = 1;
        }
      }
      renderLevelEditor();
      refreshModel();
      toast('Solid wall border drawn around level ' + (state.levelIndex + 1) + '.');
    });

    dom.levelResetBtn.addEventListener('click', function () {
      var defaults = GBM.Model.defaultLevels();
      state.levels[state.levelIndex] = defaults[state.levelIndex];
      renderLevelEditor();
      refreshModel();
      toast('Level ' + (state.levelIndex + 1) + ' reset to its default map.');
    });

    dom.levelClearBtn.addEventListener('click', function () {
      var level = state.levels[state.levelIndex];
      for (var y = 0; y < GBM.Model.LEVEL_HEIGHT; y++) {
        for (var x = 0; x < GBM.Model.LEVEL_WIDTH; x++) level[y][x] = 0;
      }
      renderLevelEditor();
      refreshModel();
      toast('Level cleared. Paint a Start and an Exit to finish it.');
    });

    dom.resetArtBtn.addEventListener('click', function () {
      state.art = GBM.Model.defaultArt();
      renderArtGrid();
      refreshModel();
      toast('Graphics reset to their defaults.');
    });

    dom.artEraseBlocksBtn.addEventListener('click', function () {
      fillSelectedArt(0, ' erased.');
    });

    dom.artFillBlocksBtn.addEventListener('click', function () {
      fillSelectedArt(1, ' filled with the primary ink. Tap pixels to carve details.');
    });

    dom.exportBtn.addEventListener('click', exportRom);
    dom.topExportBtn.addEventListener('click', exportRom);
    dom.copyNotesBtn.addEventListener('click', copyTestNotes);

    dom.topSaveBtn.addEventListener('click', function () {
      saveProjectToStorage(true);
    });
    dom.saveProjectBtn.addEventListener('click', function () {
      saveProjectToStorage(true);
    });
    dom.downloadProjectBtn.addEventListener('click', downloadProjectFile);
    dom.loadProjectFileBtn.addEventListener('click', function () {
      if (dom.projectFileInput) dom.projectFileInput.click();
    });
    dom.projectFileInput.addEventListener('change', loadProjectFile);
    dom.clearGameBtn.addEventListener('click', armClearGame);
    dom.resetPreviewBtn.addEventListener('click', function () {
      resetPreview(true);
    });
    global.addEventListener('pagehide', flushProjectSave);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) flushProjectSave();
    });

    dom.zoomOutBtn.addEventListener('click', function () {
      setLevelZoom(levelZoomIndex - 1);
    });
    dom.zoomInBtn.addEventListener('click', function () {
      setLevelZoom(levelZoomIndex + 1);
    });
    dom.zoomFitBtn.addEventListener('click', function () {
      setLevelZoom(0);
    });
    dom.panToggleBtn.addEventListener('click', function () {
      setLevelPanMode(!levelPanMode);
    });
    global.addEventListener('resize', handleLevelResize);
    global.addEventListener('orientationchange', function () {
      setTimeout(handleLevelResize, 120);
    });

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
        toast('Preview sound off. Note blips and music are muted.');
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

    setupGameControls();
    setupInputProtection();

    dom.startBtn.addEventListener('click', function () {
      if (game.mode !== 'playing') startGame();
    });

    dom.previewCanvas.addEventListener('click', function () {
      if (game.mode !== 'playing') startGame();
    });

    global.addEventListener('keydown', onKeyDown);
    global.addEventListener('keyup', onKeyUp);
    global.addEventListener('blur', resetInput);
    global.addEventListener('pagehide', resetInput);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) resetInput();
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

  function syncSpeedButtons() {
    Array.prototype.forEach.call(dom.speedControl.querySelectorAll('[data-speed]'), function (btn) {
      var active = btn.dataset.speed === state.playerSpeed;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function syncJumpButtons() {
    Array.prototype.forEach.call(dom.jumpControl.querySelectorAll('[data-jump]'), function (btn) {
      var active = Number(btn.dataset.jump) === state.jumpHeight;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function syncShootButtons() {
    if (!dom.shootControl) return;
    Array.prototype.forEach.call(dom.shootControl.querySelectorAll('[data-shoot]'), function (btn) {
      var active = (Number(btn.dataset.shoot) ? true : false) === !!state.shoot;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function syncHeroSpriteButtons() {
    if (!dom.heroSpriteControl) return;
    Array.prototype.forEach.call(dom.heroSpriteControl.querySelectorAll('[data-hero]'), function (btn) {
      var active = (btn.dataset.hero === 'tall') === !!state.heroTall;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  // If the art editor is on a hero frame, follow the sprite switch to the
  // same frame of the hero that was picked, so the tall frames appear at once.
  function followHeroSpriteArt() {
    var frames = state.heroTall
      ? ['heroTall0', 'heroTall1', 'heroTall2']
      : ['hero0', 'hero1', 'hero2'];
    var others = state.heroTall
      ? ['hero0', 'hero1', 'hero2']
      : ['heroTall0', 'heroTall1', 'heroTall2'];
    var index = others.indexOf(state.artAsset);
    if (index < 0 || !dom.artAsset) return;
    dom.artAsset.value = frames[index];
    dom.artAsset.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // A live swatch of the selected hero sprite, drawn in the panel: the
  // preview only shows the hero once a game starts, so the switch would
  // otherwise look like it did nothing while the title screen is up.
  function drawHeroSwatch() {
    if (!dom.heroSwatch || !model) return;
    var ctx = dom.heroSwatch.getContext('2d');
    ctx.fillStyle = '#12160f';
    ctx.fillRect(0, 0, 16, 32);
    var grid = model.art.hero0;
    if (model.heroTall) {
      grid = model.art[TALL_HERO_FRAMES[0]] || grid;
    }
    if (!grid) return;
    var shades = model.theme.spriteShades;
    var rows = grid.length;
    var cols = grid[0] ? grid[0].length : 8;
    var top = 32 - rows; // feet on the bottom edge, like the playfield
    var left = Math.round((16 - cols) / 2);
    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        var value = grid[y][x] | 0;
        if (!value) continue;
        ctx.fillStyle = shades[value] || shades[3];
        ctx.fillRect(left + x, top + y, 1, 1);
      }
    }
  }

  // The B / FIRE button stays on the pad, dimmed while shooting is off.
  function syncShootPad() {
    if (!dom.bBtn) return;
    var on = !!(model && model.canShoot);
    dom.bBtn.classList.toggle('off', !on);
  }

  function syncLengthButtons() {
    Array.prototype.forEach.call(dom.lengthControl.querySelectorAll('[data-length]'), function (btn) {
      var active = (Number(btn.dataset.length) ? 1 : 0) === (state.holdBrush ? 1 : 0);
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function syncElevatorButtons() {
    if (dom.elevatorDirControl) {
      Array.prototype.forEach.call(dom.elevatorDirControl.querySelectorAll('[data-elevdir]'), function (btn) {
        var active = Number(btn.dataset.elevdir) === state.elevatorDir;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
    if (dom.elevatorDistControl) {
      Array.prototype.forEach.call(dom.elevatorDistControl.querySelectorAll('[data-elevdist]'), function (btn) {
        var active = Number(btn.dataset.elevdist) === state.elevatorDist;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
  }

  // Changing Direction or Distance also updates the elevator tiles painted in
  // the last stroke, so a maker who paints an elevator and then sets Up and
  // 7 tiles sees it travel 7 tiles straight away. Elevators painted in an
  // earlier stroke keep their own settings.
  function retargetRecentElevators() {
    if (!recentElevatorPaints.length) return;
    var code = GBM.Model.elevatorCode(state.elevatorDir, state.elevatorDist);
    var changed = false;
    for (var i = 0; i < recentElevatorPaints.length; i++) {
      var spot = recentElevatorPaints[i];
      var level = state.levels[spot.level];
      if (!level || !level[spot.y]) continue;
      var current = level[spot.y][spot.x] | 0;
      if (!GBM.Model.isElevatorCode(current) || current === code) continue;
      level[spot.y][spot.x] = code;
      changed = true;
    }
    if (changed) refreshModel();
  }

  function setPlayerSpeed(key) {
    if (!GBM.Model.SPEEDS[key]) return;
    state.playerSpeed = key;
    // Keep the pace preset in step with the chosen speed.
    if (key === 'slow') state.difficulty = 'chill';
    else if (key === 'normal') state.difficulty = 'normal';
    else state.difficulty = 'rush';
    syncSpeedButtons();
    syncDifficultyButtons();
    refreshModel();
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
      scheduleProjectSave();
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
    for (var i = 0; i < GBM.Model.TUNE_STEPS; i++) {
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
    var note = state.brush | 0;
    state.steps[index] = note;
    state.stepHolds[index] = note === 0 ? 0 : (state.holdBrush ? 1 : 0);
    renderTuneGrid();
    refreshModel();
  }

  function renderTuneGrid() {
    stepButtons.forEach(function (btn, i) {
      var note = state.steps[i] | 0;
      var held = note !== 0 && state.stepHolds[i] ? 1 : 0;
      btn.dataset.note = String(note);
      btn.dataset.hold = String(held);
      var name = note === 0 ? '—' : GBM.Model.NOTE_NAMES[note];
      btn.textContent = held ? name + '~' : name;
      var label = note === 0 ? 'rest' : GBM.Model.NOTE_NAMES[note] + (held ? ', held' : ', pluck');
      btn.setAttribute('aria-label', 'Step ' + (i + 1) + ': ' + label);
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
    for (var s = 0; s < GBM.Model.TUNE_STEPS; s++) {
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
      scheduleProjectSave();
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

  function getBgTileCanvas(tileIndex) {
    var key = 'bg:' + tileIndex;
    if (tileCanvasCache[key]) return tileCanvasCache[key];
    var canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 8;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    var base = GBM.Model.LEVEL_TILE_BASE;
    var data = model.worldTiles;
    var offset = (tileIndex - base) * 16;
    if (tileIndex >= GBM.Model.BG_TILE_BASE) {
      data = model.bgTiles;
      offset = (tileIndex - GBM.Model.BG_TILE_BASE) * 16;
    }
    if (data && offset >= 0 && offset + 16 <= data.length) {
      var shades = model.theme.bgShades;
      for (var y = 0; y < 8; y++) {
        var lo = data[offset + y * 2];
        var hi = data[offset + y * 2 + 1];
        for (var x = 0; x < 8; x++) {
          var bit = 1 << (7 - x);
          var value = (lo & bit ? 1 : 0) | (hi & bit ? 2 : 0);
          if (value > 0) {
            ctx.fillStyle = shades[value] || shades[3];
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
    }
    tileCanvasCache[key] = canvas;
    return canvas;
  }

  function levelZoom() {
    return LEVEL_ZOOMS[levelZoomIndex] || 1;
  }

  function levelFitWidth() {
    var wrap = dom.levelScroll && dom.levelScroll.parentElement ? dom.levelScroll.parentElement : null;
    if (!wrap) return 300;
    var cs = global.getComputedStyle ? global.getComputedStyle(wrap) : null;
    var padL = cs ? (parseFloat(cs.paddingLeft) || 0) : 0;
    var padR = cs ? (parseFloat(cs.paddingRight) || 0) : 0;
    var width = wrap.clientWidth - padL - padR;
    return Math.max(160, Math.round(width));
  }

  function applyLevelZoomSize() {
    if (!dom.levelScroll || !dom.levelCanvas) return;
    var fitW = levelFitWidth();
    var canvasW = dom.levelCanvas.width || 640;
    var canvasH = dom.levelCanvas.height || 224;
    var fitH = Math.round(fitW * canvasH / canvasW);
    var zoom = levelZoom();
    var zoomed = levelZoomIndex > 0;
    if (!zoomed) levelPanMode = false;
    dom.levelScroll.style.height = fitH + 'px';
    dom.levelCanvas.style.width = Math.round(fitW * zoom) + 'px';
    dom.levelCanvas.style.height = Math.round(fitH * zoom) + 'px';
    dom.zoomValue.textContent = Math.round(zoom * 100) + '%';
    dom.zoomOutBtn.disabled = levelZoomIndex <= 0;
    dom.zoomInBtn.disabled = levelZoomIndex >= LEVEL_ZOOMS.length - 1;
    dom.panToggleBtn.disabled = !zoomed;
    dom.panToggleBtn.classList.toggle('active', levelPanMode);
    dom.panToggleBtn.setAttribute('aria-pressed', levelPanMode ? 'true' : 'false');
    dom.levelCanvas.classList.toggle('panning', levelPanMode);
  }

  function setLevelZoom(index) {
    var next = Math.max(0, Math.min(LEVEL_ZOOMS.length - 1, index));
    if (next === levelZoomIndex) return;
    var scroller = dom.levelScroll;
    var relX = 0.5;
    var relY = 0.5;
    if (scroller && scroller.scrollWidth > 0 && scroller.scrollHeight > 0) {
      relX = (scroller.scrollLeft + scroller.clientWidth / 2) / scroller.scrollWidth;
      relY = (scroller.scrollTop + scroller.clientHeight / 2) / scroller.scrollHeight;
    }
    levelZoomIndex = next;
    applyLevelZoomSize();
    if (!scroller) return;
    if (next === 0) {
      scroller.scrollLeft = 0;
      scroller.scrollTop = 0;
    } else {
      scroller.scrollLeft = Math.max(0, Math.round(relX * scroller.scrollWidth - scroller.clientWidth / 2));
      scroller.scrollTop = Math.max(0, Math.round(relY * scroller.scrollHeight - scroller.clientHeight / 2));
    }
  }

  function setLevelPanMode(on) {
    levelPanMode = !!on && levelZoomIndex > 0;
    applyLevelZoomSize();
  }

  function handleLevelResize() {
    if (!dom.levelScroll) return;
    var scroller = dom.levelScroll;
    var relX = 0.5;
    var relY = 0.5;
    if (scroller.scrollWidth > 0 && scroller.scrollHeight > 0) {
      relX = (scroller.scrollLeft + scroller.clientWidth / 2) / scroller.scrollWidth;
      relY = (scroller.scrollTop + scroller.clientHeight / 2) / scroller.scrollHeight;
    }
    applyLevelZoomSize();
    if (levelZoomIndex > 0) {
      scroller.scrollLeft = Math.max(0, Math.round(relX * scroller.scrollWidth - scroller.clientWidth / 2));
      scroller.scrollTop = Math.max(0, Math.round(relY * scroller.scrollHeight - scroller.clientHeight / 2));
    }
  }

  function buildLevelEditor() {
    dom.levelTabs.textContent = '';
    levelTabButtons = [];
    for (var i = 0; i < GBM.Model.LEVEL_COUNT; i++) {
      var tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'level-tab';
      tab.setAttribute('role', 'tab');
      tab.textContent = 'L' + (i + 1);
      tab.setAttribute('aria-label', 'Level ' + (i + 1));
      bindLevelTab(tab, i);
      dom.levelTabs.appendChild(tab);
      levelTabButtons.push(tab);
    }

    dom.levelPalette.textContent = '';
    levelBrushButtons = [];
    var brushes = GBM.Model.LEVEL_BRUSHES;
    var chips = ['·', '■', '▬', '▲', '★', '!', '→', 'P', 'W', 'F', 'C', '◇', '✕', '»', '«', '✓', 'B', 'S', 'H'];
    chips[GBM.Model.ELEVATOR_CODE_BASE] = '⇅';
    chips[GBM.Model.SPIKE_CODE] = 'X';
    chips[GBM.Model.BG_BLOCK_CODE_BASE] = 'H';
    chips[GBM.Model.BG_BLOCK_CODE_BASE + 4] = 'T';
    chips[GBM.Model.BG_BLOCK_CODE_BASE + 8] = 'R';
    chips[GBM.Model.BG_BLOCK_CODE_BASE + 12] = '♜';
    chips[GBM.Model.BG_BLOCK_CODE_BASE + 16] = '△';
    chips[GBM.Model.BG_BLOCK_CODE_BASE + 20] = '♣';
    chips[GBM.Model.BG_BLOCK_CODE_BASE + 24] = '╫';
    chips[GBM.Model.BG_BLOCK_CODE_BASE + 28] = '☁';
    for (var b = 0; b < brushes.length; b++) {
      var brush = brushes[b];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'level-brush-btn';
      var chip = document.createElement('span');
      chip.className = 'chip';
      chip.setAttribute('aria-hidden', 'true');
      chip.textContent = chips[brush.code] || '·';
      var label = document.createElement('span');
      label.textContent = brush.label;
      btn.appendChild(chip);
      btn.appendChild(label);
      bindLevelBrush(btn, brush.code);
      dom.levelPalette.appendChild(btn);
      levelBrushButtons.push(btn);
    }

    var canvas = dom.levelCanvas;
    var scroller = dom.levelScroll;
    var painting = false;
    var pan = null;
    canvas.addEventListener('pointerdown', function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      if (levelPanMode && scroller) {
        pan = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          left: scroller.scrollLeft,
          top: scroller.scrollTop
        };
        try { canvas.setPointerCapture(event.pointerId); } catch (err) { /* optional */ }
        return;
      }
      painting = true;
      recentElevatorPaints = []; // a new stroke starts a new set of painted elevators
      try { canvas.setPointerCapture(event.pointerId); } catch (err) { /* optional */ }
      paintLevelFromEvent(event);
    });
    canvas.addEventListener('pointermove', function (event) {
      if (pan && event.pointerId === pan.id) {
        event.preventDefault();
        scroller.scrollLeft = pan.left - (event.clientX - pan.x);
        scroller.scrollTop = pan.top - (event.clientY - pan.y);
        return;
      }
      if (!painting || levelPanMode) return;
      event.preventDefault();
      paintLevelFromEvent(event);
    });
    function stopPainting(event) {
      if (pan && (!event || event.pointerId === pan.id)) pan = null;
      painting = false;
    }
    canvas.addEventListener('pointerup', stopPainting);
    canvas.addEventListener('pointercancel', stopPainting);
    canvas.addEventListener('lostpointercapture', stopPainting);
    canvas.addEventListener('contextmenu', function (event) { event.preventDefault(); });

    renderLevelTabs();
    renderLevelPalette();
    renderLevelEditor();
    applyLevelZoomSize();
  }

  function bindLevelTab(btn, index) {
    btn.addEventListener('click', function () {
      state.levelIndex = index;
      recentElevatorPaints = [];
      renderLevelTabs();
      renderLevelPalette();
      renderLevelEditor();
      scheduleProjectSave();
    });
  }

  function bindLevelBrush(btn, code) {
    btn.addEventListener('click', function () {
      state.levelBrush = code;
      renderLevelPalette();
      scheduleProjectSave();
    });
  }

  function renderLevelTabs() {
    levelTabButtons.forEach(function (btn, i) {
      var active = i === state.levelIndex;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function renderLevelPalette() {
    var brushes = GBM.Model.LEVEL_BRUSHES;
    levelBrushButtons.forEach(function (btn, i) {
      var active = brushes[i].code === state.levelBrush;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function paintLevelFromEvent(event) {
    if (!dom.levelCanvas) return;
    var canvas = dom.levelCanvas;
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var x = (event.clientX - rect.left) * ((canvas.width || 640) / rect.width);
    var y = (event.clientY - rect.top) * ((canvas.height || 224) / rect.height);
    var col = Math.floor(x / 16);
    var row = Math.floor(y / 16);
    if (col < 0 || col >= GBM.Model.LEVEL_WIDTH || row < 0 || row >= GBM.Model.LEVEL_HEIGHT) return;
    var level = state.levels[state.levelIndex];
    if (!level) return;
    var bgBlock = GBM.Model.bgBlockIndexForBrush(state.levelBrush);
    if (bgBlock >= 0) {
      var baseCol = Math.min(col, GBM.Model.LEVEL_WIDTH - 2);
      var baseRow = Math.min(row, GBM.Model.LEVEL_HEIGHT - 2);
      var bgCode = GBM.Model.bgBlockCode(bgBlock, 0);
      var changed = false;
      for (var by = 0; by < 2; by++) {
        for (var bx = 0; bx < 2; bx++) {
          if (level[baseRow + by][baseCol + bx] !== bgCode + by * 2 + bx) changed = true;
        }
      }
      if (!changed) return;
      for (var py = 0; py < 2; py++) {
        for (var px = 0; px < 2; px++) {
          level[baseRow + py][baseCol + px] = bgCode + py * 2 + px;
        }
      }
      refreshModel();
      return;
    }
    var code = state.levelBrush;
    var placingElevator = GBM.Model.isElevatorCode(code);
    if (placingElevator) {
      code = GBM.Model.elevatorCode(state.elevatorDir, state.elevatorDist);
    }
    if (level[row][col] === code) {
      if (placingElevator) recentElevatorPaints.push({ level: state.levelIndex, x: col, y: row });
      return;
    }
    if (code === 7) {
      for (var yy = 0; yy < GBM.Model.LEVEL_HEIGHT; yy++) {
        for (var xx = 0; xx < GBM.Model.LEVEL_WIDTH; xx++) {
          if (level[yy][xx] === 7) level[yy][xx] = 0;
        }
      }
    }
    level[row][col] = code;
    if (placingElevator) recentElevatorPaints.push({ level: state.levelIndex, x: col, y: row });
    refreshModel();
  }

  // The Start cell shows the hero sprite that is picked: the 8x8 hero fills the
  // tile cell, while the 8x16 tall hero keeps its feet in the same cell and
  // stands one tile higher, exactly as it does in the preview and the ROM.
  function drawStartCell(ctx, x, y) {
    var grid = model.heroTall ? (model.art[TALL_HERO_FRAMES[0]] || model.art.hero0) : model.art.hero0;
    if (!grid) return;
    var rows = grid.length || 8;
    var cols = grid[0] ? grid[0].length : 8;
    var height = rows * 2;
    var top = y + 16 - height; // feet on the bottom of the start tile cell
    ctx.fillStyle = 'rgba(126, 214, 209, 0.14)';
    ctx.fillRect(x, top, cols * 2, height);
    var shades = model.theme.spriteShades;
    for (var py = 0; py < rows; py++) {
      for (var px = 0; px < cols; px++) {
        var value = grid[py][px] | 0;
        if (!value) continue;
        ctx.fillStyle = shades[value] || shades[3];
        ctx.fillRect(x + px * 2, top + py * 2, 2, 2);
      }
    }
    ctx.strokeStyle = 'rgba(126, 214, 209, 0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, top + 0.5, cols * 2 - 1, height - 1);
  }

  function renderLevelEditor() {
    if (!dom.levelCanvas || !dom.levelStatus || !model) return;
    var canvas = dom.levelCanvas;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    var theme = model.theme;
    var canvasW = canvas.width || 640;
    var canvasH = canvas.height || 224;
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, canvasW, canvasH);

    var level = state.levels[state.levelIndex];
    if (!level) return;
    var notes = 0;
    var hazards = 0;
    var starts = 0;
    var exits = 0;
    var enemies = 0;
    for (var y = 0; y < GBM.Model.LEVEL_HEIGHT; y++) {
      for (var x = 0; x < GBM.Model.LEVEL_WIDTH; x++) {
        var code = level[y][x] | 0;
        var enemyBrush = GBM.Model.enemyBrushForCode(code);
        if (code === 4) notes++;
        else if (code === 5) hazards++;
        else if (code === 6) exits++;
        else if (code === 7) starts++;
        else if (enemyBrush) enemies++;

        if (code === 1) drawLevelTile(ctx, 60, x, y);
        else if (code === 2) drawLevelTile(ctx, 61, x, y);
        else if (code === 3) drawLevelTile(ctx, 62, x, y);
        else if (code === 4) drawLevelTile(ctx, 63, x, y);
        else if (code === 5) drawLevelTile(ctx, 64, x, y);
        else if (code === 6) drawLevelTile(ctx, 65, x, y);
        else if (code >= 11 && code <= 15) drawLevelTile(ctx, code + 55, x, y);
        else if (GBM.Model.isElevatorCode(code)) {
          drawLevelTile(ctx, GBM.Model.ELEVATOR_TILE, x, y);
          // Badge each painted elevator with its direction and travel
          // distance, so tiles painted with different settings are distinct.
          var liftInfo = GBM.Model.decodeElevator(code);
          var liftDir = GBM.Model.ELEVATOR_DIRS[liftInfo.dir] || GBM.Model.ELEVATOR_DIRS[0];
          ctx.fillStyle = 'rgba(10, 13, 8, 0.82)';
          ctx.fillRect(x * 16 + 1, y * 16 + 1, 14, 9);
          ctx.fillStyle = '#e6e2cc';
          ctx.font = 'bold 8px monospace';
          ctx.textBaseline = 'top';
          ctx.fillText(ELEVATOR_ARROW_CHARS[liftDir.key] + String(liftInfo.dist), x * 16 + 2, y * 16 + 1);
        }
        else if (code === GBM.Model.SPIKE_CODE) drawLevelTile(ctx, GBM.Model.SPIKE_TILE, x, y);
        else if (GBM.Model.isBgBlockCode(code)) drawLevelTile(ctx, GBM.Model.LEVEL_BG_TILES[code], x, y);
        else if (code === 7) drawStartCell(ctx, x * 16, y * 16);
        else if (enemyBrush) {
          drawEnemyCell(ctx, x * 16, y * 16, enemyBrush.letter, model.art[enemyBrush.frames[0]]);
        }
      }
    }

    ctx.strokeStyle = 'rgba(126, 214, 209, 0.16)';
    ctx.lineWidth = 1;
    for (var gx = 1; gx < GBM.Model.LEVEL_WIDTH; gx++) {
      ctx.beginPath();
      ctx.moveTo(gx * 16 + 0.5, 0);
      ctx.lineTo(gx * 16 + 0.5, canvasH);
      ctx.stroke();
    }
    for (var gy = 1; gy < GBM.Model.LEVEL_HEIGHT; gy++) {
      ctx.beginPath();
      ctx.moveTo(0, gy * 16 + 0.5);
      ctx.lineTo(canvasW, gy * 16 + 0.5);
      ctx.stroke();
    }

    var missingStart = starts === 0;
    var missingExit = exits === 0;
    var status;
    if (missingStart && missingExit) {
      status = 'Level ' + (state.levelIndex + 1) + ': no Start or Exit yet. Notes: ' + notes + ' · Hazards: ' + hazards + '.';
    } else if (missingStart) {
      status = 'Level ' + (state.levelIndex + 1) + ': no Start tile — the fallback start at the bottom-left will be used.';
    } else if (missingExit) {
      status = 'Level ' + (state.levelIndex + 1) + ': no Exit tile — paint one so the level can be finished.';
    } else {
      status = 'Level ' + (state.levelIndex + 1) + ': ' + notes + ' notes · ' + hazards + ' hazards · ' + enemies + ' enemies. Start and Exit ready.';
    }
    dom.levelStatus.textContent = status;
    dom.levelStatus.classList.toggle('warn', missingStart || missingExit);
  }

  function drawLevelTile(ctx, tileIndex, col, row) {
    var tile = getBgTileCanvas(tileIndex);
    ctx.drawImage(tile, 0, 0, 8, 8, col * 16, row * 16, 16, 16);
  }

  function drawEnemyCell(ctx, x, y, letter, artGrid) {
    var grid = artGrid || model.art.enemy0;
    var shades = model.theme.spriteShades;
    ctx.fillStyle = 'rgba(255, 184, 77, 0.1)';
    ctx.fillRect(x, y, 16, 16);
    for (var py = 0; py < 8; py++) {
      for (var px = 0; px < 8; px++) {
        var value = grid[py][px] | 0;
        if (!value) continue;
        ctx.fillStyle = shades[value] || shades[3];
        ctx.fillRect(x + px * 2, y + py * 2, 2, 2);
      }
    }
    ctx.fillStyle = 'rgba(12, 16, 10, 0.86)';
    ctx.fillRect(x + 9, y + 8, 7, 8);
    ctx.fillStyle = model.theme.fg;
    ctx.font = 'bold 8px ui-monospace, monospace';
    ctx.textBaseline = 'top';
    ctx.fillText(letter, x + 10, y + 8);
  }

  function buildArtEditor() {
    dom.artAsset.textContent = '';
    for (var i = 0; i < ART_ASSETS.length; i++) {
      var option = document.createElement('option');
      option.value = ART_ASSETS[i].key;
      option.textContent = ART_ASSETS[i].label;
      dom.artAsset.appendChild(option);
    }
    dom.artAsset.value = state.artAsset;

    buildArtCells();

    dom.artAsset.addEventListener('change', function () {
      state.artAsset = dom.artAsset.value;
      if (!currentArtGrid()) state.artAsset = 'hero0';
      buildArtCells();
      renderArtGrid();
      scheduleProjectSave();
    });

    dom.artGrid.addEventListener('click', function (event) {
      if (!event.target || !event.target.closest) return;
      var cell = event.target.closest('.pixel-cell');
      if (!cell) return;
      var index = Number(cell.dataset.index);
      var grid = currentArtGrid();
      if (!grid) return;
      var cols = grid[0] ? grid[0].length : grid.length;
      var row = Math.floor(index / cols);
      var col = index % cols;
      if (!grid[row]) return;
      grid[row][col] = (grid[row][col] + 1) & 3;
      updateArtCell(cell, grid[row][col], index, cols);
      refreshModel();
    });

    renderArtGrid();
  }

  function buildArtCells() {
    var dims = currentArtDims();
    dom.artGrid.textContent = '';
    artCells = [];
    dom.artGrid.classList.toggle('grid-16', dims.cols === 16);
    dom.artGrid.setAttribute('aria-label', dims.cols + ' by ' + dims.rows + ' tile graphics editor');
    for (var p = 0; p < dims.rows * dims.cols; p++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pixel-cell';
      btn.dataset.index = String(p);
      dom.artGrid.appendChild(btn);
      artCells.push(btn);
    }
  }

  // Art is 8x8 by default, 16x16 for background blocks and 8 wide by 16 high
  // for the tall hero frames, so read both dimensions from the grid itself.
  function currentArtDims() {
    var grid = currentArtGrid();
    if (!grid) return { rows: 8, cols: 8 };
    return {
      rows: grid.length,
      cols: grid[0] && grid[0].length ? grid[0].length : grid.length
    };
  }

  function currentArtGrid() {
    return state.art && state.art[state.artAsset] ? state.art[state.artAsset] : null;
  }

  function artAssetLabel(key) {
    for (var i = 0; i < ART_ASSETS.length; i++) {
      if (ART_ASSETS[i].key === key) return ART_ASSETS[i].label;
    }
    return 'Tile';
  }

  function updateArtCell(cell, value, index, size) {
    var dim = size || 8;
    var row = Math.floor(index / dim) + 1;
    var col = index % dim + 1;
    var names = ['transparent', 'primary ink', 'mid ink', 'detail ink'];
    cell.dataset.ink = String(value);
    cell.setAttribute('aria-label', 'Pixel row ' + row + ', column ' + col + ': ' + names[value]);
  }

  function renderArtGrid() {
    var grid = currentArtGrid();
    if (!grid) return;
    dom.artKindLabel.textContent = artAssetLabel(state.artAsset);
    var dims = currentArtDims();
    for (var row = 0; row < dims.rows; row++) {
      for (var col = 0; col < dims.cols; col++) {
        var index = row * dims.cols + col;
        if (!artCells[index]) continue;
        updateArtCell(artCells[index], grid[row] ? grid[row][col] : 0, index, dims.cols);
      }
    }
  }

  // Set every pixel of the selected art tile (hero frame, enemy frame or block) to one ink.
  function fillSelectedArt(ink, message) {
    var grid = currentArtGrid();
    if (!grid) return;
    for (var y = 0; y < grid.length; y++) {
      for (var x = 0; x < grid[y].length; x++) grid[y][x] = ink;
    }
    renderArtGrid();
    refreshModel();
    toast(artAssetLabel(state.artAsset) + message);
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
    lines.push('Player: speed ' + model.speed.label + ' (' + model.moveDelay + ' frames a step) · jump height ' + model.jumpHeight + (model.jumpHeight === 1 ? ' tile' : ' tiles'));
    lines.push('Shooting: ' + (model.canShoot ? 'on — B fires one shot at a time in the direction the hero last walked' : 'off — A and START jump only'));
    lines.push('Hero sprite: ' + (model.heroTall ? 'tall 8x16 (two stacked sprites, three frames, shots leave the hero row)' : 'standard 8x8 (three frames)'));
    lines.push('Tune: ' + GBM.Model.TUNE_STEPS + ' steps at ' + state.bpm + ' BPM');
    lines.push('Bass: ' + model.bassNotes.map(function (index) {
      return GBM.Model.BASS_NOTE_NAMES[index] || '?';
    }).join(' > ') + ' | ' + state.bassTriggers.filter(function (v) { return v; }).length + ' trigger steps');
    lines.push('Sound: pulse 1 melody, pulse 2 bass, noise channel 4 SFX');
    lines.push('Levels: ' + state.levels.map(function (level, index) {
      var notes = 0;
      var hazards = 0;
      var exits = 0;
      var starts = 0;
      for (var y = 0; y < GBM.Model.LEVEL_HEIGHT; y++) {
        for (var x = 0; x < GBM.Model.LEVEL_WIDTH; x++) {
          var code = level[y][x];
          if (code === 4) notes++;
          else if (code === 5) hazards++;
          else if (code === 6) exits++;
          else if (code === 7) starts++;
        }
      }
      return 'L' + (index + 1) + ' (' + notes + ' notes, ' + hazards + ' hazards, ' + starts + ' start, ' + exits + ' exit)';
    }).join(' · ') + '');
    lines.push('');
    lines.push('BROWSER CHECK');
    lines.push('1. In the live preview, press START / A. Sound unlocks on that tap.');
    lines.push('2. The ' + GBM.Model.TUNE_STEPS + '-step tune loops, with the bass line on your lit trigger steps.');
    lines.push('3. Move with left/right; press A or START to jump. Collect notes for score and a bright noise blip.');
    if (model.canShoot) {
      lines.push('   B / FIRE shoots: one shot at a time, in the direction the player last walked. It stops at walls and destroys the enemy it hits.');
    }
    lines.push('4. Avoid hazards and enemies: each hit costs one of 3 lives and returns you to Start with a lower blip.');
    lines.push('5. Reach the Exit to load the next level, or touch a Game complete block to end the game with GAME COMPLETE. Clear all ' + GBM.Model.LEVEL_COUNT + ' levels to win; press A or START to replay.');
    lines.push('6. Lose your last life to see the GAME OVER screen with your score and best: it stays up for 5 seconds, then returns to the start screen.');
    lines.push('');
    lines.push('ROM CHECK');
    lines.push('1. Export the .gb and load it in a Game Boy emulator or flash cart.');
    lines.push('2. The start screen shows PRESS START TO PLAY and plays the tune. Press START / A to begin.');
    lines.push('3. Left/right moves, A jumps. Collect notes, avoid hazards and enemies, and reach the Exit.');
    if (model.canShoot) {
      lines.push('   B fires a shot in the direction the hero last walked; it stops at solid blocks and clears the enemy it hits.');
    }
    lines.push('4. Noise SFX on note pickups and hits. Melody and bass continue until game over.');
    lines.push('5. Lose your last life to see the GAME OVER screen for 5 seconds, then the start screen returns and the tune starts again.');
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
  function cloneLevelCodes(level) {
    var out = [];
    for (var y = 0; y < GBM.Model.LEVEL_HEIGHT; y++) {
      var row = [];
      for (var x = 0; x < GBM.Model.LEVEL_WIDTH; x++) row.push(level[y][x] | 0);
      out.push(row);
    }
    return out;
  }

  var ICE_CODE = 11;
  var CRUMBLE_CODE = 12;
  var CRUMBLE_FRAMES = 45; // frames a crumble block holds underfoot before breaking
  var BELT_RIGHT_CODE = 13;
  var BELT_LEFT_CODE = 14;
  var COMPLETE_CODE = 15;
  var ELEVATOR_ARROW_CHARS = { up: '↑', down: '↓', left: '←', right: '→' };
  var HERO_FRAMES = ['hero0', 'hero1', 'hero2']; // the hero walks through three poses
  var TALL_HERO_FRAMES = ['heroTall0', 'heroTall1', 'heroTall2']; // the 8x16 hero, three poses
  var GAME_OVER_FRAMES = 300; // the GAME OVER screen stays up for 5 seconds

  function isSolidTile(code) {
    return code === 1 || code === 3 || // solid or bouncy block
      code === ICE_CODE || code === CRUMBLE_CODE ||
      code === BELT_RIGHT_CODE || code === BELT_LEFT_CODE ||
      GBM.Model.isElevatorCode(code);
  }

  function isSupportTile(code) {
    return code === 1 || code === 2 || code === 3 || // solid, platform or bouncy
      code === ICE_CODE || code === CRUMBLE_CODE ||
      code === BELT_RIGHT_CODE || code === BELT_LEFT_CODE ||
      GBM.Model.isElevatorCode(code);
  }

  // What stops a moving elevator: solid blocks, other elevator tiles and
  // popping spikes. Platforms, notes, hazards and background scenery are
  // things the hero could pass through, so the elevator passes too.
  function isElevatorBlocker(code) {
    return isSolidTile(code) || code === GBM.Model.SPIKE_CODE;
  }

  function mapCodeAt(x, y) {
    if (!game.map || x < 0 || x >= GBM.Model.LEVEL_WIDTH || y < 0 || y >= GBM.Model.LEVEL_HEIGHT) return 1;
    return game.map[y][x] | 0;
  }

  // Out of bounds or a solid block: something a moving enemy bounces off.
  function isWallAt(x, y) {
    if (x < 0 || y < 0 || x >= GBM.Model.LEVEL_WIDTH || y >= GBM.Model.LEVEL_HEIGHT) return true;
    return isSolidTile(mapCodeAt(x, y));
  }

  function loadLevel(index) {
    game.levelIndex = index;
    game.map = cloneLevelCodes(model.levels[index]);
    game.enemies = [];
    for (var y = 0; y < GBM.Model.LEVEL_HEIGHT; y++) {
      for (var x = 0; x < GBM.Model.LEVEL_WIDTH; x++) {
        var code = game.map[y][x] | 0;
        var enemyType = GBM.Model.enemyTypeForCode(code);
        if (enemyType) {
          game.enemies.push({
            type: enemyType,
            x: x,
            y: y,
            dir: 1,
            timer: 0
          });
          game.map[y][x] = 0;
        }
      }
    }
    // Elevator tiles move at runtime; remember each one and mark its cell.
    game.elevators = [];
    for (var ey = 0; ey < GBM.Model.LEVEL_HEIGHT; ey++) {
      for (var ex = 0; ex < GBM.Model.LEVEL_WIDTH; ex++) {
        var ecode = game.map[ey][ex] | 0;
        if (GBM.Model.isElevatorCode(ecode)) {
          var liftInfo = GBM.Model.decodeElevator(ecode);
          game.elevators.push({
            dir: liftInfo.dir,
            dist: liftInfo.dist,
            x: ex,
            y: ey,
            offset: 0,
            sign: 0,
            under: 0
          });
          game.map[ey][ex] = GBM.Model.ELEVATOR_SHADOW_CODE;
        }
      }
    }
    game.elevTick = 0;
    game.spikeTick = 0;
    game.spikeUp = false;
    var start = model.levelStartPoints[index] || { x: 1, y: 12 };
    game.startX = start.x;
    game.startY = start.y;
    game.heroX = start.x;
    game.heroY = start.y;
    var maxCam = Math.max(0, GBM.Model.LEVEL_WIDTH - GBM.Model.VIEW_WIDTH);
    game.cameraX = Math.max(0, Math.min(maxCam, game.heroX - 10));
    game.jumpLeft = 0;
    game.vertDelay = 3;
    game.moveDelay = 0;
    game.prevJump = false;
    game.prevUp = false;
    game.jumpQueued = false;
    game.prevShoot = false;
    game.shootQueued = false;
    game.bullet = null;
    game.animTick = 0;
    game.animFrame = 0;
    game.enemyFrame = 0;
    game.slideDir = 0;
    game.crumbleTimer = 0;
    previewLevelStamp = model.levels[index] ? levelCodesStamp(model.levels[index]) : '';
    bgDirty = true;
  }

  // A compact copy of one level's map, used to notice edits while the live
  // preview is running.
  function levelCodesStamp(codes) {
    var text = '';
    for (var y = 0; y < GBM.Model.LEVEL_HEIGHT; y++) {
      for (var x = 0; x < GBM.Model.LEVEL_WIDTH; x++) text += (codes[y][x] | 0).toString(36) + ',';
    }
    return text;
  }

  // Editing a level map while the live preview is playing reloads that level
  // straight away, so a change like a new elevator distance is played at once
  // instead of waiting for a preview reset. Score and lives are kept.
  function syncPreviewLevel() {
    if (!game || game.mode !== 'playing' || !model) return;
    var level = model.levels[game.levelIndex];
    if (!level) return;
    if (levelCodesStamp(level) === previewLevelStamp) return;
    loadLevel(game.levelIndex);
  }

  function resetPreview(showMessage) {
    if (!game) return;
    if (audio) audio.stopMusic();
    resetInput();
    game.mode = 'title';
    game.win = false;
    game.levelIndex = 0;
    game.score = 0;
    game.lives = 3;
    game.heroX = 1;
    game.heroY = 12;
    game.startX = 1;
    game.startY = 12;
    game.jumpLeft = 0;
    game.vertDelay = 3;
    game.moveDelay = 0;
    game.prevJump = false;
    game.prevUp = false;
    game.jumpQueued = false;
    game.map = null;
    game.enemies = [];
    game.bullet = null;
    game.slideDir = 0;
    game.crumbleTimer = 0;
    game.animTick = 0;
    game.animFrame = 0;
    game.enemyFrame = 0;
    game.overTimer = 0;
    game.cameraX = 0;
    game.elevators = [];
    game.elevTick = 0;
    game.spikeTick = 0;
    game.spikeUp = false;
    bgDirty = true;
    updateOverlay();
    updatePreviewCaption();
    if (audioEnabled && audio) audio.startLoop(true);
    syncAudioUi();
    if (showMessage) toast('Live preview reset. Press START / A to play from level 1.');
  }

  // The GAME OVER screen is held for 5 seconds, then the title returns.
  function returnToTitle() {
    game.mode = 'title';
    game.win = false;
    game.overTimer = 0;
    game.levelIndex = 0;
    game.map = null;
    game.enemies = [];
    game.bullet = null;
    bgDirty = true;
    updateOverlay();
    updatePreviewCaption();
    if (audioEnabled && audio) audio.startLoop(true);
    syncAudioUi();
  }

  function startGame() {
    if (game.mode === 'playing') return;
    // Keep the GAME OVER screen up for its full 5 seconds before replaying.
    if (game.mode === 'over' && !game.win) return;

    unlockAudio(true);

    game.mode = 'playing';
    game.win = false;
    game.overTimer = 0;
    game.score = 0;
    game.lives = 3;
    game.moveDelay = 0;
    resetInput();
    game.prevJump = false;
    game.prevUp = false;
    game.jumpQueued = false;
    game.prevShoot = false;
    game.shootQueued = false;
    game.facing = 1;

    loadLevel(0);
    updateOverlay();
    updatePreviewCaption();

    if (audioEnabled) {
      audio.startLoop(true);
      audio.sfxStart();
    }
    syncAudioUi();
  }

  function endGame(win) {
    if (game.score > game.best) {
      game.best = game.score;
      saveBestScore(game.best);
    }
    game.mode = 'over';
    game.win = !!win;
    game.overTimer = win ? 0 : GAME_OVER_FRAMES;
    audio.stopMusic();
    bgDirty = true;
    updateOverlay();
    updatePreviewCaption();
    syncAudioUi();
  }

  function hurtHero() {
    if (audioEnabled) audio.sfxMiss();
    game.lives--;
    bgDirty = true;
    if (game.lives <= 0) {
      endGame(false);
      return;
    }
    game.heroX = game.startX;
    game.heroY = game.startY;
    game.jumpLeft = 0;
    game.vertDelay = 3;
    game.moveDelay = 0;
    game.prevJump = keys.jump;
    game.jumpQueued = false;
    game.slideDir = 0;
    game.crumbleTimer = 0;
    game.bullet = null; // the shot in flight is lost with the respawn
  }

  function touchHeroTile() {
    var code = mapCodeAt(game.heroX, game.heroY);
    if (code === 4) { // note
      game.map[game.heroY][game.heroX] = 0;
      game.score = Math.min(999, game.score + 1);
      if (audioEnabled) audio.sfxCatch();
      bgDirty = true;
      return false;
    }
    if (code === 5) { // hazard
      hurtHero();
      return true;
    }
    if (code === GBM.Model.SPIKE_CODE) { // animated spikes
      if (game.spikeUp) {
        hurtHero();
        return true;
      }
      return false;
    }
    if (code === COMPLETE_CODE) { // game complete block
      if (audioEnabled) audio.sfxCatch();
      endGame(true);
      return true;
    }
    if (code === 6) { // exit
      if (game.levelIndex >= GBM.Model.LEVEL_COUNT - 1) {
        if (audioEnabled) audio.sfxCatch();
        endGame(true);
      } else {
        if (audioEnabled) audio.sfxStart();
        loadLevel(game.levelIndex + 1);
      }
      return true;
    }
    return false;
  }

  function updateEnemies() {
    for (var i = 0; i < game.enemies.length; i++) {
      var enemy = game.enemies[i];
      enemy.timer++;
      var rate = enemy.type === 1 ? 24 : (enemy.type === 2 ? 18 : 14);
      if (enemy.timer < rate) continue;
      enemy.timer = 0;

      if (enemy.type === 1) { // walker: crosses the floor and bounces off solid blocks
        var tx = enemy.x + (enemy.dir ? 1 : -1);
        if (isWallAt(tx, enemy.y)) enemy.dir = enemy.dir ? 0 : 1;
        else enemy.x = tx;
      } else if (enemy.type === 2) { // flyer: drifts up and down, bouncing off solid blocks
        var fy = enemy.y + (enemy.dir ? 1 : -1);
        if (isWallAt(enemy.x, fy)) enemy.dir = enemy.dir ? 0 : 1;
        else enemy.y = fy;
      } else if (enemy.type === 4) { // bouncer: bounces diagonally off solid blocks and edges (bit 0 = right, bit 1 = down)
        var bx = enemy.x + (enemy.dir & 1 ? 1 : -1);
        if (isWallAt(bx, enemy.y)) enemy.dir ^= 1;
        else enemy.x = bx;
        var by = enemy.y + (enemy.dir & 2 ? 1 : -1);
        if (isWallAt(enemy.x, by)) enemy.dir ^= 2;
        else enemy.y = by;
      } else if (enemy.type === 5) { // sprinter: two tiles a step, bouncing off solid blocks and edges
        if (enemy.dir) {
          var sr1 = enemy.x + 1;
          if (isWallAt(sr1, enemy.y)) {
            enemy.dir = 0;
          } else if (isWallAt(sr1 + 1, enemy.y)) {
            enemy.x = sr1;
            enemy.dir = 0;
          } else {
            enemy.x = sr1 + 1;
          }
        } else {
          var sl1 = enemy.x - 1;
          if (isWallAt(sl1, enemy.y)) {
            enemy.dir = 1;
          } else if (isWallAt(sl1 - 1, enemy.y)) {
            enemy.x = sl1;
            enemy.dir = 1;
          } else {
            enemy.x = sl1 - 1;
          }
        }
      } else if (enemy.type === 6) { // hunter: follows the hero up and down, bouncing off solid blocks
        if (game.heroY > enemy.y) {
          if (isWallAt(enemy.x, enemy.y + 1)) {
            if (!isWallAt(enemy.x, enemy.y - 1)) enemy.y--;
            enemy.dir = 0;
          } else {
            enemy.y++;
            enemy.dir = 1;
          }
        } else if (game.heroY < enemy.y) {
          if (isWallAt(enemy.x, enemy.y - 1)) {
            if (!isWallAt(enemy.x, enemy.y + 1)) enemy.y++;
            enemy.dir = 1;
          } else {
            enemy.y--;
            enemy.dir = 0;
          }
        }
      } else { // chaser: follows the hero horizontally, bouncing off solid blocks
        var dir = 0;
        if (game.heroX > enemy.x) dir = 1;
        else if (game.heroX < enemy.x) dir = -1;
        if (dir !== 0) {
          var cx = enemy.x + dir;
          if (isWallAt(cx, enemy.y)) {
            if (!isWallAt(enemy.x - dir, enemy.y)) enemy.x -= dir;
            enemy.dir = dir > 0 ? 0 : 1;
          } else {
            enemy.x = cx;
            enemy.dir = dir > 0 ? 1 : 0;
          }
        }
      }
    }
  }

  function checkEnemyHit() {
    for (var i = 0; i < game.enemies.length; i++) {
      var enemy = game.enemies[i];
      if (enemy.x === game.heroX && enemy.y === game.heroY) {
        hurtHero();
        return true;
      }
    }
    return false;
  }

  // Move each elevator one tile when its 40-frame step comes up, carrying the
  // hero standing on top. Blocked elevators reverse when they have room.
  function updateElevators() {
    for (var i = 0; i < game.elevators.length; i++) {
      var lift = game.elevators[i];
      var dir = GBM.Model.ELEVATOR_DIRS[lift.dir];
      if (!dir) continue;
      var stepOut = lift.sign === 0;
      var mx = dir.dx * (stepOut ? 1 : -1);
      var my = dir.dy * (stepOut ? 1 : -1);
      var nx = lift.x + mx;
      var ny = lift.y + my;
      var blocked = false;
      if (nx < 0 || nx >= GBM.Model.LEVEL_WIDTH || ny < 0 || ny >= GBM.Model.LEVEL_HEIGHT) blocked = true;
      var standing = game.heroX === lift.x && game.heroY + 1 === lift.y;
      var targetCode = mapCodeAt(nx, ny);
      var hx = 0;
      var hy = 0;
      if (!blocked && standing) {
        hx = game.heroX + mx;
        hy = game.heroY + my;
        if (hx < 0 || hx >= GBM.Model.LEVEL_WIDTH || hy < 0 || hy >= GBM.Model.LEVEL_HEIGHT) {
          blocked = true;
        } else if (!(hx === lift.x && hy === lift.y)) {
          // Moving down lets the hero step into the cell the elevator leaves.
          if (isElevatorBlocker(mapCodeAt(hx, hy))) blocked = true;
        }
      }
      if (!blocked && !standing && nx === game.heroX && ny === game.heroY) blocked = true;
      if (!blocked && isElevatorBlocker(targetCode)) blocked = true;
      if (blocked) {
        if (stepOut && lift.offset > 0) lift.sign = 1;
        else if (!stepOut && lift.offset < lift.dist) lift.sign = 0;
        continue;
      }
      game.map[lift.y][lift.x] = lift.under | 0;
      lift.under = targetCode | 0;
      game.map[ny][nx] = GBM.Model.ELEVATOR_SHADOW_CODE;
      lift.x = nx;
      lift.y = ny;
      if (stepOut) {
        lift.offset++;
        if (lift.offset >= lift.dist) lift.sign = 1;
      } else {
        lift.offset--;
        if (lift.offset <= 0) lift.sign = 0;
      }
      bgDirty = true;
      if (standing) {
        game.heroX = hx;
        game.heroY = hy;
        if (touchHeroTile()) return;
      }
    }
  }

  function stepGame() {
    if (game.mode === 'over' && !game.win) {
      if (game.overTimer > 0) {
        game.overTimer--;
        if (game.overTimer === 0) returnToTitle();
      }
      return;
    }
    if (game.mode !== 'playing') return;

    // Spikes pop up for half of every 2-second cycle, then drop back down.
    game.spikeTick = (game.spikeTick + 1) % GBM.Model.SPIKE_PERIOD;
    var spikeUp = game.spikeTick >= GBM.Model.SPIKE_UP_AT;
    if (spikeUp !== game.spikeUp) {
      game.spikeUp = spikeUp;
      bgDirty = true;
      if (spikeUp && mapCodeAt(game.heroX, game.heroY) === GBM.Model.SPIKE_CODE) {
        hurtHero();
        return;
      }
    }

    // Elevators step one tile every 40 frames.
    game.elevTick++;
    if (game.elevTick >= GBM.Model.ELEVATOR_STEP_FRAMES) {
      game.elevTick = 0;
      updateElevators();
      if (game.mode !== 'playing') return;
    }

    game.animTick = (game.animTick + 1) % 16;
    if (game.animTick === 0) {
      game.animFrame = (game.animFrame + 1) % 3; // hero: A, B, C
      game.enemyFrame = game.enemyFrame ? 0 : 1; // enemies keep two frames
    }

    var grounded = isSupportTile(mapCodeAt(game.heroX, game.heroY + 1));
    var jumpNow = (keys.jump && !game.prevJump) || (keys.up && !game.prevUp) || game.jumpQueued;
    if (jumpNow && grounded) {
      game.jumpLeft = model.jumpHeight;
      game.vertDelay = 0;
      game.slideDir = 0;
      game.crumbleTimer = 0;
    }
    game.prevJump = !!keys.jump;
    game.prevUp = !!keys.up;
    game.jumpQueued = false;

    // B fires a shot before anything else moves this frame.
    var shootNow = (keys.shoot && !game.prevShoot) || game.shootQueued;
    game.prevShoot = !!keys.shoot;
    game.shootQueued = false;
    if (model.canShoot && shootNow && !game.bullet) fireShot();

    // Horizontal step.
    if (game.moveDelay > 0) {
      game.moveDelay--;
    } else {
      var hdir = keys.right ? 1 : (keys.left ? -1 : 0);
      var foot = mapCodeAt(game.heroX, game.heroY + 1);
      if (foot !== ICE_CODE) {
        game.slideDir = 0;
      } else if (hdir !== 0) {
        game.slideDir = hdir; // ice remembers the last direction for a slide
      }
      var stepDir = hdir;
      var sliding = false;
      if (stepDir === 0) {
        if (foot === ICE_CODE && game.slideDir !== 0) {
          stepDir = game.slideDir;
          sliding = true;
        } else if (foot === BELT_RIGHT_CODE) {
          stepDir = 1;
        } else if (foot === BELT_LEFT_CODE) {
          stepDir = -1;
        }
      }
      if (stepDir !== 0) {
        if (sliding) game.slideDir = 0;
        var tx = game.heroX + stepDir;
        if (tx >= 0 && tx < GBM.Model.LEVEL_WIDTH && !isSolidTile(mapCodeAt(tx, game.heroY))) {
          game.heroX = tx;
          game.facing = stepDir > 0 ? 1 : 2; // shooting follows the last step
          game.moveDelay = model.moveDelay;
          if (mapCodeAt(game.heroX, game.heroY + 1) === ICE_CODE) {
            game.slideDir = stepDir; // stepping onto ice keeps the slide ready
          }
          if (touchHeroTile()) return;
        } else {
          game.moveDelay = model.moveDelay;
        }
      }
    }

    // Jump or gravity step.
    if (game.vertDelay > 0) {
      game.vertDelay--;
    } else if (game.jumpLeft > 0) {
      var ty = game.heroY - 1;
      if (ty < 0) {
        game.jumpLeft = 0;
        game.vertDelay = 3;
      } else if (!isSolidTile(mapCodeAt(game.heroX, ty))) {
        game.heroY = ty;
        game.jumpLeft--;
        game.vertDelay = 3;
        if (touchHeroTile()) return;
      } else {
        game.jumpLeft = 0;
        game.vertDelay = 3;
      }
    } else {
      var below = mapCodeAt(game.heroX, game.heroY + 1);
      if (below === CRUMBLE_CODE) {
        if (game.crumbleTimer <= 0) {
          game.crumbleTimer = CRUMBLE_FRAMES; // stand on it a moment before it gives way
        } else {
          game.crumbleTimer--;
          if (game.crumbleTimer <= 0) {
            game.map[game.heroY + 1][game.heroX] = 0; // crumble block breaks underfoot
            below = 0;
            bgDirty = true;
          }
        }
      } else {
        game.crumbleTimer = 0;
      }
      if (!isSupportTile(below)) {
        if (game.heroY < GBM.Model.LEVEL_HEIGHT - 1) {
          game.heroY++;
          game.vertDelay = 3;
          if (touchHeroTile()) return;
        }
      } else if (below === 3) {
        game.jumpLeft = model.bounceHeight; // bouncy block launches the hero three times higher
        game.vertDelay = 0;
      }
    }

    updateEnemies();
    updateBullet();
    if (game.mode === 'playing' && checkEnemyHit()) return;
  }

  // Fire one shot from the tile in front of the hero. A wall right in front
  // still fires: the shot pops out against the block and vanishes on the next
  // frame, so B always answers with its blip.
  function fireShot() {
    var dir = game.facing === 2 ? 2 : 1;
    var bx = game.heroX + (dir === 2 ? -1 : 1);
    var by = game.heroY;
    if (bx < 0 || bx >= GBM.Model.LEVEL_WIDTH) return; // past the end: nothing to shoot at
    if (audioEnabled) audio.sfxShoot();
    if (!isSolidTile(mapCodeAt(bx, by))) {
      // Point blank: an enemy right in front takes the hit and no shot travels.
      for (var i = 0; i < game.enemies.length; i++) {
        if (game.enemies[i].x === bx && game.enemies[i].y === by) {
          game.enemies.splice(i, 1);
          return;
        }
      }
    }
    game.bullet = { x: bx, y: by, dir: dir, tick: 0 };
  }

  // The shot crosses one tile every other frame and stops at a wall or an enemy.
  // A shot fired right against a block pops out on it for a frame, then dies on it.
  function updateBullet() {
    var bullet = game.bullet;
    if (!bullet) return;
    bullet.tick++;
    if (bullet.tick % 2 !== 0) return;
    if (isSolidTile(mapCodeAt(bullet.x, bullet.y))) {
      game.bullet = null; // fired against a solid block: stops on the block
      return;
    }
    var nx = bullet.x + (bullet.dir === 2 ? -1 : 1);
    if (nx < 0 || nx >= GBM.Model.LEVEL_WIDTH || isSolidTile(mapCodeAt(nx, bullet.y))) {
      game.bullet = null;
      return;
    }
    for (var i = 0; i < game.enemies.length; i++) {
      if (game.enemies[i].x === nx && game.enemies[i].y === bullet.y) {
        game.enemies.splice(i, 1);
        game.bullet = null;
        return;
      }
    }
    bullet.x = nx;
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

  function drawTitleRow1() {
    var row = model.row1Title.slice();
    var best = threeDigits(game.best);
    row[11] = tileIndexForDigit(best.charAt(0));
    row[12] = tileIndexForDigit(best.charAt(1));
    row[13] = tileIndexForDigit(best.charAt(2));
    return row;
  }

  function drawOverScoreRow() {
    var row = model.row2Over.slice();
    var score = threeDigits(game.score);
    row[11] = tileIndexForDigit(score.charAt(0));
    row[12] = tileIndexForDigit(score.charAt(1));
    row[13] = tileIndexForDigit(score.charAt(2));
    return row;
  }

  function drawOverBestRow() {
    var row = model.row3Over.slice();
    var best = threeDigits(game.best);
    row[11] = tileIndexForDigit(best.charAt(0));
    row[12] = tileIndexForDigit(best.charAt(1));
    row[13] = tileIndexForDigit(best.charAt(2));
    return row;
  }

  function drawLevelRow1() {
    var row = model.row1Level.slice();
    var level = String(Math.max(1, game.levelIndex + 1));
    if (level.length === 1) {
      row[12] = tileIndexForDigit(level);
      row[13] = 1; // blank
    } else {
      row[12] = tileIndexForDigit(level.charAt(0));
      row[13] = tileIndexForDigit(level.charAt(1));
    }
    return row;
  }

  function drawWinRow1() {
    return model.row1Win.slice();
  }

  function drawWinRow2() {
    var row = model.row2Win.slice();
    var score = threeDigits(game.score);
    row[7] = tileIndexForDigit(score.charAt(0));
    row[8] = tileIndexForDigit(score.charAt(1));
    row[9] = tileIndexForDigit(score.charAt(2));
    return row;
  }

  // Camera: keep the hero at the centre of the 20-tile view once they pass
  // it; the view scrolls right as they walk right and left as they walk left,
  // clamping at both ends of the 40-tile-wide level.
  function syncCamera() {
    if (!game) return;
    var maxCam = Math.max(0, GBM.Model.LEVEL_WIDTH - GBM.Model.VIEW_WIDTH);
    var target = Math.max(0, Math.min(maxCam, game.heroX - Math.floor(GBM.Model.VIEW_WIDTH / 2)));
    if (target !== game.cameraX) {
      game.cameraX = target;
      if (game.mode !== 'title') bgDirty = true;
    }
  }

  function drawLevelMap() {
    if (!bgCtx || !model || !game.map) return;
    var map = game.map;
    var baseY = model.layout.playfieldY;
    var viewW = Math.min(GBM.Model.VIEW_WIDTH, GBM.Model.LEVEL_WIDTH);
    var height = GBM.Model.LEVEL_HEIGHT;
    var cam = game.cameraX | 0;
    for (var y = 0; y < height; y++) {
      for (var col = 0; col < viewW; col++) {
        var wx = cam + col;
        if (wx < 0 || wx >= GBM.Model.LEVEL_WIDTH) continue;
        var code = map[y][wx] | 0;
        var tileIndex = GBM.Model.LEVEL_BG_TILES[code];
        if (code === GBM.Model.SPIKE_CODE) {
          tileIndex = game.spikeUp ? GBM.Model.SPIKE_TILE : GBM.Model.SPIKE_DOWN_TILE;
        }
        if (!tileIndex) continue;
        var tile = getBgTileCanvas(tileIndex);
        bgCtx.drawImage(tile, 0, 0, 8, 8, col * 8, baseY + y * 8, 8, 8);
      }
    }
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
      row1 = drawLevelRow1();
      row2 = drawStatusPlayRow();
    } else if (game.mode === 'over') {
      if (game.win) {
        row1 = drawWinRow1();
        row2 = drawWinRow2();
      }
    } else {
      row1 = drawTitleRow1(); // the start prompt is drawn above the controls row
    }

    drawTileRow(row0, 0);
    if (row1) drawTileRow(row1, 1);
    if (row2) drawTileRow(row2, 2);
    if (game.mode === 'over' && !game.win) {
      // Dedicated GAME OVER screen: no playfield or HUD, just the results.
      drawTileRow(model.row1Over, 2);
      drawTileRow(drawOverScoreRow(), 4);
      drawTileRow(drawOverBestRow(), 5);
      drawTileRow(model.row4Over, 15);
    } else if (game.mode !== 'title') {
      drawLevelMap();
    }
    drawTileRow(model.controlsRow, 17);
    if (game.mode === 'title') drawTileRow(model.statusTitle, 15); // PRESS START TO PLAY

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

  // Draws any grid, so 8x8 sprites, the 8x16 tall hero and 8x8 tiles all work.
  function drawSprite(grid, screenX, screenY) {
    if (!grid || !model) return;
    var ctx = dom.previewCanvas.getContext('2d');
    var shades = model.theme.spriteShades;
    var lastColor = null;
    var rows = grid.length;
    for (var y = 0; y < rows; y++) {
      var cols = grid[y] ? grid[y].length : 0;
      for (var x = 0; x < cols; x++) {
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
    syncCamera();
    if (bgDirty) drawBackground();
    ctx.drawImage(bgCanvas, 0, 0);

    var cam = game.cameraX | 0;
    if (game.mode === 'playing') {
      for (var i = 0; i < game.enemies.length; i++) {
        var enemy = game.enemies[i];
        var ex = (enemy.x - cam) * 8;
        if (ex <= -8 || ex >= 160) continue;
        drawSprite(enemyArtGrid(enemy.type, game.enemyFrame), ex, model.layout.playfieldY + enemy.y * 8);
      }
      if (model.heroTall) {
        // 8x16 hero: its feet stay in the hero's cell, so the sprite starts
        // one tile higher and the shot leaves along the hero's own row.
        var tallGrid = TALL_HERO_FRAMES[game.animFrame] || TALL_HERO_FRAMES[0];
        drawSprite(model.art[tallGrid], (game.heroX - cam) * 8, model.layout.playfieldY + game.heroY * 8 - 8);
      } else {
        var heroGrid = HERO_FRAMES[game.animFrame] || HERO_FRAMES[0];
        drawSprite(model.art[heroGrid], (game.heroX - cam) * 8, model.layout.playfieldY + game.heroY * 8);
      }
      if (game.bullet) {
        var sx = (game.bullet.x - cam) * 8;
        if (sx > -8 && sx < 160) {
          drawSprite(model.bulletGrid, sx, model.layout.playfieldY + game.bullet.y * 8);
        }
      }
    } else if ((game.mode === 'over' && !game.win) || game.mode === 'title') {
      // static hero in the centre of the start and GAME OVER screens, feet on the same line
      if (model.heroTall) {
        drawSprite(model.art[TALL_HERO_FRAMES[0]], 76, 60);
      } else {
        drawSprite(model.art.hero0, 76, 68);
      }
    }
  }

  function enemyArtGrid(type, frame) {
    var brush = GBM.Model.enemyBrushForType(type);
    var frames = brush ? brush.frames : ['enemy0', 'enemy1'];
    return model.art[frames[frame ? 1 : 0]] || model.art.enemy0;
  }

  function updateOverlay() {
    if (!dom.canvasOverlay) return;
    if (game.mode === 'playing') {
      dom.canvasOverlay.classList.add('hidden');
    } else if (game.mode === 'over') {
      if (game.win) {
        dom.canvasOverlay.classList.remove('hidden');
        dom.canvasOverlay.firstElementChild.textContent = 'PRESS A TO REPLAY';
      } else {
        dom.canvasOverlay.classList.add('hidden'); // the GAME OVER screen carries its own PLEASE WAIT row
      }
    } else {
      // The start screen draws its own PRESS START TO PLAY prompt.
      dom.canvasOverlay.classList.add('hidden');
    }
  }

  function updatePreviewCaption() {
    if (!dom.previewCaption) return;
    var fire = model && model.canShoot ? ' B fires a shot.' : '';
    if (game.mode === 'playing') {
      dom.previewCaption.textContent = 'Left/right moves. A or START jumps.' + fire + ' Collect notes, avoid hazards and enemies, and reach the exit.';
    } else if (game.mode === 'over') {
      dom.previewCaption.textContent = game.win
        ? 'Game complete! Press A or START to play again. Music is off until you restart.'
        : 'Game over! The GAME OVER screen stays up for 5 seconds, then the start screen returns with the tune.';
    } else {
      dom.previewCaption.textContent = 'Press START / A to begin. Sound unlocks after that tap. Left/right moves, A jumps,' + (fire ? ' B fires,' : '') + ' and the goal is the exit.';
    }
  }

  // ------------------------------------------------------------------
  // Preview input
  // ------------------------------------------------------------------
  function controlKeyForElement(el) {
    if (!el || !el.closest) return null;
    var btn = el.closest('#upBtn, #downBtn, #leftBtn, #rightBtn, #startBtn, #bBtn');
    if (!btn) return null;
    if (btn === dom.upBtn) return 'up';
    if (btn === dom.downBtn) return 'down';
    if (btn === dom.leftBtn) return 'left';
    if (btn === dom.rightBtn) return 'right';
    if (btn === dom.bBtn) return 'shoot';
    if (btn === dom.startBtn) return 'jump';
    return null;
  }

  function isGameControlTarget(target) {
    return !!(target && target.closest && target.closest('#upBtn, #downBtn, #leftBtn, #rightBtn, #startBtn, #bBtn'));
  }

  function syncHeldKeys() {
    keys.left = kbdKeys.left || padKeys.left;
    keys.right = kbdKeys.right || padKeys.right;
    keys.up = kbdKeys.up || padKeys.up;
    keys.down = kbdKeys.down || padKeys.down;
    keys.jump = kbdKeys.jump || padKeys.jump;
    keys.shoot = kbdKeys.shoot || padKeys.shoot;
  }

  function refreshPadKeys() {
    padKeys.left = false;
    padKeys.right = false;
    padKeys.up = false;
    padKeys.down = false;
    padKeys.jump = false;
    padKeys.shoot = false;
    var id;
    for (id in touchKeys) {
      if (touchKeys[id]) padKeys[touchKeys[id]] = true;
    }
    for (id in pointerKeys) {
      if (pointerKeys[id]) padKeys[pointerKeys[id]] = true;
    }
    if (dom.upBtn) {
      dom.upBtn.classList.toggle('held', padKeys.up);
      dom.downBtn.classList.toggle('held', padKeys.down);
      dom.leftBtn.classList.toggle('held', padKeys.left);
      dom.rightBtn.classList.toggle('held', padKeys.right);
      dom.startBtn.classList.toggle('held', padKeys.jump);
      if (dom.bBtn) dom.bBtn.classList.toggle('held', padKeys.shoot);
    }
    syncHeldKeys();
  }

  function resetInput() {
    kbdKeys.left = false;
    kbdKeys.right = false;
    kbdKeys.up = false;
    kbdKeys.down = false;
    kbdKeys.jump = false;
    kbdKeys.shoot = false;
    padKeys.left = false;
    padKeys.right = false;
    padKeys.up = false;
    padKeys.down = false;
    padKeys.jump = false;
    padKeys.shoot = false;
    var id;
    for (id in touchKeys) delete touchKeys[id];
    for (id in pointerKeys) delete pointerKeys[id];
    syncHeldKeys();
    if (dom.upBtn) {
      dom.upBtn.classList.remove('held');
      dom.downBtn.classList.remove('held');
      dom.leftBtn.classList.remove('held');
      dom.rightBtn.classList.remove('held');
      dom.startBtn.classList.remove('held');
      if (dom.bBtn) dom.bBtn.classList.remove('held');
    }
  }

  function pressPadKey(key) {
    if (!game || game.mode !== 'playing') return;
    if (key === 'jump') {
      game.jumpQueued = true;
      keys.jump = true;
    } else if (key === 'shoot') {
      game.shootQueued = true;
      keys.shoot = true;
    }
  }

  function setupInputProtection() {
    function editableTarget(target) {
      if (!target) return false;
      if (target.isContentEditable) return true;
      var tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA';
    }

    // No text-selection callouts (Copy, Look Up, Translate) on the UI chrome.
    document.addEventListener('selectstart', function (event) {
      if (editableTarget(event.target)) return;
      if (event.cancelable) event.preventDefault();
    });
    document.addEventListener('contextmenu', function (event) {
      if (editableTarget(event.target)) return;
      event.preventDefault();
    });

    // Horizontal-only drags should not slide the page sideways.
    var slideX = 0;
    var slideY = 0;
    document.addEventListener('touchstart', function (event) {
      if (event.touches.length !== 1) return;
      slideX = event.touches[0].clientX;
      slideY = event.touches[0].clientY;
    }, { passive: true });
    document.addEventListener('touchmove', function (event) {
      if (event.defaultPrevented || event.touches.length !== 1) return;
      var touch = event.touches[0];
      var dx = touch.clientX - slideX;
      var dy = touch.clientY - slideY;
      slideX = touch.clientX;
      slideY = touch.clientY;
      if (Math.abs(dx) <= Math.abs(dy)) return;
      var target = event.target;
      if (target && target.closest && target.closest('input, textarea, select, .level-scroll')) return;
      if (event.cancelable) event.preventDefault();
    }, { passive: false });
  }

  // Sliding across the dpad's empty centre or its hairline gaps keeps the
  // direction already held, so the thumb never loses the button between keys.
  function forgivingKeyForPoint(x, y, previous) {
    var el = document.elementFromPoint(x, y);
    var key = controlKeyForElement(el);
    if (!key && previous && el && el.closest && el.closest('.dpad')) key = previous;
    return key;
  }

  function setupGameControls() {
    var controls = [dom.upBtn, dom.downBtn, dom.leftBtn, dom.rightBtn, dom.startBtn, dom.bBtn];
    controls.forEach(function (btn) {
      if (!btn) return;
      btn.addEventListener('contextmenu', function (event) { event.preventDefault(); });
      btn.addEventListener('pointerdown', function (event) {
        if (event.pointerType === 'touch') return; // touch events below handle multi-touch
        if (event.button !== undefined && event.button !== 0) return;
        var key = controlKeyForElement(event.target);
        if (!key) return;
        if (game && game.mode === 'playing') event.preventDefault();
        pointerKeys[event.pointerId] = key;
        pressPadKey(key);
        refreshPadKeys();
        try { btn.setPointerCapture(event.pointerId); } catch (err) { /* optional */ }
      });
    });

    document.addEventListener('pointermove', function (event) {
      if (event.pointerType === 'touch') return;
      if (!Object.prototype.hasOwnProperty.call(pointerKeys, event.pointerId)) return;
      var key = forgivingKeyForPoint(event.clientX, event.clientY, pointerKeys[event.pointerId]);
      if (pointerKeys[event.pointerId] !== key) {
        pointerKeys[event.pointerId] = key;
        pressPadKey(key);
        refreshPadKeys();
      }
    });
    function endPointer(event) {
      if (event.pointerType === 'touch') return;
      if (!Object.prototype.hasOwnProperty.call(pointerKeys, event.pointerId)) return;
      delete pointerKeys[event.pointerId];
      refreshPadKeys();
    }
    document.addEventListener('pointerup', endPointer);
    document.addEventListener('pointercancel', endPointer);

    document.addEventListener('touchstart', function (event) {
      var handled = false;
      for (var i = 0; i < event.changedTouches.length; i++) {
        var touch = event.changedTouches[i];
        var key = controlKeyForElement(touch.target);
        if (!key) continue;
        touchKeys[touch.identifier] = key;
        pressPadKey(key);
        handled = true;
      }
      if (!handled) return;
      refreshPadKeys();
      if (game && game.mode === 'playing') event.preventDefault();
    }, { passive: false });

    document.addEventListener('touchmove', function (event) {
      var handled = false;
      for (var i = 0; i < event.changedTouches.length; i++) {
        var touch = event.changedTouches[i];
        if (!Object.prototype.hasOwnProperty.call(touchKeys, touch.identifier)) continue;
        handled = true;
        var key = forgivingKeyForPoint(touch.clientX, touch.clientY, touchKeys[touch.identifier]);
        if (touchKeys[touch.identifier] !== key) {
          touchKeys[touch.identifier] = key;
          pressPadKey(key);
        }
      }
      if (!handled) return;
      refreshPadKeys();
      if (event.cancelable) event.preventDefault();
    }, { passive: false });

    function endTouch(event) {
      var handled = false;
      for (var i = 0; i < event.changedTouches.length; i++) {
        var touch = event.changedTouches[i];
        if (!Object.prototype.hasOwnProperty.call(touchKeys, touch.identifier)) continue;
        delete touchKeys[touch.identifier];
        handled = true;
      }
      if (handled) refreshPadKeys();
    }
    document.addEventListener('touchend', endTouch);
    document.addEventListener('touchcancel', endTouch);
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

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      if (game.mode === 'playing') {
        if (event.key === 'ArrowLeft') kbdKeys.left = true;
        else if (event.key === 'ArrowRight') kbdKeys.right = true;
        else if (event.key === 'ArrowUp') kbdKeys.up = true;
        else kbdKeys.down = true;
        syncHeldKeys();
        event.preventDefault();
      }
      return;
    }

    if (event.code === 'Space' || event.key === 'Enter') {
      if (isInteractiveTarget(event.target) && !isGameControlTarget(event.target)) return;
      event.preventDefault();
      if (game.mode === 'playing') {
        kbdKeys.jump = true;
        syncHeldKeys();
        if (!event.repeat) game.jumpQueued = true;
      } else {
        startGame();
      }
      return;
    }

    if (event.code === 'KeyA') {
      event.preventDefault();
      if (game.mode === 'playing') {
        kbdKeys.jump = true;
        syncHeldKeys();
        if (!event.repeat) game.jumpQueued = true;
      } else {
        startGame();
      }
    }

    // B (or Z, the usual emulator key) fires the shot when the maker turned it on.
    if (event.code === 'KeyB' || event.code === 'KeyZ') {
      if (game.mode !== 'playing') return;
      event.preventDefault();
      kbdKeys.shoot = true;
      syncHeldKeys();
      if (!event.repeat) game.shootQueued = true;
    }
  }

  function onKeyUp(event) {
    if (event.key === 'ArrowLeft') kbdKeys.left = false;
    if (event.key === 'ArrowRight') kbdKeys.right = false;
    if (event.key === 'ArrowUp') kbdKeys.up = false;
    if (event.key === 'ArrowDown') kbdKeys.down = false;
    if (event.code === 'Space' || event.key === 'Enter' || event.code === 'KeyA') kbdKeys.jump = false;
    if (event.code === 'KeyB' || event.code === 'KeyZ') kbdKeys.shoot = false;
    syncHeldKeys();
  }

  // ------------------------------------------------------------------
  // Red page scroll bar on the right edge of the screen
  // ------------------------------------------------------------------
  function pageScrollMax() {
    var doc = document.documentElement;
    var view = global.innerHeight || (doc ? doc.clientHeight : 0) || 0;
    var total = doc ? doc.scrollHeight : 0;
    return Math.max(0, total - view);
  }

  function pageScrollTop() {
    return global.pageYOffset || (document.documentElement ? document.documentElement.scrollTop : 0) || 0;
  }

  function setInstantScroll(on) {
    var doc = document.documentElement;
    if (doc && doc.style) doc.style.scrollBehavior = on ? 'auto' : '';
  }

  function jumpPageTo(y) {
    var target = Math.max(0, Math.min(pageScrollMax(), Math.round(y)));
    global.scrollTo(0, target);
    updatePageScrollbar();
  }

  function glidePageBy(delta) {
    var max = pageScrollMax();
    if (max <= 0) return;
    var target = Math.max(0, Math.min(max, pageScrollTop() + delta));
    global.scrollTo({ top: target, left: 0, behavior: 'smooth' });
    updatePageScrollbar();
  }

  function updatePageScrollbar() {
    if (!dom.pageScrollbar || !dom.pageScrollTrack || !dom.pageScrollThumb) return;
    var max = pageScrollMax();
    if (max <= 0) {
      dom.pageScrollbar.classList.remove('show');
      return;
    }
    dom.pageScrollbar.classList.add('show');
    var doc = document.documentElement;
    var view = global.innerHeight || (doc ? doc.clientHeight : 0) || 0;
    var total = Math.max(view, doc ? doc.scrollHeight : 0);
    var trackH = dom.pageScrollTrack.clientHeight;
    if (trackH <= 0) return;
    var ratio = total > 0 ? view / total : 1;
    var thumbH = Math.round(trackH * Math.min(1, Math.max(0.08, ratio)));
    if (thumbH < 30) thumbH = Math.min(30, trackH);
    if (thumbH > trackH - 6) thumbH = Math.max(18, trackH - 6);
    var travel = Math.max(1, trackH - thumbH);
    var pos = max > 0 ? Math.max(0, Math.min(1, pageScrollTop() / max)) : 0;
    dom.pageScrollThumb.style.height = thumbH + 'px';
    dom.pageScrollThumb.style.transform = 'translateY(' + Math.round(pos * travel) + 'px)';
    dom.pageScrollTrack.setAttribute('aria-valuenow', String(Math.round(pos * 100)));
    dom.pageScrollUpBtn.classList.toggle('at-end', pos <= 0.001);
    dom.pageScrollDownBtn.classList.toggle('at-end', pos >= 0.999);
  }

  function setupPageScrollbar() {
    if (!dom.pageScrollbar || !dom.pageScrollTrack || !dom.pageScrollThumb) return;

    function scanStep() {
      return Math.max(140, Math.round((global.innerHeight || 600) * 0.72));
    }

    function bindScrollButton(btn, dir) {
      if (!btn) return;
      var holdTimer = null;
      var repeatTimer = null;
      var repeated = false;
      var instant = false;
      function stopHold() {
        if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
        if (repeatTimer) { clearInterval(repeatTimer); repeatTimer = null; }
        if (instant) { instant = false; setInstantScroll(false); }
      }
      function releaseHold() {
        stopHold();
        // Let the click that follows this release see the repeated flag.
        setTimeout(function () { repeated = false; }, 0);
      }
      btn.addEventListener('pointerdown', function (event) {
        if (event.button !== undefined && event.button !== 0) return;
        repeated = false;
        stopHold();
        holdTimer = setTimeout(function () {
          holdTimer = null;
          repeated = true;
          instant = true;
          setInstantScroll(true);
          jumpPageTo(pageScrollTop() + dir * Math.round(scanStep() * 0.3));
          repeatTimer = setInterval(function () {
            jumpPageTo(pageScrollTop() + dir * Math.round(scanStep() * 0.3));
          }, 90);
        }, 360);
      });
      btn.addEventListener('click', function () {
        if (repeated) { repeated = false; return; }
        glidePageBy(dir * scanStep());
      });
      global.addEventListener('pointerup', releaseHold);
      global.addEventListener('pointercancel', releaseHold);
    }

    bindScrollButton(dom.pageScrollUpBtn, -1);
    bindScrollButton(dom.pageScrollDownBtn, 1);

    var track = dom.pageScrollTrack;
    var thumb = dom.pageScrollThumb;
    var dragId = null;
    var grab = 0;

    function scrollFromPointer(clientY) {
      var rect = track.getBoundingClientRect();
      var trackH = rect.height;
      var thumbH = thumb.offsetHeight;
      var travel = Math.max(1, trackH - thumbH);
      var y = clientY - rect.top - grab;
      var ratio = Math.max(0, Math.min(1, y / travel));
      jumpPageTo(ratio * pageScrollMax());
    }

    track.addEventListener('pointerdown', function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      if (pageScrollMax() <= 0) return;
      event.preventDefault();
      var thumbRect = thumb.getBoundingClientRect();
      if (event.clientY >= thumbRect.top && event.clientY <= thumbRect.bottom) {
        grab = event.clientY - thumbRect.top;
      } else {
        grab = Math.round(thumb.offsetHeight / 2);
      }
      dragId = event.pointerId;
      dom.pageScrollbar.classList.add('dragging');
      setInstantScroll(true);
      try { track.setPointerCapture(event.pointerId); } catch (err) { /* optional */ }
      scrollFromPointer(event.clientY);
    });
    track.addEventListener('pointermove', function (event) {
      if (dragId === null || event.pointerId !== dragId) return;
      event.preventDefault();
      scrollFromPointer(event.clientY);
    });
    function endDrag(event) {
      if (dragId === null) return;
      if (event && event.pointerId !== undefined && event.pointerId !== dragId) return;
      dragId = null;
      dom.pageScrollbar.classList.remove('dragging');
      setInstantScroll(false);
      updatePageScrollbar();
    }
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('lostpointercapture', endDrag);

    track.addEventListener('keydown', function (event) {
      var step = Math.round(scanStep() * 0.3);
      if (event.key === 'ArrowUp') glidePageBy(-step);
      else if (event.key === 'ArrowDown') glidePageBy(step);
      else if (event.key === 'PageUp') glidePageBy(-scanStep());
      else if (event.key === 'PageDown') glidePageBy(scanStep());
      else if (event.key === 'Home') jumpPageTo(0);
      else if (event.key === 'End') jumpPageTo(pageScrollMax());
      else return;
      event.preventDefault();
      event.stopPropagation();
    });

    global.addEventListener('scroll', updatePageScrollbar, { passive: true });
    global.addEventListener('resize', updatePageScrollbar);
    global.addEventListener('orientationchange', function () {
      setTimeout(updatePageScrollbar, 120);
      setTimeout(updatePageScrollbar, 420);
    });
    document.addEventListener('toggle', function () {
      setTimeout(updatePageScrollbar, 30);
    }, true);
    if (global.ResizeObserver) {
      try {
        var observer = new global.ResizeObserver(function () { updatePageScrollbar(); });
        observer.observe(document.body);
      } catch (err) { /* content tracking is optional */ }
    }
    updatePageScrollbar();
    setTimeout(updatePageScrollbar, 80);
    setTimeout(updatePageScrollbar, 700);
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

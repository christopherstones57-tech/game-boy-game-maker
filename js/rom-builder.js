/* GB maker: builds a real 32 KB Game Boy ROM from the shared model. */
(function (global) {
  'use strict';

  var GBM = global.GBM = global.GBM || {};
  var DATA = {
    font_tiles: 0x6000,
    player_tile: 0x6400,
    note_tile: 0x6410,
    hold_table: 0x6420,
    freq_table: 0x6460,
    bass_table: 0x6480,
    melody_table: 0x6488,
    bass_trigger_table: 0x64C8,
    status_title: 0x6508,
    status_play: 0x651C,
    row1_title: 0x6530,
    row1_over: 0x6544,
    row2_over: 0x6558,
    row3_over: 0x656C,
    row4_over: 0x6580,
    controls_row: 0x6594,
    bg_map: 0x65A8,
    dma_routine: 0x69A8,
    row1_level: 0x69B0,
    row1_win: 0x69C4,
    row2_win: 0x69D8,
    world_tiles: 0x69EC,
    actor_tiles: 0x6ACC,
    bg_tiles: 0x6B7C,
    bullet_tile: 0x6D7C,
    tall_hero_tiles: 0x6D8C,
    level_maps: 0x3600,
    level_starts: 0x5B30,
    level_enemies: 0x5B52
  };

  var CODE_LIMIT = 0x3600; // program must end before the level maps start
  var LEVEL_MAP_STRIDE = 560; // 40 x 14 level map bytes, packed per level
  var MAP_SHADOW = 0xC200; // 560 bytes of level map shadow
  var ENEMY_DATA = 0xC440; // 8 enemy records of 5 bytes
  var ENEMY_SLOTS = 8;
  var ENEMY_RECORD = 5; // type, x, y, dir, timer
  var CRUMBLE_FRAMES = 45; // frames a crumble block holds underfoot before breaking
  var ELEV_DATA = 0xC480; // 8 elevator slots in parallel arrays (dir, dist, x, y, offset, sign)
  var ELEV_SLOTS = 8;
  // VRAM addresses for the new world tiles (14 world tiles at 0x83C0, actors at
  // 0x84A0, and the eight 16x16 background blocks at 0x8550).
  var WORLD_TILE_VRAM = 0x83C0;
  var ACTOR_TILE_VRAM = 0x8000 + (GBM.Model.LEVEL_TILE_BASE + GBM.Model.WORLD_TILE_COUNT) * 16;
  var BG_TILE_VRAM = 0x8000 + GBM.Model.BG_TILE_BASE * 16;
  var SPIKE_VRAM_ADDR = 0x8000 + GBM.Model.SPIKE_TILE * 16;
  var BULLET_TILE_VRAM = 0x8000 + GBM.Model.BULLET_TILE * 16;
  var TALL_HERO_VRAM = 0x8000 + GBM.Model.TALL_HERO_TILE_BASE * 16;
  var SPIKE_DOWN_OFFSET = (GBM.Model.SPIKE_DOWN_TILE - GBM.Model.LEVEL_TILE_BASE) * 16;
  var SPIKE_UP_OFFSET = (GBM.Model.SPIKE_TILE - GBM.Model.LEVEL_TILE_BASE) * 16;
  // Battery-backed cartridge save: magic, BCD hundreds/tens/ones, XOR checksum.
  var SRAM_BEST = 0xA000;
  var SRAM_MAGIC = 0xA5;

  var LOGO = [
    0xCE, 0xED, 0x66, 0x66, 0xCC, 0x0D, 0x00, 0x0B,
    0x03, 0x73, 0x00, 0x83, 0x00, 0x0C, 0x00, 0x0D,
    0x00, 0x08, 0x11, 0x1F, 0x88, 0x89, 0x00, 0x0E,
    0xDC, 0xCC, 0x6E, 0xE6, 0xDD, 0xDD, 0xD9, 0x99,
    0xBB, 0xBB, 0x67, 0x63, 0x6E, 0x0E, 0xEC, 0xCC,
    0xDD, 0xDC, 0x99, 0x9F, 0xBB, 0xB9, 0x33, 0x3E
  ];

  // WRAM / HRAM-mapped register addresses used by the SM83 program.
  var V = {
    PLAYER_X: 0xC000,
    SCORE: 0xC001,          // BCD: hundreds, tens, ones
    LIVES: 0xC004,
    SND_STEP: 0xC005,
    SND_TICK: 0xC006,
    SND_ON: 0xC007,
    NOTE_ACTIVE: 0xC008,     // 3 bytes
    NOTE_X: 0xC00B,          // 3 bytes
    NOTE_Y: 0xC00E,          // 3 bytes
    GAME_STATE: 0xC011,
    RAND_SEED: 0xC012,
    SPAWN_TIMER: 0xC013,
    VBLANK_FLAG: 0xC014,
    INPUT: 0xC015,
    BASS_INDEX: 0xC016,
    LEVEL_INDEX: 0xC017,
    MOVE_DELAY: 0xC018,
    PLAYER_Y: 0xC019,
    START_X: 0xC01A,
    START_Y: 0xC01B,
    JUMP_LEFT: 0xC01C,
    VERT_DELAY: 0xC01D,
    PREV_JUMP: 0xC01E,
    ANIM_TICK: 0xC01F,
    ANIM_FRAME: 0xC020,
    SLIDE_DIR: 0xC021,       // 0 none, 1 right, 2 left
    BEST: 0xC022,            // BCD: hundreds, tens, ones (3 bytes)
    MELODY_HOLD: 0xC025,     // 1 while the current pulse 1 note is held
    CRUMBLE_TIMER: 0xC026,   // frames left before a crumble block breaks
    OVER_LO: 0xC027,         // GAME OVER hold timer, low byte (frames)
    OVER_HI: 0xC028,         // GAME OVER hold timer, high byte
    ELEV_TICK: 0xC029,       // frames between elevator steps
    SPIKE_TICK: 0xC02A,      // frame in the 120-frame spike cycle
    EV_SLOT: 0xC02B,         // elevator update scratch: slot index
    EV_DIR: 0xC02C,
    EV_DIST: 0xC02D,
    EV_X: 0xC02E,
    EV_Y: 0xC02F,
    EV_OFF: 0xC030,
    EV_SIGN: 0xC031,
    EV_NX: 0xC032,
    EV_NY: 0xC033,
    EV_MX: 0xC034,           // 0 none, 1 right/down step, 2 left/up step
    EV_MY: 0xC035,
    EV_STEP: 0xC036,         // 1 moving out, 0 returning
    EV_STAND: 0xC037,        // 1 while the hero stands on the elevator
    EV_HX: 0xC038,           // hero carry target
    EV_HY: 0xC039,
    CAM_X: 0xC03A,           // camera left column (0..20), SCX = CAM_X * 8
    COL_X: 0xC03B,           // scratch: world column being streamed
    SPRITE_X: 0xC03C,         // scratch: sprite screen X while rendering
    EV_UNDER: 0xC03D,         // background tile code under the current elevator cell
    EV_TARGET: 0xC03E,        // background tile code under the elevator target cell
    FACING: 0xC03F,           // 1 right, 2 left: the way the hero last walked
    BULLET_X: 0xC040,
    BULLET_Y: 0xC041,
    BULLET_DIR: 0xC042,       // 1 right, 2 left
    BULLET_ON: 0xC043,        // 1 while a shot is in flight
    PREV_SHOOT: 0xC044,       // 1 while B is held, so one press fires once
    BULLET_TICK: 0xC045,      // frames since the shot last moved
    ENEMY_FRAME: 0xC046      // enemy animation, 0 or 1: enemies keep two frames
  };

  function buildRom(options) {
    var model = GBM.Model.makeModel(options);
    var code = new GBM.CodeBuilder(0x150);
    var log = [];
    var checks = { asm: false, header: false, tune: false, sound: false, sprites: false };

    Object.keys(DATA).forEach(function (name) {
      code.setLabel(name, DATA[name]);
    });

    emitProgram(code, model);

    var built = code.finish();
    var codeLength = built.bytes.length;
    if (codeLength === 0) throw new Error('The ROM builder produced no code');
    if (0x150 + codeLength > CODE_LIMIT) {
      throw new Error('Program is too large for the cartridge code area (' + codeLength + ' bytes)');
    }

    // Sound engine presence checks: these are real opcodes we must emit.
    var mustContain = [
      { name: 'sound power NR52', bytes: [0xE0, 0x26] },
      { name: 'master volume NR50', bytes: [0xE0, 0x24] },
      { name: 'panning NR51', bytes: [0xE0, 0x25] },
      { name: 'melody trigger NR14', bytes: [0xE0, 0x14] },
      { name: 'held note NR12', bytes: [0x3E, 0xC4, 0xE0, 0x12] },
      { name: 'bass trigger NR24', bytes: [0xE0, 0x19] },
      { name: 'noise trigger NR44', bytes: [0xE0, 0x23] },
      { name: 'OAM DMA wait in HRAM', bytes: [0xCD, 0x80, 0xFF] }
    ];
    mustContain.forEach(function (check) {
      if (!containsBytes(built.bytes, check.bytes)) {
        throw new Error('Sound engine check failed: missing ' + check.name);
      }
    });

    var rom = new Uint8Array(0x8000); // 32 KB, 0x0000..0x7FFF
    rom.set(built.bytes, 0x150);

    writeData(rom, model);
    writeHeader(rom, model, built.labels);
    patchVectors(rom, built.labels);
    finishChecksums(rom);

    if (!built.labels.VBlankISR) throw new Error('Missing VBlankISR label');
    if (!built.labels.STATISR) throw new Error('Missing STATISR label');
    var tuneSteps = GBM.Model.TUNE_STEPS;
    if (model.melodyTable.length !== tuneSteps) throw new Error('The tune table must be ' + tuneSteps + ' steps');
    if (model.holdTable.length !== tuneSteps) throw new Error('The hold table must be ' + tuneSteps + ' steps');
    if (model.freqTable.length !== 32) throw new Error('The frequency table must hold 16 notes');
    if (model.bassTable.length !== 8) throw new Error('The bass note table must hold 4 notes');
    if (model.bassTriggerTable.length !== tuneSteps) throw new Error('The bass trigger table must hold ' + tuneSteps + ' steps');
    if (!model.levels || model.levels.length !== GBM.Model.LEVEL_COUNT) {
      throw new Error('The ROM needs ' + GBM.Model.LEVEL_COUNT + ' level maps');
    }
    if (model.levelStarts.length !== GBM.Model.LEVEL_COUNT * 2) throw new Error('Each level needs a start position');
    if (model.levelEnemies.length !== GBM.Model.LEVEL_COUNT * 8 * 3) {
      throw new Error('The enemy tables must hold ' + GBM.Model.LEVEL_COUNT + ' levels of 8 slots');
    }
    if (model.worldTiles.length !== GBM.Model.WORLD_TILE_COUNT * 16) {
      throw new Error('The world tile set must hold ' + GBM.Model.WORLD_TILE_COUNT + ' tiles');
    }
    if (model.actorTiles.length !== GBM.Model.ACTOR_TILE_COUNT * 16) {
      throw new Error('The actor tile set must hold ' + GBM.Model.ACTOR_TILE_COUNT + ' frames');
    }
    if (model.tallHeroTiles.length !== GBM.Model.TALL_HERO_TILE_COUNT * 16) {
      throw new Error('The tall hero tile set must hold ' + GBM.Model.TALL_HERO_TILE_COUNT + ' tiles');
    }
    if (model.bgTiles.length !== GBM.Model.BG_TILE_COUNT * 16) {
      throw new Error('The background tile set must hold ' + GBM.Model.BG_TILE_COUNT + ' tiles');
    }
    if (model.fontTiles.length !== 59 * 16) throw new Error('The font tile table is incomplete');
    if (model.playerTileBytes.length !== 16 || model.noteTileBytes.length !== 16) {
      throw new Error('Sprite tiles must be 16 bytes each');
    }
    if (rom[0x100] !== 0x00 || rom[0x101] !== 0xC3 || rom[0x102] !== 0x50 || rom[0x103] !== 0x01) {
      throw new Error('Cartridge entry point is corrupt');
    }
    if (rom[0x40] !== 0xC3) throw new Error('VBlank interrupt vector is missing');
    if (rom[0x14D] !== headerChecksum(rom)) throw new Error('Header checksum mismatch');
    if (rom[0x147] !== 0x03) throw new Error('Cartridge header must select MBC1+RAM+BATTERY');
    if (rom[0x149] !== 0x02) throw new Error('Cartridge header must declare 8 KB RAM');

    checks.asm = true;
    checks.header = true;
    checks.tune = true;
    checks.sound = true;
    checks.sprites = true;

    var bassArmed = 0;
    for (var bi = 0; bi < tuneSteps; bi++) if (model.bassTriggers[bi]) bassArmed++;
    var heldSteps = 0;
    for (var hi = 0; hi < tuneSteps; hi++) if (model.stepHolds[hi]) heldSteps++;
    var bassNames = model.bassNotes.map(function (index) {
      return GBM.Model.BASS_NOTE_NAMES[index] || '?';
    }).join(' > ');
    var levelSummary = model.levels.map(function (level, index) {
      var notes = 0;
      var hazards = 0;
      var starts = 0;
      var exits = 0;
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
    }).join(' | ');
    var stepFrames = Math.max(5, Math.min(12, Math.round(896 / model.bpm)));
    log.push('GBM-1 ROM BUILDER');
    log.push('Title: ' + model.title);
    log.push('Cartridge: MBC1+RAM+BATTERY | 32 KB ROM + 8 KB RAM | DMG');
    log.push('Theme: ' + model.theme.label + ' | BGP 0x' + hex2(model.theme.bgp) + ' | OBP 0x' + hex2(model.theme.obp));
    log.push('Entry point: 0x0100 -> 0x0150');
    log.push('Program: ' + codeLength + ' bytes at 0x0150-0x' + hex4(0x150 + codeLength - 1));
    log.push('Data: 0x3600-0x5CE9 (levels, starts, enemies) + 0x6000-0x7FBD (font, sprites, tune, rows, BG map)');
    log.push('Levels: ' + levelSummary);
    log.push('Tune: ' + tuneSteps + ' steps | ' + model.bpm + ' BPM | ' + stepFrames + ' frames/step | ' + heldSteps + ' held');
    log.push('Bass: ' + bassNames + ' | ' + bassArmed + ' trigger steps');
    log.push('Pace: ' + model.difficulty.label + ' | speed ' + model.speed.label + ' (' + model.moveDelay + ' frames/step) | jump height ' + model.jumpHeight + ' tiles');
    log.push('Shooting: ' + (model.canShoot ? 'B fires one shot at a time, in the direction the hero last walked' : 'off (A jumps only)'));
    log.push('Hero sprite: ' + (model.heroTall ? 'tall 8x16, two sprites, three walk frames; shots leave the hero row' : 'standard 8x8, three walk frames'));
    log.push('Sound: NR52 power, NR50/NR51 mix, pulse 1 melody, pulse 2 bass, noise ch4 SFX');
    var heroBase = GBM.Model.LEVEL_TILE_BASE + GBM.Model.WORLD_TILE_COUNT;
    var enemyBase = heroBase + 3;
    log.push('Tiles: world tiles ' + GBM.Model.LEVEL_TILE_BASE + '-' + (heroBase - 1) +
      ', hero frames ' + heroBase + '-' + (heroBase + 2) +
      ', enemy frames ' + enemyBase + '-' + (enemyBase + 7) +
      ', background blocks ' + GBM.Model.BG_TILE_BASE + '-' + (GBM.Model.BG_TILE_BASE + GBM.Model.BG_TILE_COUNT - 1) +
      ', shot ' + GBM.Model.BULLET_TILE +
      ', tall hero ' + GBM.Model.TALL_HERO_TILE_BASE + '-' + (GBM.Model.TALL_HERO_TILE_BASE + GBM.Model.TALL_HERO_TILE_COUNT - 1) +
      ', OAM shadow at 0xC100');
    log.push('Save: best score in battery-backed SRAM at 0xA000-0xA004 (magic, BCD digits, checksum)');
    log.push('Header checksum: 0x' + hex2(rom[0x14D]));
    log.push('Global checksum: 0x' + hex4(rom[0x14E] * 256 + rom[0x14F]));
    log.push('All checks passed. ROM READY.');

    return {
      rom: rom,
      filename: model.fileName,
      model: model,
      log: log.join('\n'),
      checks: checks,
      codeLength: codeLength,
      labels: built.labels
    };
  }

  function emitProgram(code, model) {
    var R = GBM.CodeBuilder.REG;
    var stepFrames = Math.max(5, Math.min(12, Math.round(896 / model.bpm)));
    var moveDelay = model.moveDelay;
    // Actor tiles start right after the world tiles (solid..spikes up).
    var actorBase = GBM.Model.LEVEL_TILE_BASE + GBM.Model.WORLD_TILE_COUNT; // 74
    var heroFrames = 3; // the hero walks through A, B and C
    var enemySharedBase = actorBase + heroFrames; // shared walker/flyer/chaser frame A
    var enemyTypeOffset = actorBase - 3; // bouncer/sprinter/hunter: type*2 + this

    function ldA(value) { code.ld_r_n(R.A, value); }
    function sta(addr) { code.ld_nn_a(addr); }
    function lda(addr) { code.ld_a_nn(addr); }
    function copyBlock(srcLabel, dest, count) {
      code.ld_hl_nn(srcLabel);
      code.ld_de_nn(dest);
      code.ld_bc_nn(count);
      code.call('CopyBytes');
    }
    function fillZero(addr, count) {
      code.ld_hl_nn(addr);
      code.ld_bc_nn(count);
      code.call('FillZero');
    }

    // ------------------------------------------------------------------
    // Boot / cartridge entry
    // ------------------------------------------------------------------
    code.label('Start');
    code.di();
    code.ld_sp_nn(0xDFF0);

    // Enable battery-backed cartridge RAM (MBC1) and select RAM bank 0.
    ldA(0x0A);
    code.ld_nn_a(0x0000);
    code.xor_r(R.A);
    code.ld_nn_a(0x4000);

    // Wait for VBlank before switching the LCD off.
    code.label('WaitForVBlank');
    code.ldh_a_n(0x44);
    code.cp_n(144);
    code.jr('WaitForVBlank', 'c');
    code.xor_r(R.A);
    code.ldh_n_a(0x40); // LCDC = 0 (LCD off)

    // Clear all 8 KB of VRAM.
    code.ld_hl_nn(0x8000);
    code.ld_bc_nn(0x2000);
    code.label('ClearVram');
    code.xor_r(R.A);
    code.ld_hlplus_a();
    code.dec_bc();
    code.ld_r_r(R.A, R.B);
    code.or_r(R.C);
    code.jr('ClearVram', 'nz');

    // Copy the font, background map, sprite patterns and HRAM DMA routine.
    copyBlock('font_tiles', 0x8010, 59 * 16);
    copyBlock('bg_map', 0x9800, 1024);
    copyBlock('world_tiles', WORLD_TILE_VRAM, GBM.Model.WORLD_TILE_COUNT * 16);
    copyBlock('actor_tiles', ACTOR_TILE_VRAM, GBM.Model.ACTOR_TILE_COUNT * 16);
    copyBlock('bg_tiles', BG_TILE_VRAM, GBM.Model.BG_TILE_COUNT * 16);
    copyBlock('bullet_tile', BULLET_TILE_VRAM, 16);
    copyBlock('tall_hero_tiles', TALL_HERO_VRAM, GBM.Model.TALL_HERO_TILE_COUNT * 16);
    copyBlock('dma_routine', 0xFF80, 8);

    // Clear shadow OAM and OAM itself while the LCD is off.
    fillZero(0xC100, 0xA0);
    fillZero(0xFE00, 0xA0);

    // Sound is on at boot: the title screen has its own looping tune.
    code.call('SoundInit');

    // Palette and scroll registers.
    ldA(model.theme.bgp);
    code.ldh_n_a(0x47);
    ldA(model.theme.obp);
    code.ldh_n_a(0x48);
    code.ldh_n_a(0x49);
    code.xor_r(R.A);
    code.ldh_n_a(0x42); // SCX
    code.ldh_n_a(0x43); // SCY

    // Initial game state: title, hidden sprites, score 000, lives 3, sound on.
    code.xor_r(R.A);
    [
      V.SCORE, V.SCORE + 1, V.SCORE + 2,
      V.SND_TICK, V.SND_ON, V.GAME_STATE, V.VBLANK_FLAG, V.INPUT,
      V.NOTE_ACTIVE, V.NOTE_ACTIVE + 1, V.NOTE_ACTIVE + 2,
      V.NOTE_X, V.NOTE_X + 1, V.NOTE_X + 2,
      V.NOTE_Y, V.NOTE_Y + 1, V.NOTE_Y + 2,
      V.BASS_INDEX, V.LEVEL_INDEX, V.MOVE_DELAY, V.PLAYER_Y,
      V.START_X, V.START_Y, V.JUMP_LEFT, V.VERT_DELAY,
      V.PREV_JUMP, V.ANIM_TICK, V.ANIM_FRAME, V.SLIDE_DIR, V.MELODY_HOLD, V.CRUMBLE_TIMER,
      V.OVER_LO, V.OVER_HI, V.BULLET_ON, V.BULLET_TICK, V.PREV_SHOOT, V.ENEMY_FRAME
    ].forEach(function (addr) { sta(addr); });

    ldA(3);
    sta(V.LIVES);
    ldA(0x3F);
    sta(V.RAND_SEED);
    ldA(0xFF); // first SoundStep increment wraps to step 0
    sta(V.SND_STEP);
    ldA(1);
    sta(V.SND_ON);

    // Load the saved best score from SRAM and show it on the title screen.
    code.call('LoadBestScore');
    code.call('ShowTitleBest');

    // Enable VBlank interrupt, then switch the LCD on.
    code.xor_r(R.A);
    code.ldh_n_a(0x0F); // IF = 0
    ldA(0x01);
    code.ldh_n_a(0xFF); // IE = VBlank
    code.ei();
    ldA(0x93); // LCD on, unsigned tiles at 0x8000, BG map 0x9800, 8x8 sprites
    code.ldh_n_a(0x40);

    // ------------------------------------------------------------------
    // Main loop: one iteration per VBlank.
    // ------------------------------------------------------------------
    code.label('MainLoop');
    code.halt();
    code.nop();
    lda(V.VBLANK_FLAG);
    code.and_r(R.A);
    code.jp('MainLoop', 'z');
    code.xor_r(R.A);
    sta(V.VBLANK_FLAG);
    code.call('GameUpdate');
    code.jp('MainLoop');

    // ------------------------------------------------------------------
    // VBlank: OAM DMA + sound tick + game tick flag.
    // ------------------------------------------------------------------
    code.label('VBlankISR');
    code.push_af();
    code.push_bc();
    code.push_de();
    code.push_hl();
    ldA(0xC1); // OAM shadow is at 0xC100
    code.call_nn(0xFF80); // wait for OAM DMA, then return
    code.xor_r(R.A);
    code.ldh_n_a(0x4A); // WY = 0: show the HUD strip at the top of the next frame
    code.call('SoundUpdate');
    ldA(1);
    sta(V.VBLANK_FLAG);
    code.pop_hl();
    code.pop_de();
    code.pop_bc();
    code.pop_af();
    code.reti();

    // ------------------------------------------------------------------
    // Input + state dispatch
    // ------------------------------------------------------------------
    code.label('ReadJoypad');
    ldA(0x20); // select direction keys
    code.ldh_n_a(0x00);
    code.ldh_a_n(0x00);
    code.ldh_a_n(0x00);
    code.cpl();
    code.and_n(0x0F);
    code.ld_r_r(R.B, R.A); // B = D-pad nibble
    ldA(0x10); // select action buttons
    code.ldh_n_a(0x00);
    code.ldh_a_n(0x00);
    code.ldh_a_n(0x00);
    code.cpl();
    code.and_n(0x0F);
    code.swap_a(); // action buttons -> high nibble
    code.or_r(R.B);
    sta(V.INPUT);
    code.ret();

    code.label('GameUpdate');
    code.call('ReadJoypad');
    lda(V.GAME_STATE);
    code.cp_n(0);
    code.jp('UpdateTitle', 'z');
    code.cp_n(1);
    code.jp('UpdatePlaying', 'z');
    code.cp_n(2);
    code.jp('UpdateWin', 'z');
    code.call('GameOverState');
    code.jp('UpdateRender');
    code.label('UpdateTitle');
    code.call('TitleState');
    code.jp('UpdateRender');
    code.label('UpdatePlaying');
    code.call('PlayingState');
    code.label('UpdateRender');
    lda(V.GAME_STATE);
    code.cp_n(1);
    code.call('UpdateCamera', 'z'); // scroll the wide level while playing
    code.call('RenderSprites');
    code.ret();
    code.label('UpdateWin');
    code.call('WinState');
    code.jp('UpdateRender');

    code.label('TitleState');
    lda(V.INPUT);
    code.and_n(0x90); // A or Start
    code.ret('z');
    code.call('StartGame');
    code.ret();

    // GAME COMPLETE screen: press A or Start to play again.
    code.label('WinState');
    lda(V.INPUT);
    code.and_n(0x90); // A or Start
    code.ret('z');
    code.call('StartGame');
    code.ret();

    // GAME OVER screen: stays up for 5 seconds (300 frames), then the title returns.
    code.label('GameOverState');
    lda(V.OVER_LO);
    code.and_r(R.A);
    code.jp('GameOverBorrow', 'z');
    code.dec_a();
    sta(V.OVER_LO);
    code.ret();
    code.label('GameOverBorrow');
    lda(V.OVER_HI);
    code.and_r(R.A);
    code.jp('GameOverDone', 'z');
    code.dec_a();
    sta(V.OVER_HI);
    ldA(255);
    sta(V.OVER_LO);
    code.ret();
    code.label('GameOverDone');
    code.call('ReturnToTitle');
    code.ret();

    // ------------------------------------------------------------------
    // New game
    // ------------------------------------------------------------------
    code.label('StartGame');
    ldA(1);
    sta(V.GAME_STATE);
    code.xor_r(R.A);
    sta(V.SCORE);
    sta(V.SCORE + 1);
    sta(V.SCORE + 2);
    sta(V.NOTE_ACTIVE);
    sta(V.NOTE_ACTIVE + 1);
    sta(V.NOTE_ACTIVE + 2);
    sta(V.SND_TICK);
    sta(V.LEVEL_INDEX);
    sta(V.MOVE_DELAY);
    sta(V.BASS_INDEX);
    sta(V.JUMP_LEFT);
    sta(V.VERT_DELAY);
    sta(V.PREV_JUMP);
    sta(V.ANIM_TICK);
    sta(V.ANIM_FRAME);
    sta(V.ENEMY_FRAME);
    sta(V.SLIDE_DIR);
    sta(V.MELODY_HOLD);
    sta(V.CRUMBLE_TIMER);
    sta(V.OVER_LO);
    sta(V.OVER_HI);
    ldA(1);
    sta(V.FACING); // the hero starts out facing right
    ldA(3);
    sta(V.LIVES);
    ldA(0xFF);
    sta(V.SND_STEP);
    ldA(1);
    sta(V.SND_ON);
    code.call('LoadLevel');
    code.call('SfxStart');
    code.ret();

    // ------------------------------------------------------------------
    // Playing: tile-hop platformer.
    // ------------------------------------------------------------------
    code.label('PlayingState');
    // Animated spikes and elevators tick once per frame; both stop playing
    // (carry set) when they hurt the hero or reach the exit.
    code.call('TickSpikes');
    code.ret('c');
    code.call('TickElevators');
    code.ret('c');
    if (model.canShoot) {
      // B fires a shot; the check runs before anything moves so the shot
      // leaves from the cell the hero is standing in this frame.
      code.call('ShootInput');
    }

    lda(V.ANIM_TICK);
    code.inc_a();
    code.cp_n(16);
    code.jp('AnimTickLess', 'c');
    code.xor_r(R.A);
    sta(V.ANIM_TICK);
    // The hero cycles A, B, C; enemies keep their two frames.
    lda(V.ANIM_FRAME);
    code.inc_a();
    code.cp_n(3);
    code.jp('AnimFrameSave', 'c');
    code.xor_r(R.A);
    code.label('AnimFrameSave');
    sta(V.ANIM_FRAME);
    lda(V.ENEMY_FRAME);
    code.xor_n(1);
    sta(V.ENEMY_FRAME);
    code.jp('AnimTickDone');
    code.label('AnimTickLess');
    sta(V.ANIM_TICK);
    code.label('AnimTickDone');

    // Jump on a fresh A press while grounded.
    lda(V.INPUT);
    code.and_n(0x10);
    code.jp('JumpNotPressed', 'z');
    lda(V.PREV_JUMP);
    code.and_r(R.A);
    code.jp('JumpEdgeHandled', 'nz');
    code.call('IsSupportBelow');
    code.jp('JumpEdgeHandled', 'nc');
    ldA(model.jumpHeight);
    sta(V.JUMP_LEFT);
    code.xor_r(R.A);
    sta(V.VERT_DELAY);
    sta(V.SLIDE_DIR);
    sta(V.CRUMBLE_TIMER);
    code.label('JumpEdgeHandled');
    ldA(1);
    sta(V.PREV_JUMP);
    code.jp('JumpDone');
    code.label('JumpNotPressed');
    code.xor_r(R.A);
    sta(V.PREV_JUMP);
    code.label('JumpDone');

    // Horizontal steps.
    lda(V.MOVE_DELAY);
    code.and_r(R.A);
    code.jp('HoriBusy', 'nz');
    // Ready to step: look at the block under the hero.
    code.call('BelowHero');
    code.ld_r_r(R.B, R.A); // B = tile below
    code.cp_n(11); // ice
    code.jp('HoriNotIce', 'nz');
    lda(V.INPUT);
    code.and_n(0x01);
    code.jp('HoriIceLeft', 'z');
    ldA(1);
    sta(V.SLIDE_DIR);
    code.jp('HoriChoose');
    code.label('HoriIceLeft');
    lda(V.INPUT);
    code.and_n(0x02);
    code.jp('HoriChoose', 'z');
    ldA(2);
    sta(V.SLIDE_DIR);
    code.jp('HoriChoose');
    code.label('HoriNotIce');
    code.xor_r(R.A);
    sta(V.SLIDE_DIR);
    code.label('HoriChoose');
    lda(V.INPUT);
    code.and_n(0x01);
    code.jp('HoriRight', 'nz');
    lda(V.INPUT);
    code.and_n(0x02);
    code.jp('HoriLeft', 'nz');
    // No direction held: slide one extra tile on ice, or ride a belt.
    lda(V.SLIDE_DIR);
    code.cp_n(1);
    code.jp('HoriSlideRight', 'z');
    code.cp_n(2);
    code.jp('HoriSlideLeft', 'z');
    code.ld_a_b();
    code.cp_n(13); // belt right
    code.jp('HoriRight', 'z');
    code.cp_n(14); // belt left
    code.jp('HoriLeft', 'z');
    code.jp('HoriDone');

    code.label('HoriSlideRight');
    code.xor_r(R.A);
    sta(V.SLIDE_DIR);
    code.jp('HoriRight');

    code.label('HoriSlideLeft');
    code.xor_r(R.A);
    sta(V.SLIDE_DIR);
    code.jp('HoriLeft');

    code.label('HoriBusy');
    code.dec_a();
    sta(V.MOVE_DELAY);
    code.jp('HoriDone');

    code.label('HoriRight');
    lda(V.PLAYER_X);
    code.cp_n(GBM.Model.LEVEL_WIDTH - 1);
    code.jp('HoriBlocked', 'z');
    code.inc_a();
    code.ld_c_a();
    lda(V.PLAYER_Y);
    code.ld_b_a();
    code.call('GetMapTile');
    code.call('IsSolidCode');
    code.jp('HoriBlocked', 'c');
    lda(V.PLAYER_X);
    code.inc_a();
    sta(V.PLAYER_X);
    if (model.canShoot) {
      ldA(1);
      sta(V.FACING); // shooting follows the last step
    }
    code.call('BelowHero');
    code.cp_n(11);
    code.jp('HoriRightMoved', 'nz');
    ldA(1);
    sta(V.SLIDE_DIR);
    code.label('HoriRightMoved');
    code.jp('HoriMoved');

    code.label('HoriLeft');
    lda(V.PLAYER_X);
    code.and_r(R.A);
    code.jp('HoriBlocked', 'z');
    code.dec_a();
    code.ld_c_a();
    lda(V.PLAYER_Y);
    code.ld_b_a();
    code.call('GetMapTile');
    code.call('IsSolidCode');
    code.jp('HoriBlocked', 'c');
    lda(V.PLAYER_X);
    code.dec_a();
    sta(V.PLAYER_X);
    if (model.canShoot) {
      ldA(2);
      sta(V.FACING);
    }
    code.call('BelowHero');
    code.cp_n(11);
    code.jp('HoriLeftMoved', 'nz');
    ldA(2);
    sta(V.SLIDE_DIR);
    code.label('HoriLeftMoved');
    code.jp('HoriMoved');

    code.label('HoriBlocked');
    ldA(moveDelay);
    sta(V.MOVE_DELAY);
    code.jp('HoriDone');

    code.label('HoriMoved');
    ldA(moveDelay);
    sta(V.MOVE_DELAY);
    lda(V.PLAYER_Y);
    code.ld_b_a();
    lda(V.PLAYER_X);
    code.ld_c_a();
    code.call('TouchHeroTile');
    code.ret('c');

    code.label('HoriDone');

    // Jump or gravity steps.
    lda(V.VERT_DELAY);
    code.and_r(R.A);
    code.jp('VertProcess', 'z');
    code.dec_a();
    sta(V.VERT_DELAY);
    code.jp('VertDone');

    code.label('VertProcess');
    lda(V.JUMP_LEFT);
    code.and_r(R.A);
    code.jp('VertGravity', 'z');

    lda(V.PLAYER_Y);
    code.and_r(R.A);
    code.jp('JumpBlocked', 'z');
    lda(V.PLAYER_Y);
    code.dec_a();
    code.ld_b_a();
    lda(V.PLAYER_X);
    code.ld_c_a();
    code.call('GetMapTile');
    code.call('IsSolidCode');
    code.jp('JumpBlocked', 'c');
    lda(V.PLAYER_Y);
    code.dec_a();
    sta(V.PLAYER_Y);
    lda(V.JUMP_LEFT);
    code.dec_a();
    sta(V.JUMP_LEFT);
    ldA(3);
    sta(V.VERT_DELAY);
    lda(V.PLAYER_Y);
    code.ld_b_a();
    lda(V.PLAYER_X);
    code.ld_c_a();
    code.call('TouchHeroTile');
    code.ret('c');
    code.jp('VertDone');

    code.label('JumpBlocked');
    code.xor_r(R.A);
    sta(V.JUMP_LEFT);
    ldA(3);
    sta(V.VERT_DELAY);
    code.jp('VertDone');

    code.label('VertGravity');
    code.call('CheckCrumbleBelow');
    code.call('IsSupportBelow');
    code.jp('VertSupported', 'c');
    lda(V.PLAYER_Y);
    code.cp_n(GBM.Model.LEVEL_HEIGHT - 1);
    code.jp('VertDone', 'nc');
    lda(V.PLAYER_Y);
    code.inc_a();
    sta(V.PLAYER_Y);
    ldA(3);
    sta(V.VERT_DELAY);
    lda(V.PLAYER_Y);
    code.ld_b_a();
    lda(V.PLAYER_X);
    code.ld_c_a();
    code.call('TouchHeroTile');
    code.ret('c');
    code.jp('VertDone');

    code.label('VertSupported');
    lda(V.PLAYER_Y);
    code.inc_a();
    code.ld_b_a();
    lda(V.PLAYER_X);
    code.ld_c_a();
    code.call('GetMapTile');
    code.cp_n(3);
    code.jp('VertDone', 'nz');
    ldA(model.bounceHeight); // bouncy block launches the hero three times higher
    sta(V.JUMP_LEFT);
    code.xor_r(R.A);
    sta(V.VERT_DELAY);

    code.label('VertDone');
    code.call('UpdateEnemies');
    if (model.canShoot) {
      // The shot moves after the enemies, so it can catch one that just moved.
      code.call('UpdateBullet');
    }
    code.ret();

    // ------------------------------------------------------------------
    // Hero tile effects.
    // ------------------------------------------------------------------
    code.label('TouchHeroTile');
    code.call('GetMapTile');
    code.cp_n(4); // note
    code.jp('TouchNote', 'z');
    code.cp_n(5); // hazard
    code.jp('TouchHazard', 'z');
    code.cp_n(6); // exit
    code.jp('TouchExit', 'z');
    code.cp_n(15); // game complete
    code.jp('TouchComplete', 'z');
    code.cp_n(GBM.Model.SPIKE_CODE); // animated spikes
    code.jp('TouchSpike', 'z');
    code.and_r(R.A);
    code.ret();

    code.label('TouchSpike');
    lda(V.SPIKE_TICK);
    code.cp_n(GBM.Model.SPIKE_UP_AT);
    code.jp('TouchSpikeSafe', 'c'); // retracted: the hero can walk through
    code.call('HurtHero');
    code.scf();
    code.ret();
    code.label('TouchSpikeSafe');
    code.and_r(R.A);
    code.ret();

    code.label('TouchNote');
    code.xor_r(R.A);
    code.ld_hl_a();
    code.call('ClearVramTile');
    code.call('ScoreUp');
    code.call('UpdateScoreDigits');
    code.call('SfxCatch');
    code.and_r(R.A);
    code.ret();

    code.label('TouchHazard');
    code.call('HurtHero');
    code.scf();
    code.ret();

    code.label('TouchExit');
    code.call('AdvanceLevel');
    code.scf();
    code.ret();

    code.label('TouchComplete');
    code.call('WinGame');
    code.scf();
    code.ret();

    code.label('HurtHero');
    code.call('LoseLife');
    lda(V.GAME_STATE);
    code.cp_n(1);
    code.ret('nz');
    lda(V.START_X);
    sta(V.PLAYER_X);
    lda(V.START_Y);
    sta(V.PLAYER_Y);
    code.xor_r(R.A);
    sta(V.JUMP_LEFT);
    sta(V.VERT_DELAY);
    sta(V.MOVE_DELAY);
    sta(V.PREV_JUMP);
    sta(V.SLIDE_DIR);
    sta(V.CRUMBLE_TIMER);
    sta(V.BULLET_ON); // the shot in flight is lost with the respawn
    code.call('ResetCamera');
    code.ret();

    // ------------------------------------------------------------------
    // Tile classification helpers.
    // ------------------------------------------------------------------
    // A = tile code directly below the hero (0 outside the map).
    code.label('BelowHero');
    lda(V.PLAYER_Y);
    code.inc_a();
    code.cp_n(GBM.Model.LEVEL_HEIGHT);
    code.jp('BelowHeroNone', 'nc');
    code.ld_b_a();
    lda(V.PLAYER_X);
    code.ld_c_a();
    code.call('GetMapTile');
    code.ret();
    code.label('BelowHeroNone');
    code.xor_r(R.A);
    code.ret();

    // Crumble blocks (12) hold for a moment after the hero stands on them, then break.
    code.label('CheckCrumbleBelow');
    lda(V.PLAYER_Y);
    code.inc_a();
    code.cp_n(GBM.Model.LEVEL_HEIGHT);
    code.jp('CrumbleReset', 'nc');
    code.ld_b_a();
    lda(V.PLAYER_X);
    code.ld_c_a();
    code.call('GetMapTile');
    code.cp_n(12);
    code.jp('CrumbleReset', 'nz');
    lda(V.CRUMBLE_TIMER);
    code.and_r(R.A);
    code.jp('CrumbleStart', 'z');
    code.dec_a();
    sta(V.CRUMBLE_TIMER);
    code.ret('nz');
    // HL still points at the shadow cell from GetMapTile.
    code.xor_r(R.A);
    code.ld_hl_a();
    code.call('ClearVramTile');
    code.ret();

    code.label('CrumbleStart');
    ldA(CRUMBLE_FRAMES);
    sta(V.CRUMBLE_TIMER);
    code.ret();

    code.label('CrumbleReset');
    code.xor_r(R.A);
    sta(V.CRUMBLE_TIMER);
    code.ret();

    code.label('IsSupportBelow');
    lda(V.PLAYER_Y);
    code.inc_a();
    code.cp_n(GBM.Model.LEVEL_HEIGHT);
    code.jp('NoSupport', 'nc');
    code.ld_b_a();
    lda(V.PLAYER_X);
    code.ld_c_a();
    code.call('GetMapTile');
    code.jp('IsSupportCode');

    code.label('NoSupport');
    code.and_r(R.A);
    code.ret();

    code.label('IsSupportCode');
    code.cp_n(1);
    code.jp('SupportYes', 'z');
    code.cp_n(2);
    code.jp('SupportYes', 'z');
    code.cp_n(3);
    code.jp('SupportYes', 'z');
    code.cp_n(11);
    code.jp('SupportNo', 'c');
    code.cp_n(15);
    code.jp('SupportYes', 'c');
    code.cp_n(GBM.Model.ELEVATOR_CODE_BASE);
    code.jp('SupportNo', 'c');
    code.cp_n(GBM.Model.SPIKE_CODE);
    code.jp('SupportYes', 'c'); // elevator blocks carry the hero
    code.label('SupportNo');
    code.and_r(R.A);
    code.ret();
    code.label('SupportYes');
    code.scf();
    code.ret();

    code.label('IsSolidCode');
    code.cp_n(1);
    code.jp('SolidYes', 'z');
    code.cp_n(3);
    code.jp('SolidYes', 'z');
    code.cp_n(11);
    code.jp('SolidNo', 'c');
    code.cp_n(15);
    code.jp('SolidYes', 'c');
    code.cp_n(GBM.Model.ELEVATOR_CODE_BASE);
    code.jp('SolidNo', 'c');
    code.cp_n(GBM.Model.SPIKE_CODE);
    code.jp('SolidYes', 'c'); // elevator blocks are solid
    code.label('SolidNo');
    code.and_r(R.A);
    code.ret();
    code.label('SolidYes');
    code.scf();
    code.ret();

    // Carry set when (B = row, C = column) is a solid block or off the map.
    // B and C are preserved, so callers can reuse the candidate cell.
    code.label('IsWallAtBC');
    code.ld_a_b();
    code.cp_n(GBM.Model.LEVEL_HEIGHT);
    code.jp('IsWallYes', 'nc');
    code.ld_a_c();
    code.cp_n(GBM.Model.LEVEL_WIDTH);
    code.jp('IsWallYes', 'nc');
    code.call('GetMapTile');
    code.call('IsSolidCode');
    code.ret();
    code.label('IsWallYes');
    code.scf();
    code.ret();

    // ------------------------------------------------------------------
    // Shooting (only when the maker turns the fire button on): one shot in
    // flight at a time, fired in the direction the hero last walked.
    // ------------------------------------------------------------------
    if (model.canShoot) {
      code.label('ShootInput');
      lda(V.INPUT);
      code.and_n(0x20); // B
      code.jp('ShootReleased', 'z');
      lda(V.PREV_SHOOT);
      code.and_r(R.A);
      code.jp('ShootDone', 'nz'); // still held: one press, one shot
      ldA(1);
      sta(V.PREV_SHOOT);
      lda(V.BULLET_ON);
      code.and_r(R.A);
      code.jp('ShootDone', 'nz'); // a shot is already in flight

      // Spawn one tile ahead of the hero, if that cell is free.
      lda(V.PLAYER_X);
      code.ld_r_r(R.B, R.A);
      lda(V.FACING);
      code.cp_n(2);
      code.jp('ShootSpawnLeft', 'z');
      code.ld_a_b();
      code.inc_a();
      code.jp('ShootSpawnX');
      code.label('ShootSpawnLeft');
      code.ld_a_b();
      code.dec_a();
      code.label('ShootSpawnX');
      code.ld_r_r(R.C, R.A); // C = spawn column (may wrap past the edges)
      lda(V.PLAYER_Y);
      code.ld_r_r(R.B, R.A);
      // Out of the level at either end: nothing to shoot at, and no blip.
      code.ld_a_c();
      code.cp_n(GBM.Model.LEVEL_WIDTH);
      code.ret('nc');
      code.ld_r_r(R.C, R.A);
      code.call('IsWallAtBC');
      code.jp('ShootIntoWall', 'c');
      code.call('SfxShoot');
      // Point blank: an enemy in the spawn cell takes the hit and no shot travels.
      code.call('HitEnemyAtBC');
      code.ret('c');
      code.ld_a_c();
      sta(V.BULLET_X);
      lda(V.PLAYER_Y);
      sta(V.BULLET_Y);
      lda(V.FACING);
      sta(V.BULLET_DIR);
      code.xor_r(R.A);
      sta(V.BULLET_TICK);
      ldA(1);
      sta(V.BULLET_ON);
      code.ret();

      // Firing into a solid block still fires: the shot appears on the block
      // for a frame and then dies there, so B always answers.
      code.label('ShootIntoWall');
      code.call('SfxShoot');
      code.ld_a_c();
      sta(V.BULLET_X);
      lda(V.PLAYER_Y);
      sta(V.BULLET_Y);
      lda(V.FACING);
      sta(V.BULLET_DIR);
      code.xor_r(R.A);
      sta(V.BULLET_TICK);
      ldA(1);
      sta(V.BULLET_ON);
      code.ret();

      code.label('ShootReleased');
      code.xor_r(R.A);
      sta(V.PREV_SHOOT);
      code.label('ShootDone');
      code.ret();

      // Move the shot one tile every other frame; walls and enemies stop it.
      code.label('UpdateBullet');
      lda(V.BULLET_ON);
      code.and_r(R.A);
      code.ret('z');
      lda(V.BULLET_TICK);
      code.inc_a();
      sta(V.BULLET_TICK);
      code.and_n(1);
      code.ret('nz');
      // Still on a solid block (fired right against a wall): stop on the block.
      lda(V.BULLET_Y);
      code.ld_r_r(R.B, R.A);
      lda(V.BULLET_X);
      code.ld_r_r(R.C, R.A);
      code.call('IsWallAtBC');
      code.jp('BulletStop', 'c');
      lda(V.BULLET_DIR);
      code.cp_n(2);
      code.jp('BulletStepLeft', 'z');
      lda(V.BULLET_X);
      code.inc_a();
      code.jp('BulletStepX');
      code.label('BulletStepLeft');
      lda(V.BULLET_X);
      code.dec_a();
      code.label('BulletStepX');
      code.ld_r_r(R.C, R.A);
      lda(V.BULLET_Y);
      code.ld_r_r(R.B, R.A);
      code.call('IsWallAtBC');
      code.jp('BulletStop', 'c');
      code.call('HitEnemyAtBC'); // carry set when the shot killed an enemy
      code.jp('BulletStop', 'c');
      code.ld_a_c(); // IsWallAtBC and HitEnemyAtBC keep B and C
      sta(V.BULLET_X);
      code.ret();

      code.label('BulletStop');
      code.xor_r(R.A);
      sta(V.BULLET_ON);
      code.ret();

      // Carry set when an enemy stands at (B = row, C = column); that enemy's
      // record is cleared so the sprite and its movement stop.
      code.label('HitEnemyAtBC');
      code.ld_hl_nn(ENEMY_DATA);
      code.ld_r_n(R.D, ENEMY_SLOTS);
      code.label('BulletScanLoop');
      code.ld_a_hl(); // type
      code.and_r(R.A);
      code.jp('BulletScanEmpty', 'z');
      code.inc_hl_pair(); // -> x
      code.ld_a_hl();
      code.cp_r(R.C);
      code.jp('BulletScanNotX', 'nz');
      code.inc_hl_pair(); // -> y
      code.ld_a_hl();
      code.cp_r(R.B);
      code.jp('BulletScanNotY', 'nz');
      code.dec_hl_pair();
      code.dec_hl_pair(); // -> type
      code.ld_hl_n(0);
      code.scf();
      code.ret();
      code.label('BulletScanNotY'); // HL at y: three bytes to the next record
      code.inc_hl_pair();
      code.inc_hl_pair();
      code.inc_hl_pair();
      code.jp('BulletScanNext');
      code.label('BulletScanNotX'); // HL at x: four bytes to the next record
      code.inc_hl_pair();
      code.inc_hl_pair();
      code.inc_hl_pair();
      code.inc_hl_pair();
      code.jp('BulletScanNext');
      code.label('BulletScanEmpty'); // HL at type: five bytes to the next record
      code.inc_hl_pair();
      code.inc_hl_pair();
      code.inc_hl_pair();
      code.inc_hl_pair();
      code.inc_hl_pair();
      code.label('BulletScanNext');
      code.dec_r(R.D);
      code.jp('BulletScanLoop', 'nz');
      code.and_r(R.A); // carry clear: nothing hit
      code.ret();

      // A short tick on the noise channel, like the other sound effects.
      code.label('SfxShoot');
      ldA(0x15);
      code.ldh_n_a(0x22); // NR43: bright noise clock
      ldA(0x81); // volume 8, decay pace 1
      code.ldh_n_a(0x21); // NR42 envelope
      ldA(0x80);
      code.ldh_n_a(0x23); // NR44 trigger
      code.ret();
    }

    // ------------------------------------------------------------------
    // Enemies: 8 records of [type, x, y, dir, timer] at ENEMY_DATA.
    // ------------------------------------------------------------------
    code.label('UpdateEnemies');
    for (var es = 0; es < ENEMY_SLOTS; es++) {
      var eb = ENEMY_DATA + es * ENEMY_RECORD;
      var skip = 'EnemySkip' + es;
      var walker = 'EnemyWalker' + es;
      var flyer = 'EnemyFlyer' + es;
      var chaser = 'EnemyChaser' + es;
      var bouncer = 'EnemyBouncer' + es;
      var sprinter = 'EnemySprinter' + es;
      var hunter = 'EnemyHunter' + es;
      lda(eb); // type
      code.and_r(R.A);
      code.jp(skip, 'z');
      lda(eb + 4);
      code.inc_a();
      sta(eb + 4);
      code.cp_n(16);
      code.jp(skip, 'c');
      code.xor_r(R.A);
      sta(eb + 4);
      lda(eb);
      code.cp_n(1);
      code.jp(walker, 'z');
      code.cp_n(2);
      code.jp(flyer, 'z');
      code.cp_n(3);
      code.jp(chaser, 'z');
      code.cp_n(4);
      code.jp(bouncer, 'z');
      code.cp_n(5);
      code.jp(sprinter, 'z');

      // Hunter: move one tile up or down toward the hero, bouncing off walls.
      code.label(hunter);
      lda(V.PLAYER_Y);
      code.ld_r_r(R.B, R.A);
      lda(eb + 2);
      code.cp_r(R.B);
      code.jp(skip, 'z');
      code.jp('EnemyHunterDown' + es, 'c');
      // Hero is above: try one tile up.
      lda(eb + 2);
      code.dec_a();
      code.ld_r_r(R.B, R.A);
      lda(eb + 1);
      code.ld_r_r(R.C, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemyHunterBounceDown' + es, 'c');
      lda(eb + 2);
      code.dec_a();
      sta(eb + 2);
      code.xor_r(R.A);
      sta(eb + 3);
      code.jp(skip);
      code.label('EnemyHunterBounceDown' + es);
      lda(eb + 2);
      code.inc_a();
      code.ld_r_r(R.B, R.A);
      lda(eb + 1);
      code.ld_r_r(R.C, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemyHunterBounceDownStay' + es, 'c');
      lda(eb + 2);
      code.inc_a();
      sta(eb + 2);
      code.label('EnemyHunterBounceDownStay' + es);
      ldA(1);
      sta(eb + 3);
      code.jp(skip);
      // Hero is below: try one tile down.
      code.label('EnemyHunterDown' + es);
      lda(eb + 2);
      code.inc_a();
      code.ld_r_r(R.B, R.A);
      lda(eb + 1);
      code.ld_r_r(R.C, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemyHunterBounceUp' + es, 'c');
      lda(eb + 2);
      code.inc_a();
      sta(eb + 2);
      ldA(1);
      sta(eb + 3);
      code.jp(skip);
      code.label('EnemyHunterBounceUp' + es);
      lda(eb + 2);
      code.dec_a();
      code.ld_r_r(R.B, R.A);
      lda(eb + 1);
      code.ld_r_r(R.C, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemyHunterBounceUpStay' + es, 'c');
      lda(eb + 2);
      code.dec_a();
      sta(eb + 2);
      code.label('EnemyHunterBounceUpStay' + es);
      code.xor_r(R.A);
      sta(eb + 3);
      code.jp(skip);

      // Chaser: move one tile toward the hero, bouncing off walls.
      code.label(chaser);
      lda(V.PLAYER_X);
      code.ld_r_r(R.B, R.A);
      lda(eb + 1);
      code.cp_r(R.B);
      code.jp(skip, 'z');
      code.jp('EnemyChaseRight' + es, 'c');
      // Hero is to the left: try one tile left.
      lda(eb + 1);
      code.dec_a();
      code.ld_r_r(R.C, R.A);
      lda(eb + 2);
      code.ld_r_r(R.B, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemyChaseBounceRight' + es, 'c');
      lda(eb + 1);
      code.dec_a();
      sta(eb + 1);
      code.xor_r(R.A);
      sta(eb + 3);
      code.jp(skip);
      code.label('EnemyChaseBounceRight' + es);
      lda(eb + 1);
      code.inc_a();
      code.ld_r_r(R.C, R.A);
      lda(eb + 2);
      code.ld_r_r(R.B, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemyChaseBounceRightStay' + es, 'c');
      lda(eb + 1);
      code.inc_a();
      sta(eb + 1);
      code.label('EnemyChaseBounceRightStay' + es);
      ldA(1);
      sta(eb + 3);
      code.jp(skip);
      // Hero is to the right: try one tile right.
      code.label('EnemyChaseRight' + es);
      lda(eb + 1);
      code.inc_a();
      code.ld_r_r(R.C, R.A);
      lda(eb + 2);
      code.ld_r_r(R.B, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemyChaseBounceLeft' + es, 'c');
      lda(eb + 1);
      code.inc_a();
      sta(eb + 1);
      ldA(1);
      sta(eb + 3);
      code.jp(skip);
      code.label('EnemyChaseBounceLeft' + es);
      lda(eb + 1);
      code.dec_a();
      code.ld_r_r(R.C, R.A);
      lda(eb + 2);
      code.ld_r_r(R.B, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemyChaseBounceLeftStay' + es, 'c');
      lda(eb + 1);
      code.dec_a();
      sta(eb + 1);
      code.label('EnemyChaseBounceLeftStay' + es);
      code.xor_r(R.A);
      sta(eb + 3);
      code.jp(skip);

      // Sprinter: two tiles a step, bouncing off walls and the edges.
      code.label(sprinter);
      lda(eb + 3);
      code.and_r(R.A);
      code.jp('EnemySprinterLeft' + es, 'z');
      lda(eb + 1);
      code.inc_a();
      code.ld_r_r(R.C, R.A);
      lda(eb + 2);
      code.ld_r_r(R.B, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemySprinterFlipLeft' + es, 'c');
      lda(eb + 1);
      code.add_a_n(2);
      code.ld_r_r(R.C, R.A);
      lda(eb + 2);
      code.ld_r_r(R.B, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemySprinterStepRight' + es, 'c');
      lda(eb + 1);
      code.add_a_n(2);
      sta(eb + 1);
      code.jp(skip);
      code.label('EnemySprinterStepRight' + es);
      lda(eb + 1);
      code.inc_a();
      sta(eb + 1);
      code.label('EnemySprinterFlipLeft' + es);
      code.xor_r(R.A);
      sta(eb + 3);
      code.jp(skip);
      code.label('EnemySprinterLeft' + es);
      lda(eb + 1);
      code.dec_a();
      code.ld_r_r(R.C, R.A);
      lda(eb + 2);
      code.ld_r_r(R.B, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemySprinterFlipRight' + es, 'c');
      lda(eb + 1);
      code.sub_n(2);
      code.ld_r_r(R.C, R.A);
      lda(eb + 2);
      code.ld_r_r(R.B, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemySprinterStepLeft' + es, 'c');
      lda(eb + 1);
      code.sub_n(2);
      sta(eb + 1);
      code.jp(skip);
      code.label('EnemySprinterStepLeft' + es);
      lda(eb + 1);
      code.dec_a();
      sta(eb + 1);
      code.label('EnemySprinterFlipRight' + es);
      ldA(1);
      sta(eb + 3);
      code.jp(skip);

      // Bouncer: bounces diagonally off solid blocks and the edges (dir bit 0 = right, bit 1 = down).
      code.label(bouncer);
      lda(eb + 3);
      code.bit_a(0);
      code.jp('EnemyBounceLeft' + es, 'z');
      lda(eb + 1);
      code.inc_a();
      code.jp('EnemyBounceCheckX' + es);
      code.label('EnemyBounceLeft' + es);
      lda(eb + 1);
      code.dec_a();
      code.label('EnemyBounceCheckX' + es);
      code.ld_r_r(R.C, R.A);
      lda(eb + 2);
      code.ld_r_r(R.B, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemyBounceFlipX' + es, 'c');
      code.ld_a_c();
      sta(eb + 1);
      code.jp('EnemyBounceY' + es);
      code.label('EnemyBounceFlipX' + es);
      lda(eb + 3);
      code.xor_n(1);
      sta(eb + 3);
      code.label('EnemyBounceY' + es);
      lda(eb + 3);
      code.bit_a(1);
      code.jp('EnemyBounceUp' + es, 'z');
      lda(eb + 2);
      code.inc_a();
      code.jp('EnemyBounceCheckY' + es);
      code.label('EnemyBounceUp' + es);
      lda(eb + 2);
      code.dec_a();
      code.label('EnemyBounceCheckY' + es);
      code.ld_r_r(R.B, R.A);
      lda(eb + 1);
      code.ld_r_r(R.C, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemyBounceFlipY' + es, 'c');
      code.ld_a_b();
      sta(eb + 2);
      code.jp(skip);
      code.label('EnemyBounceFlipY' + es);
      lda(eb + 3);
      code.xor_n(2);
      sta(eb + 3);
      code.jp(skip);

      // Walker: one tile sideways, bouncing off solid blocks and the edges.
      code.label(walker);
      lda(eb + 3);
      code.and_r(R.A);
      code.jp('EnemyWalkerLeft' + es, 'z');
      lda(eb + 1);
      code.inc_a();
      code.ld_r_r(R.C, R.A);
      lda(eb + 2);
      code.ld_r_r(R.B, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemyWalkerFlipLeft' + es, 'c');
      lda(eb + 1);
      code.inc_a();
      sta(eb + 1);
      code.jp(skip);
      code.label('EnemyWalkerFlipLeft' + es);
      code.xor_r(R.A);
      sta(eb + 3);
      code.jp(skip);
      code.label('EnemyWalkerLeft' + es);
      lda(eb + 1);
      code.dec_a();
      code.ld_r_r(R.C, R.A);
      lda(eb + 2);
      code.ld_r_r(R.B, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemyWalkerFlipRight' + es, 'c');
      lda(eb + 1);
      code.dec_a();
      sta(eb + 1);
      code.jp(skip);
      code.label('EnemyWalkerFlipRight' + es);
      ldA(1);
      sta(eb + 3);
      code.jp(skip);

      // Flyer: one tile up or down, bouncing off solid blocks and the edges.
      code.label(flyer);
      lda(eb + 3);
      code.and_r(R.A);
      code.jp('EnemyFlyerUp' + es, 'z');
      lda(eb + 2);
      code.inc_a();
      code.ld_r_r(R.B, R.A);
      lda(eb + 1);
      code.ld_r_r(R.C, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemyFlyerFlipUp' + es, 'c');
      lda(eb + 2);
      code.inc_a();
      sta(eb + 2);
      code.jp(skip);
      code.label('EnemyFlyerFlipUp' + es);
      code.xor_r(R.A);
      sta(eb + 3);
      code.jp(skip);
      code.label('EnemyFlyerUp' + es);
      lda(eb + 2);
      code.dec_a();
      code.ld_r_r(R.B, R.A);
      lda(eb + 1);
      code.ld_r_r(R.C, R.A);
      code.call('IsWallAtBC');
      code.jp('EnemyFlyerFlipDown' + es, 'c');
      lda(eb + 2);
      code.dec_a();
      sta(eb + 2);
      code.jp(skip);
      code.label('EnemyFlyerFlipDown' + es);
      ldA(1);
      sta(eb + 3);
      code.label(skip);
    }

    // Enemy/hero tile collision.
    for (var ec = 0; ec < ENEMY_SLOTS; ec++) {
      var cb = ENEMY_DATA + ec * ENEMY_RECORD;
      var colSkip = 'EnemyColSkip' + ec;
      lda(cb);
      code.and_r(R.A);
      code.jp(colSkip, 'z');
      lda(cb + 1);
      code.ld_r_r(R.B, R.A);
      lda(V.PLAYER_X);
      code.cp_r(R.B);
      code.jp(colSkip, 'nz');
      lda(cb + 2);
      code.ld_r_r(R.B, R.A);
      lda(V.PLAYER_Y);
      code.cp_r(R.B);
      code.jp(colSkip, 'nz');
      code.call('HurtHero');
      code.ret();
      code.label(colSkip);
    }
    code.ret();

    // Read the map shadow at (B = row, C = column); A = tile, HL = shadow cell.
    code.label('GetMapTile');
    code.ld_a_b();
    code.srl_a();
    code.srl_a();
    code.srl_a();
    code.ld_r_r(R.H, R.A); // high byte of row * 32
    code.ld_a_b();
    code.sla_a();
    code.sla_a();
    code.sla_a();
    code.sla_a();
    code.sla_a();
    code.ld_l_a(); // low byte of row * 32 (HL = row * 32)
    code.ld_a_b();
    code.sla_a();
    code.sla_a();
    code.sla_a(); // row * 8 (40-wide rows: 32 + 8)
    code.ld_e_a();
    code.ld_r_n(R.D, 0);
    code.add_hl_rr(1);
    code.ld_a_c();
    code.ld_e_a();
    code.ld_r_n(R.D, 0);
    code.add_hl_rr(1);
    code.ld_de_nn(MAP_SHADOW);
    code.add_hl_rr(1);
    code.ld_a_hl();
    code.ret();

    // Wait for HBlank or VBlank (not OAM scan or drawing) before touching VRAM.
    code.label('WaitVramSafe');
    code.ldh_a_n(0x41);
    code.and_n(0x03);
    code.cp_n(2);
    code.jr('WaitVramSafe', 'nc');
    code.ret();

    // Carry set when world column C is on the 20-tile view (A = C - CAM_X,
    // and a column left of the camera wraps high). Only world columns 0..31
    // have BG cells of their own: columns 32..39 share the cells of columns
    // 0..7, so a moving elevator or picked-up note at the far right painted
    // its cell again 32 tiles to the left while the camera was on the left.
    // The map shadow is updated either way; the camera draws the column
    // from the shadow when it scrolls into view.
    code.label('VramColumnVisible');
    code.ld_a_c();
    code.ld_r_r(R.E, R.A);
    lda(V.CAM_X);
    code.ld_r_r(R.D, R.A);
    code.ld_a_e();
    code.sub_r(R.D); // column - camera: negative wraps to 236..255
    code.cp_n(GBM.Model.VIEW_WIDTH);
    code.ret();

    // Clear the visible BG tile at (B = row, C = world column).
    code.label('ClearVramTile');
    code.call('VramColumnVisible');
    code.ret('nc');
    code.ld_a_b();
    code.ld_l_a();
    code.ld_r_n(R.H, 0);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.ld_a_c();
    code.and_n(0x1F); // BG map columns wrap at 32
    code.ld_e_a();
    code.ld_r_n(R.D, 0);
    code.add_hl_rr(1);
    code.ld_de_nn(0x9860);
    code.add_hl_rr(1);
    code.call('WaitVramSafe');
    code.ld_hl_n(0);
    code.ret();

    // Write a tile at (B = row, C = world column); A = BG tile index.
    code.label('SetVramTile');
    code.push_af();
    code.call('VramColumnVisible');
    code.jp('SetVramSkip', 'nc');
    code.ld_a_b();
    code.ld_l_a();
    code.ld_r_n(R.H, 0);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.ld_a_c();
    code.and_n(0x1F); // BG map columns wrap at 32
    code.ld_e_a();
    code.ld_r_n(R.D, 0);
    code.add_hl_rr(1);
    code.ld_de_nn(0x9860);
    code.add_hl_rr(1);
    code.call('WaitVramSafe');
    code.pop_af();
    code.ld_hl_a();
    code.ret();
    code.label('SetVramSkip');
    code.pop_af();
    code.ret();

    // A = level tile code -> A = BG tile index (0 = empty).
    code.label('CodeToTile');
    code.cp_n(1);
    code.jp('CodeToTileZero', 'c');
    code.cp_n(7);
    code.jp('CodeToTileBlocks', 'nc');
    code.add_a_n(59); // solid..exit -> tiles 60..65
    code.ret();
    code.label('CodeToTileBlocks');
    code.cp_n(11);
    code.jp('CodeToTileZero', 'c');
    code.cp_n(16);
    code.jp('CodeToTileExtra', 'nc');
    code.add_a_n(55); // ice, crumble, belts, game complete -> tiles 66..70
    code.ret();
    code.label('CodeToTileExtra');
    code.cp_n(GBM.Model.ELEVATOR_CODE_BASE);
    code.jp('CodeToTileZero', 'c'); // enemy tiles 16..18 are sprites
    code.cp_n(GBM.Model.SPIKE_CODE);
    code.jp('CodeToTileSpikes', 'z');
    code.jp('CodeToTileElevator', 'c'); // 19..50: elevator blocks
    code.cp_n(GBM.Model.BG_BLOCK_CODE_BASE);
    code.jp('CodeToTileBackground', 'nc'); // 52..63: 16x16 background blocks
    code.jp('CodeToTileZero');
    code.label('CodeToTileBackground');
    code.cp_n(GBM.Model.BG_BLOCK_CODE_BASE + GBM.Model.BG_TILE_COUNT);
    code.jp('CodeToTileZero', 'nc');
    code.sub_n(GBM.Model.BG_BLOCK_CODE_BASE);
    code.add_a_n(GBM.Model.BG_TILE_BASE);
    code.ret();
    code.label('CodeToTileElevator');
    ldA(GBM.Model.ELEVATOR_TILE);
    code.ret();
    code.label('CodeToTileSpikes');
    ldA(GBM.Model.SPIKE_TILE);
    code.ret();
    code.label('CodeToTileZero');
    code.xor_r(R.A);
    code.ret();

    // Copy the 40-tile-wide map shadow (HL) into the 32-column BG window
    // (BG rows 3..16); columns repeat at the 32-column BG map boundary.
    code.label('CopyLevelToVram');
    code.ld_hl_nn(MAP_SHADOW);
    code.ld_de_nn(0x9860);
    code.ld_r_n(R.B, 14);
    code.label('CopyLevelRow');
    code.push_bc();
    code.ld_r_n(R.C, 32);
    code.label('CopyLevelBytes');
    code.ld_a_hlplus();
    code.call('CodeToTile');
    code.ld_de_a();
    code.inc_de();
    code.dec_c();
    code.jr('CopyLevelBytes', 'nz');
    for (var skipCol = 0; skipCol < 8; skipCol++) code.inc_hl_pair();
    code.pop_bc();
    code.dec_b();
    code.jr('CopyLevelRow', 'nz');
    code.ret();

    // Stream one world column (A = world x, 0..39) from the map shadow into
    // the BG map ring column (world x & 31), BG rows 3..16.
    code.label('DrawWorldColumn');
    sta(V.COL_X);
    code.and_n(0x1F);
    code.ld_e_a();
    code.ld_r_n(R.D, 0);
    code.ld_hl_nn(0x9860);
    code.add_hl_rr(1);
    code.push_hl();
    lda(V.COL_X);
    code.ld_r_r(R.E, R.A);
    code.ld_r_n(R.D, 0);
    code.ld_hl_nn(MAP_SHADOW);
    code.add_hl_rr(1);
    code.pop_de(); // DE = VRAM destination
    code.ld_r_n(R.C, 14);
    code.label('DrawWorldColumnLoop');
    code.ld_a_hl();
    code.call('CodeToTile');
    code.push_af();
    code.call('WaitVramSafe');
    code.pop_af();
    code.ld_de_a();
    code.ld_a_l();
    code.add_a_n(GBM.Model.LEVEL_WIDTH);
    code.ld_l_a();
    code.ld_a_h();
    code.adc_a_n(0);
    code.ld_h_a();
    code.ld_a_e();
    code.add_a_n(32);
    code.ld_e_a();
    code.ld_a_d();
    code.adc_a_n(0);
    code.ld_d_a();
    code.dec_c();
    code.jr('DrawWorldColumnLoop', 'nz');
    code.ret();

    // Scroll the 20-tile view once the hero passes the centre: the camera
    // follows the hero (screen column 10) and clamps at both ends.
    code.label('UpdateCamera');
    lda(V.PLAYER_X);
    code.cp_n(10);
    code.jp('CamAtLeftEnd', 'c');
    code.sub_n(10);
    code.cp_n(GBM.Model.LEVEL_WIDTH - GBM.Model.VIEW_WIDTH + 1);
    code.jp('CamAtRightEnd', 'nc');
    code.label('CamHaveTarget');
    code.ld_r_r(R.B, R.A); // B = target camera column
    code.label('CamLoop');
    lda(V.CAM_X);
    code.cp_r(R.B);
    code.jp('CamApply', 'z');
    code.jp('CamStepLeft', 'nc');
    // Step right: the column entering on the right is old + 20.
    lda(V.CAM_X);
    code.add_a_n(GBM.Model.VIEW_WIDTH);
    code.call('DrawWorldColumn');
    lda(V.CAM_X);
    code.inc_a();
    sta(V.CAM_X);
    code.jp('CamLoop');
    code.label('CamStepLeft');
    lda(V.CAM_X);
    code.dec_a();
    sta(V.CAM_X);
    code.call('DrawWorldColumn');
    code.jp('CamLoop');
    code.label('CamAtLeftEnd');
    code.xor_r(R.A);
    code.jp('CamHaveTarget');
    code.label('CamAtRightEnd');
    ldA(GBM.Model.LEVEL_WIDTH - GBM.Model.VIEW_WIDTH);
    code.jp('CamHaveTarget');
    code.label('CamApply');
    lda(V.CAM_X);
    code.sla_a();
    code.sla_a();
    code.sla_a();
    code.ldh_n_a(0x43); // SCX = camera * 8
    code.ret();

    // Respawn: snap the camera back to the left end and redraw the 32-column
    // BG window from the map shadow. World columns 32..39 share the cells of
    // columns 0..7, so any column the camera has scrolled over may still hold
    // a far-right tile; redrawing all 32 columns clears those ghosts even when
    // the hero respawns before scrolling all the way back to the left end.
    code.label('ResetCamera');
    lda(V.CAM_X);
    code.and_r(R.A);
    code.ret('z');
    code.di();
    code.label('ResetCamWait');
    code.ldh_a_n(0x44);
    code.cp_n(144);
    code.jr('ResetCamWait', 'c');
    code.xor_r(R.A);
    code.ldh_n_a(0x40); // LCD off while the BG map is restored
    code.call('CopyLevelToVram');
    code.xor_r(R.A);
    sta(V.CAM_X);
    code.ldh_n_a(0x43); // SCX = 0
    code.ldh_n_a(0x4A); // WY = 0: top HUD strip
    code.ldh_n_a(0x0F); // IF = 0
    ldA(24);
    code.ldh_n_a(0x45); // LYC = 24
    ldA(0x40);
    code.ldh_n_a(0x41); // STAT: LYC interrupt
    ldA(0xF3);
    code.ldh_n_a(0x40); // LCD on + window map 0x9C00
    code.ei();
    code.ret();

    // Win screen: leave gameplay, disable the window, redraw the level from
    // the left end with SCX = 0 and keep the stats rows static.
    code.label('OverlayCameraReset');
    code.di();
    code.label('OverlayCamWait');
    code.ldh_a_n(0x44);
    code.cp_n(144);
    code.jr('OverlayCamWait', 'c');
    code.xor_r(R.A);
    code.ldh_n_a(0x40); // LCD off
    sta(V.CAM_X);
    code.ldh_n_a(0x43); // SCX = 0
    code.ldh_n_a(0x41); // STAT off
    code.ldh_n_a(0x4A); // WY = 0
    code.call('CopyLevelToVram');
    code.ret(); // the caller draws the overlay rows, then switches the LCD on

    // Load LEVEL_INDEX: copy the map to VRAM + shadow and set the start tile.
    code.label('LoadLevel');
    // HL = LEVEL_INDEX * 560 (stride = 14 rows * 40 columns). Done in 16 bits
    // as level * 35 * 16 so every level, including levels 9..17, finds its
    // own map instead of an 8-bit-shifted neighbour.
    lda(V.LEVEL_INDEX);
    code.ld_r_r(R.L, R.A);
    code.ld_r_n(R.H, 0); // HL = level
    code.ld_r_r(R.D, R.H);
    code.ld_r_r(R.E, R.L); // DE = level
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2); // HL = level * 32
    code.add_hl_rr(1);
    code.add_hl_rr(1);
    code.add_hl_rr(1); // HL = level * 35
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2); // HL = level * 560
    code.ld_de_nn('level_maps');
    code.add_hl_rr(1);
    code.push_hl();
    code.di();
    code.label('LoadWaitVBlank');
    code.ldh_a_n(0x44);
    code.cp_n(144);
    code.jr('LoadWaitVBlank', 'c');
    code.xor_r(R.A);
    code.ldh_n_a(0x40); // LCD off while the map is copied
    code.pop_hl();

    code.ld_de_nn(MAP_SHADOW);
    code.ld_bc_nn(GBM.Model.LEVEL_WIDTH * GBM.Model.LEVEL_HEIGHT);
    code.call('CopyBytes');
    code.ld_hl_nn(MAP_SHADOW);
    code.call('CopyLevelToVram');
    code.call('LoadElevators'); // record elevator starts before the timer runs
    code.xor_r(R.A);
    sta(V.ELEV_TICK);
    sta(V.SPIKE_TICK);
    sta(V.CAM_X);
    code.ldh_n_a(0x43); // SCX = 0: start at the left end of the wide level
    code.call('SpikesDownFrame'); // spikes start retracted

    // Window HUD map at 0x9C00: title, level + score, lives, then controls.
    copyBlock('bg_map', 0x9C00, 20);
    copyBlock('row1_level', 0x9C20, 20);
    copyBlock('status_play', 0x9C40, 20);
    copyBlock('controls_row', 0x9C60, 20);
    lda(V.LEVEL_INDEX);
    code.inc_a(); // level number 1..LEVEL_COUNT
    code.cp_n(10);
    code.jp('LevelOneDigit', 'c');
    code.sub_n(10); // ones digit 0..7
    code.add_a_n(17); // tile 17 is '0'
    sta(0x9C2D);
    ldA(18); // '1' in the tens place
    sta(0x9C2C);
    code.jp('LevelNumberDone');
    code.label('LevelOneDigit');
    code.add_a_n(17); // 1 -> 18 ('1') ... 9 -> 26 ('9')
    sta(0x9C2C);
    ldA(1); // blank in the ones place
    sta(0x9C2D);
    code.label('LevelNumberDone');
    code.call('UpdateHudDigits');

    lda(V.LEVEL_INDEX);
    code.add_a_r(R.A);
    code.ld_r_r(R.C, R.A);
    code.ld_r_n(R.B, 0);
    code.ld_hl_nn('level_starts');
    code.add_hl_rr(0);
    code.ld_a_hlplus();
    sta(V.START_X);
    sta(V.PLAYER_X);
    code.ld_a_hl();
    sta(V.START_Y);
    sta(V.PLAYER_Y);
    code.xor_r(R.A);
    sta(V.MOVE_DELAY);
    sta(V.JUMP_LEFT);
    sta(V.VERT_DELAY);
    sta(V.PREV_JUMP);
    sta(V.SLIDE_DIR);
    sta(V.CRUMBLE_TIMER);
    sta(V.BULLET_ON); // a new level starts with no shot in flight
    sta(V.PREV_SHOOT);

    // Load up to 8 enemy records for this level.
    // HL = level_enemies + LEVEL_INDEX * 24, computed without 8-bit overflow
    // so the later levels read their own enemy slots.
    lda(V.LEVEL_INDEX);
    code.ld_r_r(R.L, R.A);
    code.ld_r_n(R.H, 0); // HL = level
    code.ld_r_r(R.D, R.H);
    code.ld_r_r(R.E, R.L); // DE = level
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2); // HL = level * 8
    code.ld_r_r(R.D, R.H);
    code.ld_r_r(R.E, R.L); // DE = level * 8
    code.add_hl_rr(2); // HL = level * 16
    code.add_hl_rr(1); // HL = level * 24
    code.ld_de_nn('level_enemies');
    code.add_hl_rr(1);
    code.ld_de_nn(ENEMY_DATA);
    code.ld_r_n(R.B, ENEMY_SLOTS);
    code.label('LoadEnemySlot');
    code.ld_a_hlplus();
    code.ld_de_a();
    code.inc_de();
    code.ld_a_hlplus();
    code.ld_de_a();
    code.inc_de();
    code.ld_a_hlplus();
    code.ld_de_a();
    code.inc_de();
    ldA(1);
    code.ld_de_a();
    code.inc_de();
    code.xor_r(R.A);
    code.ld_de_a();
    code.inc_de();
    code.dec_b();
    code.jr('LoadEnemySlot', 'nz');

    // Window split: the HUD shows for screen rows 0..2, the playfield shows
    // for rows 3..16 and the window returns at row 17 for the controls row.
    ldA(7);
    code.ldh_n_a(0x4B); // WX = 7 (window at x = 0)
    code.xor_r(R.A);
    code.ldh_n_a(0x4A); // WY = 0
    code.ldh_n_a(0x42); // SCY = 0
    code.ldh_n_a(0x0F); // IF = 0
    ldA(24);
    code.ldh_n_a(0x45); // LYC = 24
    ldA(0x40);
    code.ldh_n_a(0x41); // STAT: LYC interrupt only
    ldA(0xF3); // LCD on, window on at 0x9C00, window enabled
    code.ldh_n_a(0x40);
    ldA(0x03); // IE: VBlank + LCD STAT
    code.ldh_n_a(0xFF);
    code.ei();
    code.ret();

    // LCD STAT (LYC) handler: switch the window between the HUD strips and
    // the scrolling playfield mid-frame.
    code.label('STATISR');
    code.push_af();
    code.ldh_a_n(0x44);
    code.cp_n(100);
    code.jp('STATBottom', 'nc');
    // LY = 24: hide the window for the playfield rows.
    ldA(144);
    code.ldh_n_a(0x4A); // WY = 144
    ldA(135);
    code.ldh_n_a(0x45); // next split at LY = 135
    code.jp('STATDone');
    code.label('STATBottom');
    // LY = 135: bring the window back for screen row 17 (controls).
    ldA(136);
    code.ldh_n_a(0x4A); // WY = 136
    ldA(24);
    code.ldh_n_a(0x45); // next split at LY = 24
    code.label('STATDone');
    code.pop_af();
    code.reti();

    code.label('AdvanceLevel');
    lda(V.LEVEL_INDEX);
    code.cp_n(GBM.Model.LEVEL_COUNT - 1);
    code.jp('WinGame', 'z');
    code.inc_a();
    sta(V.LEVEL_INDEX);
    code.call('LoadLevel');
    code.call('SfxStart');
    code.ret();

    code.label('WinGame');
    ldA(2);
    sta(V.GAME_STATE);
    code.xor_r(R.A);
    sta(V.SND_ON);
    code.ldh_n_a(0x12);
    ldA(0x80);
    code.ldh_n_a(0x14);
    code.xor_r(R.A);
    code.ldh_n_a(0x17);
    ldA(0x80);
    code.ldh_n_a(0x19);
    code.call('UpdateBestScore');
    code.call('OverlayCameraReset');
    code.call('ShowWin');
    ldA(0x93);
    code.ldh_n_a(0x40); // LCD on with the GAME COMPLETE screen drawn
    code.xor_r(R.A);
    code.ldh_n_a(0x0F);
    code.ei();
    code.call('SfxCatch');
    code.ret();

    // ------------------------------------------------------------------
    // Spawn a note in the first inactive slot.
    // Returns A=1 when a note was spawned, A=0 when all 3 slots are busy.
    // ------------------------------------------------------------------
    code.label('SpawnNote');
    code.ld_hl_nn(V.NOTE_ACTIVE);
    code.ld_r_n(R.C, 0);
    code.label('SpawnFind');
    code.ld_a_hl();
    code.and_r(R.A);
    code.jp('SpawnFound', 'z');
    code.inc_hl_pair();
    code.inc_c();
    code.ld_a_c();
    code.cp_n(3);
    code.jr('SpawnFind', 'c');
    code.xor_r(R.A);
    code.ret();

    code.label('SpawnFound');
    ldA(1);
    code.ld_hl_a(); // active = 1
    code.ld_de_nn(V.NOTE_X);
    code.ld_a_c();
    code.add_a_r(R.E);
    code.ld_e_a(); // DE = NOTE_X + slot
    code.call('Random');
    code.and_n(0x1F);
    // Map 0..31 to 0..19, then snap to an 8-pixel column (0..152).
    // value = ((rand5 * 5) >> 3) * 8
    code.ld_r_r(R.B, R.A);
    code.sla_a();
    code.sla_a();
    code.add_a_r(R.B); // A = rand5 * 5
    code.srl_a();
    code.srl_a();
    code.srl_a(); // A = 0..19
    code.sla_a();
    code.sla_a();
    code.sla_a(); // A = 0..152, aligned to 8
    code.ld_de_a();

    code.ld_de_nn(V.NOTE_Y);
    code.ld_a_c();
    code.add_a_r(R.E);
    code.ld_e_a(); // DE = NOTE_Y + slot
    ldA(24);
    code.ld_de_a();
    ldA(1);
    code.ret();

    // 8-bit Galois LFSR. Uses A (and B for the zero check), preserves C/DE/HL.
    code.label('Random');
    lda(V.RAND_SEED);
    code.srl_a();
    code.jr('RandomNoXor', 'nc');
    code.xor_n(0xB4);
    code.label('RandomNoXor');
    code.ld_r_r(R.B, R.A);
    code.and_r(R.A);
    code.jr('RandomStore', 'nz');
    ldA(0x3F);
    code.label('RandomStore');
    sta(V.RAND_SEED);
    code.ret();

    // ------------------------------------------------------------------
    // Falling notes: collision, catch, miss and lives.
    // ------------------------------------------------------------------
    code.label('UpdateNotes');
    code.ld_hl_nn(V.NOTE_ACTIVE);
    code.push_hl();
    code.call('UpdateOneNote');
    code.pop_hl();
    code.inc_hl_pair();
    code.push_hl();
    code.call('UpdateOneNote');
    code.pop_hl();
    code.inc_hl_pair();
    code.push_hl();
    code.call('UpdateOneNote');
    code.pop_hl();
    code.ret();

    // HL = active byte pointer for one slot. Slot arrays are contiguous:
    // NOTE_X = NOTE_ACTIVE+3, NOTE_Y = NOTE_ACTIVE+6.
    code.label('UpdateOneNote');
    lda(V.GAME_STATE);
    code.cp_n(1);
    code.ret('nz');
    code.ld_a_hl();
    code.and_r(R.A);
    code.ret('z');

    // DE = NOTE_X + slot
    code.ld_r_r(R.D, R.H);
    code.ld_r_r(R.E, R.L);
    code.ld_a_e();
    code.add_a_n(3);
    code.ld_e_a();

    // BC = NOTE_Y + slot
    code.ld_r_r(R.B, R.H);
    code.ld_r_r(R.C, R.L);
    code.ld_a_c();
    code.add_a_n(6);
    code.ld_c_a();

    code.ld_a_bc(); // Y
    code.inc_a();
    code.ld_bc_a();
    code.cp_n(137);
    code.jp('UnoteMiss', 'nc'); // Y >= 137 -> missed

    code.cp_n(120);
    code.ret('c'); // Y < 120: still falling

    // Horizontal overlap: [P, P+8) intersects [N, N+8).
    code.ld_a_de(); // N
    code.add_a_n(8);
    code.ld_r_r(R.B, R.A); // B = N+8
    lda(V.PLAYER_X); // P
    code.cp_r(R.B); // P - (N+8)
    code.jp('UnoteNoCatch', 'nc'); // P >= N+8 -> no overlap
    lda(V.PLAYER_X);
    code.add_a_n(8);
    code.ld_r_r(R.B, R.A); // B = P+8
    code.ld_a_de(); // N
    code.cp_r(R.B); // N - (P+8)
    code.jp('UnoteNoCatch', 'nc'); // N >= P+8 -> no overlap

    // Caught.
    code.xor_r(R.A);
    code.ld_hl_a();
    code.call('ScoreUp');
    code.call('UpdateScoreDigits');
    code.call('SfxCatch');
    code.ret();

    code.label('UnoteNoCatch');
    code.ret();

    code.label('UnoteMiss');
    code.xor_r(R.A);
    code.ld_hl_a(); // deactivate the missed note
    code.call('LoseLife');
    code.ret();

    // BCD score increment, capped at 999.
    code.label('ScoreUp');
    lda(V.SCORE);
    code.cp_n(9);
    code.jp('ScoreUpDo', 'nz');
    lda(V.SCORE + 1);
    code.cp_n(9);
    code.jp('ScoreUpDo', 'nz');
    lda(V.SCORE + 2);
    code.cp_n(9);
    code.ret('z'); // already 999

    code.label('ScoreUpDo');
    code.ld_hl_nn(V.SCORE);
    code.inc_hl_pair();
    code.inc_hl_pair(); // HL = SCORE + 2 (ones)
    code.ld_a_hl();
    code.inc_a();
    code.cp_n(10);
    code.jp('ScoreUpStore', 'c'); // no carry: store and finish
    code.xor_r(R.A);
    code.ld_hl_a(); // ones = 0
    code.dec_hl_pair(); // tens
    code.ld_a_hl();
    code.inc_a();
    code.cp_n(10);
    code.jp('ScoreUpStore', 'c');
    code.xor_r(R.A);
    code.ld_hl_a(); // tens = 0
    code.dec_hl_pair(); // hundreds
    code.ld_a_hl();
    code.inc_a(); // capped by the 999 check at the start
    code.ld_hl_a();
    code.ret();

    code.label('ScoreUpStore');
    code.ld_hl_a();
    code.ret();

    code.label('UpdateHudDigits');
    code.call('UpdateScoreDigits');
    code.call('UpdateLivesDigit');
    code.ret();

    code.label('UpdateScoreDigits');
    code.call('WaitVramSafe');
    lda(V.SCORE);
    code.add_a_n(17);
    sta(0x9C46);
    lda(V.SCORE + 1);
    code.add_a_n(17);
    sta(0x9C47);
    lda(V.SCORE + 2);
    code.add_a_n(17);
    sta(0x9C48);
    code.ret();

    code.label('UpdateLivesDigit');
    code.call('WaitVramSafe');
    lda(V.LIVES);
    code.add_a_n(17);
    sta(0x9C50); // window row 2, col 16
    code.ret();

    code.label('LoseLife');
    lda(V.LIVES);
    code.and_r(R.A);
    code.ret('z');
    code.dec_a();
    sta(V.LIVES);
    code.call('UpdateLivesDigit');
    code.call('SfxMiss');
    lda(V.LIVES);
    code.and_r(R.A);
    code.ret('nz');

    // No lives left: GAME OVER screen, held for 5 seconds.
    ldA(3);
    sta(V.GAME_STATE);
    // 300 frames at 59.73 Hz: 299 = 0x012B counts down to the title return.
    ldA(1);
    sta(V.OVER_HI);
    ldA(43);
    sta(V.OVER_LO);
    code.xor_r(R.A);
    sta(V.SND_ON); // stop the tune loop
    code.ldh_n_a(0x12); // silence pulse 1
    ldA(0x80);
    code.ldh_n_a(0x14);
    code.xor_r(R.A);
    code.ldh_n_a(0x17); // silence pulse 2
    ldA(0x80);
    code.ldh_n_a(0x19);
    code.call('UpdateBestScore');
    code.call('ShowGameOver');
    code.ret();

    code.label('ShowGameOver');
    // Dedicated GAME OVER screen: the playfield and HUD are cleared while the
    // LCD is off, then GAME OVER, SCORE, BEST, the hero and PLEASE WAIT show.
    code.di();
    code.label('GameOverWaitVBlank');
    code.ldh_a_n(0x44);
    code.cp_n(144);
    code.jr('GameOverWaitVBlank', 'c');
    code.xor_r(R.A);
    code.ldh_n_a(0x40); // LCD off while the screen is drawn
    sta(V.CAM_X);
    code.ldh_n_a(0x43); // SCX = 0
    code.ldh_n_a(0x41); // STAT off: no window split on this screen
    code.ldh_n_a(0x4A); // WY = 0
    code.ld_hl_nn(0x9820);
    code.ld_bc_nn(512); // rows 1..16
    code.call('FillZero');
    copyBlock('row1_over', 0x9840, 20); // row 2: GAME OVER
    copyBlock('row2_over', 0x9880, 20); // row 4: SCORE 000
    copyBlock('row3_over', 0x98A0, 20); // row 5: BEST 000
    copyBlock('row4_over', 0x99E0, 20); // row 15: PLEASE WAIT
    lda(V.SCORE);
    code.add_a_n(17);
    sta(0x988B); // row 4, col 11
    lda(V.SCORE + 1);
    code.add_a_n(17);
    sta(0x988C);
    lda(V.SCORE + 2);
    code.add_a_n(17);
    sta(0x988D);
    lda(V.BEST);
    code.add_a_n(17);
    sta(0x98AB); // row 5, col 11
    lda(V.BEST + 1);
    code.add_a_n(17);
    sta(0x98AC);
    lda(V.BEST + 2);
    code.add_a_n(17);
    sta(0x98AD);
    ldA(0x93);
    code.ldh_n_a(0x40); // LCD on
    code.xor_r(R.A);
    code.ldh_n_a(0x0F);
    code.ei();
    code.ret();

    code.label('ReturnToTitle');
    // Back to the title screen after the GAME OVER hold: clear the playfield,
    // restore the title rows and best score, and loop the title tune.
    code.di();
    code.label('TitleWaitVBlank');
    code.ldh_a_n(0x44);
    code.cp_n(144);
    code.jr('TitleWaitVBlank', 'c');
    code.xor_r(R.A);
    code.ldh_n_a(0x40); // LCD off while the title screen is restored
    sta(V.CAM_X);
    code.ldh_n_a(0x43); // SCX = 0
    code.ldh_n_a(0x41); // STAT off: full-screen title layout
    code.ldh_n_a(0x4A); // WY = 0
    code.ld_hl_nn(0x9820);
    code.ld_bc_nn(512); // rows 1..16
    code.call('FillZero');
    copyBlock('row1_title', 0x9820, 20);
    copyBlock('status_title', 0x99E0, 20); // row 15: PRESS START TO PLAY
    copyBlock('controls_row', 0x9A20, 20);
    code.call('ShowTitleBest');
    code.xor_r(R.A);
    sta(V.GAME_STATE);
    sta(V.OVER_LO);
    sta(V.OVER_HI);
    sta(V.SND_TICK);
    ldA(0xFF);
    sta(V.SND_STEP);
    ldA(1);
    sta(V.SND_ON);
    ldA(0x93);
    code.ldh_n_a(0x40); // LCD on
    code.xor_r(R.A);
    code.ldh_n_a(0x0F);
    code.ei();
    code.ret();

    code.label('ShowWin');
    copyBlock('row1_win', 0x9820, 20);
    copyBlock('row2_win', 0x9840, 20);
    lda(V.SCORE);
    code.add_a_n(17);
    sta(0x9847); // row 2, col 7
    lda(V.SCORE + 1);
    code.add_a_n(17);
    sta(0x9848);
    lda(V.SCORE + 2);
    code.add_a_n(17);
    sta(0x9849);
    code.ret();

    // ------------------------------------------------------------------
    // Best score: battery-backed SRAM record + title and game-over display.
    // ------------------------------------------------------------------
    // Load the saved best score into V.BEST (000 when the record is blank or bad).
    code.label('LoadBestScore');
    code.xor_r(R.A);
    sta(V.BEST);
    sta(V.BEST + 1);
    sta(V.BEST + 2);

    lda(SRAM_BEST);
    code.cp_n(SRAM_MAGIC);
    code.ret('nz');
    lda(SRAM_BEST + 1);
    code.cp_n(10);
    code.ret('nc');
    lda(SRAM_BEST + 2);
    code.cp_n(10);
    code.ret('nc');
    lda(SRAM_BEST + 3);
    code.cp_n(10);
    code.ret('nc');

    // Check the XOR checksum: magic ^ hundreds ^ tens ^ ones.
    lda(SRAM_BEST);
    code.ld_r_r(R.B, R.A);
    lda(SRAM_BEST + 1);
    code.xor_r(R.B);
    code.ld_r_r(R.B, R.A);
    lda(SRAM_BEST + 2);
    code.xor_r(R.B);
    code.ld_r_r(R.B, R.A);
    lda(SRAM_BEST + 3);
    code.xor_r(R.B);
    code.ld_r_r(R.B, R.A);
    lda(SRAM_BEST + 4);
    code.cp_r(R.B);
    code.ret('nz');

    lda(SRAM_BEST + 1);
    sta(V.BEST);
    lda(SRAM_BEST + 2);
    sta(V.BEST + 1);
    lda(SRAM_BEST + 3);
    sta(V.BEST + 2);
    code.ret();

    // Write V.BEST digits into the title row ("BEST 000", cols 11-13).
    code.label('ShowTitleBest');
    lda(V.BEST);
    code.add_a_n(17);
    sta(0x982B);
    lda(V.BEST + 1);
    code.add_a_n(17);
    sta(0x982C);
    lda(V.BEST + 2);
    code.add_a_n(17);
    sta(0x982D);
    code.ret();

    // If SCORE > BEST, mirror it in WRAM and write the SRAM record.
    code.label('UpdateBestScore');
    lda(V.SCORE);
    code.ld_r_r(R.B, R.A);
    lda(V.BEST);
    code.cp_r(R.B);
    code.jp('SaveBestScore', 'c');
    code.jp('BestScoreDone', 'nz');
    lda(V.SCORE + 1);
    code.ld_r_r(R.B, R.A);
    lda(V.BEST + 1);
    code.cp_r(R.B);
    code.jp('SaveBestScore', 'c');
    code.jp('BestScoreDone', 'nz');
    lda(V.SCORE + 2);
    code.ld_r_r(R.B, R.A);
    lda(V.BEST + 2);
    code.cp_r(R.B);
    code.jp('SaveBestScore', 'c');
    code.jp('BestScoreDone', 'nz');
    code.ret();

    code.label('SaveBestScore');
    lda(V.SCORE);
    sta(V.BEST);
    lda(V.SCORE + 1);
    sta(V.BEST + 1);
    lda(V.SCORE + 2);
    sta(V.BEST + 2);

    ldA(SRAM_MAGIC);
    sta(SRAM_BEST);
    lda(V.SCORE);
    sta(SRAM_BEST + 1);
    lda(V.SCORE + 1);
    sta(SRAM_BEST + 2);
    lda(V.SCORE + 2);
    sta(SRAM_BEST + 3);

    ldA(SRAM_MAGIC);
    code.ld_r_r(R.B, R.A);
    lda(V.SCORE);
    code.xor_r(R.B);
    code.ld_r_r(R.B, R.A);
    lda(V.SCORE + 1);
    code.xor_r(R.B);
    code.ld_r_r(R.B, R.A);
    lda(V.SCORE + 2);
    code.xor_r(R.B);
    sta(SRAM_BEST + 4);
    code.label('BestScoreDone');
    code.ret();

    // ------------------------------------------------------------------
    // Sprites: animated hero + enemies, OAM shadow at 0xC100.
    // ------------------------------------------------------------------
    code.label('RenderSprites');
    code.ld_de_nn(0xC100);
    lda(V.GAME_STATE);
    code.cp_n(0);
    code.jp('RenderOverHero', 'z'); // static hero in the centre of the start screen
    code.cp_n(1);
    code.jp('RenderPlayingHero', 'z');
    code.cp_n(3);
    code.jp('RenderOverHero', 'z');
    code.jp('HeroHidden');
    code.label('RenderPlayingHero');
    // Screen column of the hero sprite, shared by both sprite halves.
    lda(V.PLAYER_X);
    code.ld_r_r(R.C, R.A);
    lda(V.CAM_X);
    code.ld_r_r(R.B, R.A);
    code.ld_a_c();
    code.sub_r(R.B); // hero screen column = world X - camera
    code.sla_a();
    code.sla_a();
    code.sla_a();
    code.add_a_n(8);
    sta(V.SPRITE_X);
    if (model.heroTall) {
      // Tall hero: the upper 8x8 half sits one tile higher (OAM Y = y*8 + 32)
      // and the lower half takes the hero's own cell (OAM Y = y*8 + 40), so
      // its feet stand on the ground row and its shots leave that same row.
      code.ld_de_nn(0xC100);
      lda(V.PLAYER_Y);
      code.sla_a();
      code.sla_a();
      code.sla_a();
      code.add_a_n(32);
      code.ld_de_a();
      code.inc_de();
      lda(V.SPRITE_X);
      code.ld_de_a();
      code.inc_de();
      lda(V.ANIM_FRAME);
      code.sla_a(); // frame * 2: upper tile of the frame
      code.add_a_n(GBM.Model.TALL_HERO_TILE_BASE);
      code.ld_de_a();
      code.inc_de();
      code.xor_r(R.A);
      code.ld_de_a();
      code.inc_de();
      // Lower half in the extra OAM slot after the shot sprite.
      code.ld_de_nn(0xC128);
      lda(V.PLAYER_Y);
      code.sla_a();
      code.sla_a();
      code.sla_a();
      code.add_a_n(40);
      code.ld_de_a();
      code.inc_de();
      lda(V.SPRITE_X);
      code.ld_de_a();
      code.inc_de();
      lda(V.ANIM_FRAME);
      code.sla_a();
      code.add_a_n(GBM.Model.TALL_HERO_TILE_BASE + 1);
      code.ld_de_a();
      code.inc_de();
      code.xor_r(R.A);
      code.ld_de_a();
      code.inc_de();
    } else {
      code.ld_de_nn(0xC100);
      lda(V.PLAYER_Y);
      code.sla_a();
      code.sla_a();
      code.sla_a();
      code.add_a_n(40);
      code.ld_de_a();
      code.inc_de();
      lda(V.SPRITE_X);
      code.ld_de_a();
      code.inc_de();
      lda(V.ANIM_FRAME);
      code.add_a_n(actorBase);
      code.ld_de_a();
      code.inc_de();
      code.xor_r(R.A);
      code.ld_de_a();
      code.inc_de();
    }
    code.jp('RenderEnemies');

    // Static hero in the centre of the start and GAME OVER screens.
    code.label('RenderOverHero');
    if (model.heroTall) {
      code.ld_de_nn(0xC100);
      ldA(76); // OAM Y = screen Y + 16: upper half at screen 60
      code.ld_de_a();
      code.inc_de();
      ldA(84); // OAM X = screen X + 8
      code.ld_de_a();
      code.inc_de();
      ldA(GBM.Model.TALL_HERO_TILE_BASE); // tall hero frame A, upper tile
      code.ld_de_a();
      code.inc_de();
      code.xor_r(R.A);
      code.ld_de_a();
      code.inc_de();
      code.ld_de_nn(0xC128);
      ldA(84); // lower half at screen 68, so the feet stay on the same line
      code.ld_de_a();
      code.inc_de();
      ldA(84);
      code.ld_de_a();
      code.inc_de();
      ldA(GBM.Model.TALL_HERO_TILE_BASE + 1);
      code.ld_de_a();
      code.inc_de();
      code.xor_r(R.A);
      code.ld_de_a();
      code.inc_de();
    } else {
      code.ld_de_nn(0xC100);
      ldA(84); // OAM Y = screen Y + 16
      code.ld_de_a();
      code.inc_de();
      ldA(84); // OAM X = screen X + 8
      code.ld_de_a();
      code.inc_de();
      ldA(actorBase); // hero frame A
      code.ld_de_a();
      code.inc_de();
      code.xor_r(R.A);
      code.ld_de_a();
      code.inc_de();
    }
    code.jp('RenderEnemies');

    code.label('HeroHidden');
    code.xor_r(R.A);
    code.ld_de_a();
    code.inc_de();
    code.ld_de_a();
    code.inc_de();
    ldA(actorBase);
    code.ld_de_a();
    code.inc_de();
    code.xor_r(R.A);
    code.ld_de_a();
    code.inc_de();
    if (model.heroTall) {
      // Hide the extra lower-half sprite too while the hero is off screen.
      code.ld_de_nn(0xC128);
      code.xor_r(R.A);
      code.ld_de_a();
      code.inc_de();
      code.ld_de_a();
      code.inc_de();
      ldA(GBM.Model.TALL_HERO_TILE_BASE + 1);
      code.ld_de_a();
      code.inc_de();
      code.xor_r(R.A);
      code.ld_de_a();
      code.inc_de();
    }

    code.label('RenderEnemies');
    for (var rs = 0; rs < ENEMY_SLOTS; rs++) {
      var rb = ENEMY_DATA + rs * ENEMY_RECORD;
      var rdest = 0xC104 + rs * 4;
      var rhidden = 'EnemySpriteHidden' + rs;
      var rdone = 'EnemySpriteDone' + rs;
      code.ld_de_nn(rdest);
      lda(V.GAME_STATE);
      code.cp_n(1);
      code.jp(rhidden, 'nz');
      lda(rb);
      code.and_r(R.A);
      code.jp(rhidden, 'z');
      // Screen column = enemy world X - camera; hide enemies off screen.
      lda(rb + 1); // world x
      code.ld_r_r(R.C, R.A);
      lda(V.CAM_X);
      code.ld_r_r(R.B, R.A);
      code.ld_a_c();
      code.sub_r(R.B);
      code.jp(rhidden, 'c');
      code.cp_n(GBM.Model.VIEW_WIDTH);
      code.jp(rhidden, 'nc');
      code.sla_a();
      code.sla_a();
      code.sla_a();
      code.add_a_n(8);
      sta(V.SPRITE_X);
      lda(rb + 2); // y
      code.sla_a();
      code.sla_a();
      code.sla_a();
      code.add_a_n(40);
      code.ld_de_a();
      code.inc_de();
      lda(V.SPRITE_X);
      code.ld_de_a();
      code.inc_de();
      lda(rb); // type: walker/flyer/chaser share frames 76-77; bouncer 78-79, sprinter 80-81, hunter 82-83
      code.cp_n(4);
      code.jp('EnemyTileBase' + rs, 'c');
      code.sla_a();
      code.add_a_n(enemyTypeOffset);
      code.jp('EnemyTileFrame' + rs);
      code.label('EnemyTileBase' + rs);
      ldA(enemySharedBase);
      code.label('EnemyTileFrame' + rs);
      code.ld_r_r(R.B, R.A);
      lda(V.ENEMY_FRAME);
      code.add_a_r(R.B);
      code.ld_de_a();
      code.inc_de();
      ldA(0x10); // OBP1
      code.ld_de_a();
      code.inc_de();
      code.jp(rdone);
      code.label(rhidden);
      code.xor_r(R.A);
      code.ld_de_a();
      code.inc_de();
      code.ld_de_a();
      code.inc_de();
      ldA(enemySharedBase);
      code.ld_de_a();
      code.inc_de();
      ldA(0x10);
      code.ld_de_a();
      code.inc_de();
      code.label(rdone);
    }
    if (model.canShoot) {
      // Shot sprite in the OAM slot after the eight enemies.
      code.ld_de_nn(0xC124);
      lda(V.GAME_STATE);
      code.cp_n(1);
      code.jp('BulletSpriteHidden', 'nz');
      lda(V.BULLET_ON);
      code.and_r(R.A);
      code.jp('BulletSpriteHidden', 'z');
      lda(V.BULLET_X); // screen column = world X - camera
      code.ld_r_r(R.C, R.A);
      lda(V.CAM_X);
      code.ld_r_r(R.B, R.A);
      code.ld_a_c();
      code.sub_r(R.B);
      code.jp('BulletSpriteHidden', 'c');
      code.cp_n(GBM.Model.VIEW_WIDTH);
      code.jp('BulletSpriteHidden', 'nc');
      code.sla_a();
      code.sla_a();
      code.sla_a();
      code.add_a_n(8);
      sta(V.SPRITE_X);
      lda(V.BULLET_Y);
      code.sla_a();
      code.sla_a();
      code.sla_a();
      code.add_a_n(40);
      code.ld_de_a();
      code.inc_de();
      lda(V.SPRITE_X);
      code.ld_de_a();
      code.inc_de();
      ldA(GBM.Model.BULLET_TILE);
      code.ld_de_a();
      code.inc_de();
      ldA(0x10); // OBP1, so the shot stands out against the scenery
      code.ld_de_a();
      code.inc_de();
      code.jp('BulletSpriteDone');
      code.label('BulletSpriteHidden');
      code.xor_r(R.A);
      code.ld_de_a();
      code.inc_de();
      code.ld_de_a();
      code.inc_de();
      ldA(GBM.Model.BULLET_TILE);
      code.ld_de_a();
      code.inc_de();
      ldA(0x10);
      code.ld_de_a();
      code.inc_de();
      code.label('BulletSpriteDone');
    }
    code.ret();

    // HL = active pointer, DE = OAM destination.
    code.label('RenderOneNote');
    lda(V.GAME_STATE);
    code.cp_n(1);
    code.jp('RnoteHidden', 'nz');
    code.ld_a_hl();
    code.and_r(R.A);
    code.jp('RnoteHidden', 'z');

    // Visible: Y = NOTE_Y + 16.
    code.ld_r_r(R.B, R.H);
    code.ld_r_r(R.C, R.L);
    code.ld_a_c();
    code.add_a_n(6);
    code.ld_c_a();
    code.ld_a_bc();
    code.add_a_n(16);
    code.ld_de_a();
    code.inc_de();

    // X = NOTE_X + 8.
    code.ld_r_r(R.B, R.H);
    code.ld_r_r(R.C, R.L);
    code.ld_a_c();
    code.add_a_n(3);
    code.ld_c_a();
    code.ld_a_bc();
    code.add_a_n(8);
    code.ld_de_a();
    code.inc_de();

    ldA(65);
    code.ld_de_a();
    code.inc_de();
    ldA(0x10); // attr 16: OBP1
    code.ld_de_a();
    code.inc_de();
    code.ret();

    code.label('RnoteHidden');
    code.xor_r(R.A);
    code.ld_de_a();
    code.inc_de();
    code.ld_de_a();
    code.inc_de();
    ldA(65);
    code.ld_de_a();
    code.inc_de();
    ldA(0x10);
    code.ld_de_a();
    code.inc_de();
    code.ret();

    // ------------------------------------------------------------------
    // Elevators and animated spikes.
    // ------------------------------------------------------------------
    // HL = ELEV_* parallel array entry for the current EV_SLOT.
    function elevPoint(base) {
      lda(V.EV_SLOT);
      code.ld_r_r(R.B, R.A);
      code.ld_hl_nn(base);
      code.ld_a_l();
      code.add_a_r(R.B);
      code.ld_l_a();
    }
    function elevLoad(base) {
      elevPoint(base);
      code.ld_a_hl();
    }
    function elevSave(base) {
      code.push_af();
      elevPoint(base);
      code.pop_af();
      code.ld_hl_a();
    }

    // Copy the raised or retracted spike art into the spike BG tile slot.
    code.label('SpikesUpFrame');
    code.ld_hl_nn('world_tiles');
    code.ld_de_nn(SPIKE_VRAM_ADDR);
    code.ld_bc_nn(SPIKE_UP_OFFSET);
    code.add_hl_rr(0);
    code.ld_bc_nn(16);
    code.jr('CopySpikeBytes');
    code.label('SpikesDownFrame');
    code.ld_hl_nn('world_tiles');
    code.ld_de_nn(SPIKE_VRAM_ADDR);
    code.ld_bc_nn(SPIKE_DOWN_OFFSET);
    code.add_hl_rr(0);
    code.ld_bc_nn(16);
    code.label('CopySpikeBytes');
    code.push_bc();
    code.call('WaitVramSafe');
    code.pop_bc();
    code.ld_a_hlplus();
    code.ld_de_a();
    code.inc_de();
    code.dec_bc();
    code.ld_r_r(R.A, R.B);
    code.or_r(R.C);
    code.jr('CopySpikeBytes', 'nz');
    code.ret();

    // Advance the spike cycle. Returns carry set when the spikes pop up under
    // the hero and hurt them.
    code.label('TickSpikes');
    lda(V.SPIKE_TICK);
    code.inc_a();
    code.cp_n(GBM.Model.SPIKE_PERIOD);
    code.jp('SpikeTickNoWrap', 'c');
    code.xor_r(R.A);
    code.label('SpikeTickNoWrap');
    sta(V.SPIKE_TICK);
    code.and_r(R.A);
    code.jp('SpikeTickDown', 'z');
    code.cp_n(GBM.Model.SPIKE_UP_AT);
    code.jp('SpikeTickRaise', 'z');
    code.and_r(R.A);
    code.ret();
    code.label('SpikeTickDown');
    code.call('SpikesDownFrame');
    code.and_r(R.A);
    code.ret();
    code.label('SpikeTickRaise');
    code.call('SpikesUpFrame');
    lda(V.PLAYER_Y);
    code.ld_r_r(R.B, R.A);
    lda(V.PLAYER_X);
    code.ld_r_r(R.C, R.A);
    code.call('GetMapTile');
    code.cp_n(GBM.Model.SPIKE_CODE);
    code.jp('SpikeTickSafe', 'nz');
    code.call('HurtHero');
    code.scf();
    code.ret();
    code.label('SpikeTickSafe');
    code.and_r(R.A);
    code.ret();

    // Record each elevator tile in the copied map shadow (up to ELEV_SLOTS).
    code.label('LoadElevators');
    code.ld_hl_nn(ELEV_DATA);
    code.ld_r_n(R.B, ELEV_SLOTS);
    code.label('ClearElevSlot');
    code.ld_hl_n(0xFF); // dir 0xFF = empty slot
    code.inc_hl_pair();
    code.dec_b();
    code.jp('ClearElevSlot', 'nz');
    code.ld_hl_nn(MAP_SHADOW);
    code.ld_r_n(R.D, 0); // y
    code.xor_r(R.A);
    code.ld_r_r(R.B, R.A); // next slot index
    code.label('ScanElevRow');
    code.ld_r_n(R.E, 0); // x
    code.label('ScanElevCell');
    code.ld_a_hl();
    code.cp_n(GBM.Model.ELEVATOR_CODE_BASE);
    code.jp('ScanElevNext', 'c');
    code.cp_n(GBM.Model.SPIKE_CODE);
    code.jp('ScanElevNext', 'nc');
    code.ld_r_r(R.C, R.A); // C = level tile code
    code.ld_a_b();
    code.cp_n(ELEV_SLOTS);
    code.jp('ScanElevNext', 'nc'); // no free slot: leave the tile still
    code.push_hl();
    // dir = (code - 19) >> 3
    code.ld_hl_nn(ELEV_DATA);
    code.ld_a_l();
    code.add_a_r(R.B);
    code.ld_l_a();
    code.ld_a_c();
    code.sub_n(GBM.Model.ELEVATOR_CODE_BASE);
    code.srl_a();
    code.srl_a();
    code.srl_a();
    code.ld_hl_a();
    // dist = ((code - 19) & 7) + 1
    code.ld_hl_nn(ELEV_DATA + 8);
    code.ld_a_l();
    code.add_a_r(R.B);
    code.ld_l_a();
    code.ld_a_c();
    code.sub_n(GBM.Model.ELEVATOR_CODE_BASE);
    code.and_n(7);
    code.inc_a();
    code.ld_hl_a();
    // x
    code.ld_hl_nn(ELEV_DATA + 16);
    code.ld_a_l();
    code.add_a_r(R.B);
    code.ld_l_a();
    code.ld_a_e();
    code.ld_hl_a();
    // y
    code.ld_hl_nn(ELEV_DATA + 24);
    code.ld_a_l();
    code.add_a_r(R.B);
    code.ld_l_a();
    code.ld_a_d();
    code.ld_hl_a();
    // offset = 0
    code.ld_hl_nn(ELEV_DATA + 32);
    code.ld_a_l();
    code.add_a_r(R.B);
    code.ld_l_a();
    code.xor_r(R.A);
    code.ld_hl_a();
    // sign = 0
    code.ld_hl_nn(ELEV_DATA + 40);
    code.ld_a_l();
    code.add_a_r(R.B);
    code.ld_l_a();
    code.xor_r(R.A);
    code.ld_hl_a();
    // under = 0
    code.ld_hl_nn(ELEV_DATA + 48);
    code.ld_a_l();
    code.add_a_r(R.B);
    code.ld_l_a();
    code.xor_r(R.A);
    code.ld_hl_a();
    code.pop_hl();
    code.inc_b();
    code.label('ScanElevNext');
    code.inc_hl_pair();
    code.inc_r(R.E);
    code.ld_a_e();
    code.cp_n(GBM.Model.LEVEL_WIDTH);
    code.jp('ScanElevCell', 'nz');
    code.inc_r(R.D);
    code.ld_a_d();
    code.cp_n(GBM.Model.LEVEL_HEIGHT);
    code.ret('z');
    code.jp('ScanElevRow');

    // One elevator tile step every ELEVATOR_STEP_FRAMES frames.
    code.label('TickElevators');
    lda(V.ELEV_TICK);
    code.inc_a();
    code.cp_n(GBM.Model.ELEVATOR_STEP_FRAMES);
    code.jp('ElevTickNoWrap', 'c');
    code.xor_r(R.A);
    code.label('ElevTickNoWrap');
    sta(V.ELEV_TICK);
    code.and_r(R.A);
    code.ret('nz');
    code.jp('UpdateElevators');

    // Move every active elevator one tile and carry the hero standing on it.
    // Returns carry set if the hero was hurt or left the level.
    code.label('UpdateElevators');
    code.xor_r(R.A);
    sta(V.EV_SLOT);
    code.label('ElevSlotLoop');
    lda(V.EV_SLOT);
    code.cp_n(ELEV_SLOTS);
    code.jp('ElevAllDone', 'nc');
    elevLoad(ELEV_DATA);
    code.cp_n(0xFF);
    code.jp('ElevNextSlot', 'z');
    sta(V.EV_DIR);
    elevLoad(ELEV_DATA + 8);
    sta(V.EV_DIST);
    elevLoad(ELEV_DATA + 16);
    sta(V.EV_X);
    elevLoad(ELEV_DATA + 24);
    sta(V.EV_Y);
    elevLoad(ELEV_DATA + 32);
    sta(V.EV_OFF);
    elevLoad(ELEV_DATA + 40);
    sta(V.EV_SIGN);
    elevLoad(ELEV_DATA + 48);
    sta(V.EV_UNDER);

    // EV_STEP = 1 when heading out (sign 0), 0 when heading back (sign 1).
    lda(V.EV_SIGN);
    code.and_r(R.A);
    code.jp('ElevMovingOut', 'z');
    code.xor_r(R.A);
    sta(V.EV_STEP);
    code.jp('ElevStepReady');
    code.label('ElevMovingOut');
    ldA(1);
    sta(V.EV_STEP);
    code.label('ElevStepReady');

    // Base delta from the direction: 0 up, 1 down, 2 left, 3 right.
    lda(V.EV_DIR);
    code.cp_n(0);
    code.jp('ElevDirUp', 'z');
    code.cp_n(1);
    code.jp('ElevDirDown', 'z');
    code.cp_n(2);
    code.jp('ElevDirLeft', 'z');
    ldA(1);
    sta(V.EV_MX);
    code.xor_r(R.A);
    sta(V.EV_MY);
    code.jp('ElevDirSet');
    code.label('ElevDirUp');
    code.xor_r(R.A);
    sta(V.EV_MX);
    ldA(2);
    sta(V.EV_MY);
    code.jp('ElevDirSet');
    code.label('ElevDirDown');
    code.xor_r(R.A);
    sta(V.EV_MX);
    ldA(1);
    sta(V.EV_MY);
    code.jp('ElevDirSet');
    code.label('ElevDirLeft');
    ldA(2);
    sta(V.EV_MX);
    code.xor_r(R.A);
    sta(V.EV_MY);
    code.label('ElevDirSet');

    // Heading back runs both deltas the other way.
    lda(V.EV_STEP);
    code.and_r(R.A);
    code.jp('ElevDeltasReady', 'nz');
    lda(V.EV_MX);
    code.and_r(R.A);
    code.jp('ElevInvMy', 'z');
    code.cp_n(1);
    code.jp('ElevMxMinus', 'nz');
    ldA(2);
    sta(V.EV_MX);
    code.jp('ElevInvMy');
    code.label('ElevMxMinus');
    ldA(1);
    sta(V.EV_MX);
    code.label('ElevInvMy');
    lda(V.EV_MY);
    code.and_r(R.A);
    code.jp('ElevDeltasReady', 'z');
    code.cp_n(1);
    code.jp('ElevMyMinus', 'nz');
    ldA(2);
    sta(V.EV_MY);
    code.jp('ElevDeltasReady');
    code.label('ElevMyMinus');
    ldA(1);
    sta(V.EV_MY);
    code.label('ElevDeltasReady');

    // Target cell = current cell + delta.
    lda(V.EV_X);
    sta(V.EV_NX);
    lda(V.EV_Y);
    sta(V.EV_NY);
    lda(V.EV_MX);
    code.and_r(R.A);
    code.jp('ElevNxDone', 'z');
    code.cp_n(1);
    code.jp('ElevNxMinus', 'nz');
    lda(V.EV_X);
    code.inc_a();
    sta(V.EV_NX);
    code.jp('ElevNxDone');
    code.label('ElevNxMinus');
    lda(V.EV_X);
    code.dec_a();
    sta(V.EV_NX);
    code.label('ElevNxDone');
    lda(V.EV_MY);
    code.and_r(R.A);
    code.jp('ElevNyDone', 'z');
    code.cp_n(1);
    code.jp('ElevNyMinus', 'nz');
    lda(V.EV_Y);
    code.inc_a();
    sta(V.EV_NY);
    code.jp('ElevNyDone');
    code.label('ElevNyMinus');
    lda(V.EV_Y);
    code.dec_a();
    sta(V.EV_NY);
    code.label('ElevNyDone');

    lda(V.EV_NX);
    code.cp_n(GBM.Model.LEVEL_WIDTH);
    code.jp('ElevBlocked', 'nc');
    lda(V.EV_NY);
    code.cp_n(GBM.Model.LEVEL_HEIGHT);
    code.jp('ElevBlocked', 'nc');

    // Is the hero standing on top of this elevator?
    code.xor_r(R.A);
    sta(V.EV_STAND);
    lda(V.PLAYER_X);
    code.ld_r_r(R.B, R.A);
    lda(V.EV_X);
    code.cp_r(R.B);
    code.jp('ElevStandDone', 'nz');
    lda(V.PLAYER_Y);
    code.inc_a();
    code.ld_r_r(R.B, R.A);
    lda(V.EV_Y);
    code.cp_r(R.B);
    code.jp('ElevStandDone', 'nz');
    ldA(1);
    sta(V.EV_STAND);
    code.label('ElevStandDone');

    // Riding hero: work out their target cell and make sure it is free.
    lda(V.EV_STAND);
    code.and_r(R.A);
    code.jp('ElevCheckTarget', 'z');
    lda(V.PLAYER_X);
    sta(V.EV_HX);
    lda(V.PLAYER_Y);
    sta(V.EV_HY);
    lda(V.EV_MX);
    code.and_r(R.A);
    code.jp('ElevHxDone', 'z');
    code.cp_n(1);
    code.jp('ElevHxMinus', 'nz');
    lda(V.PLAYER_X);
    code.inc_a();
    sta(V.EV_HX);
    code.jp('ElevHxDone');
    code.label('ElevHxMinus');
    lda(V.PLAYER_X);
    code.dec_a();
    sta(V.EV_HX);
    code.label('ElevHxDone');
    lda(V.EV_MY);
    code.and_r(R.A);
    code.jp('ElevHyDone', 'z');
    code.cp_n(1);
    code.jp('ElevHyMinus', 'nz');
    lda(V.PLAYER_Y);
    code.inc_a();
    sta(V.EV_HY);
    code.jp('ElevHyDone');
    code.label('ElevHyMinus');
    lda(V.PLAYER_Y);
    code.dec_a();
    sta(V.EV_HY);
    code.label('ElevHyDone');

    lda(V.EV_HX);
    code.cp_n(GBM.Model.LEVEL_WIDTH);
    code.jp('ElevBlocked', 'nc');
    lda(V.EV_HY);
    code.cp_n(GBM.Model.LEVEL_HEIGHT);
    code.jp('ElevBlocked', 'nc');

    // The hero may step into the cell this elevator is just leaving.
    lda(V.EV_HX);
    code.ld_r_r(R.B, R.A);
    lda(V.EV_X);
    code.cp_r(R.B);
    code.jp('ElevHeroSolid', 'nz');
    lda(V.EV_HY);
    code.ld_r_r(R.B, R.A);
    lda(V.EV_Y);
    code.cp_r(R.B);
    code.jp('ElevCheckTarget', 'z');

    code.label('ElevHeroSolid');
    lda(V.EV_HY);
    code.ld_r_r(R.B, R.A);
    lda(V.EV_HX);
    code.ld_r_r(R.C, R.A);
    code.call('GetMapTile');
    code.cp_n(GBM.Model.BG_BLOCK_CODE_BASE); // scenery: the hero passes
    code.jp('ElevHeroCheck', 'c');
    code.cp_n(GBM.Model.BG_BLOCK_CODE_BASE + GBM.Model.BG_TILE_COUNT);
    code.jp('ElevBlocked', 'nc');
    code.jp('ElevCheckTarget');
    code.label('ElevHeroCheck');
    code.call('IsSolidCode');
    code.jp('ElevBlocked', 'c');

    // The cell the elevator moves into may hold anything the hero could pass
    // through; only solid blocks, other elevators and spikes stop it.
    code.label('ElevCheckTarget');
    // An elevator must not move into the hero unless it is carrying them.
    lda(V.EV_STAND);
    code.and_r(R.A);
    code.jp('ElevTargetCell', 'nz');
    lda(V.EV_NX);
    code.ld_r_r(R.B, R.A);
    lda(V.PLAYER_X);
    code.cp_r(R.B);
    code.jp('ElevTargetCell', 'nz');
    lda(V.EV_NY);
    code.ld_r_r(R.B, R.A);
    lda(V.PLAYER_Y);
    code.cp_r(R.B);
    code.jp('ElevBlocked', 'z');

    code.label('ElevTargetCell');
    lda(V.EV_NY);
    code.ld_r_r(R.B, R.A);
    lda(V.EV_NX);
    code.ld_r_r(R.C, R.A);
    code.call('GetMapTile');
    sta(V.EV_TARGET);
    code.and_r(R.A);
    code.jp('ElevTargetClear', 'z'); // empty cell
    code.cp_n(GBM.Model.BG_BLOCK_CODE_BASE);
    code.jp('ElevTargetSolid', 'c');
    code.cp_n(GBM.Model.BG_BLOCK_CODE_BASE + GBM.Model.BG_TILE_COUNT);
    code.jp('ElevTargetClear', 'c'); // background scenery
    code.jp('ElevBlocked', 'nc');
    code.label('ElevTargetSolid');
    code.call('IsSolidCode');
    code.jp('ElevBlocked', 'c');
    code.label('ElevTargetClear');

    // Move: restore anything behind the old cell, then place the elevator in the new cell.
    lda(V.EV_Y);
    code.ld_r_r(R.B, R.A);
    lda(V.EV_X);
    code.ld_r_r(R.C, R.A);
    code.call('GetMapTile');
    lda(V.EV_UNDER);
    code.ld_hl_a();
    lda(V.EV_UNDER);
    code.call('CodeToTile');
    code.call('SetVramTile');

    // Remember the background under the new cell for when the elevator moves on.
    lda(V.EV_TARGET);
    elevSave(ELEV_DATA + 48);
    lda(V.EV_NY);
    code.ld_r_r(R.B, R.A);
    lda(V.EV_NX);
    code.ld_r_r(R.C, R.A);
    code.call('GetMapTile');
    ldA(GBM.Model.ELEVATOR_SHADOW_CODE);
    code.ld_hl_a();
    ldA(GBM.Model.ELEVATOR_TILE);
    code.call('SetVramTile');

    // Store the new position.
    lda(V.EV_NX);
    elevSave(ELEV_DATA + 16);
    lda(V.EV_NY);
    elevSave(ELEV_DATA + 24);

    // Advance the offset and flip the sign at either end of the run.
    lda(V.EV_STEP);
    code.and_r(R.A);
    code.jp('ElevMoveBack', 'z');
    lda(V.EV_OFF);
    code.inc_a();
    sta(V.EV_OFF);
    elevSave(ELEV_DATA + 32);
    lda(V.EV_OFF);
    code.ld_r_r(R.B, R.A);
    lda(V.EV_DIST);
    code.cp_r(R.B);
    code.jp('ElevSignZero', 'nz');
    ldA(1);
    code.jp('ElevStoreSign');
    code.label('ElevSignZero');
    code.xor_r(R.A);
    code.jp('ElevStoreSign');
    code.label('ElevMoveBack');
    lda(V.EV_OFF);
    code.dec_a();
    sta(V.EV_OFF);
    elevSave(ELEV_DATA + 32);
    lda(V.EV_OFF);
    code.and_r(R.A);
    code.jp('ElevSignOne', 'nz');
    code.xor_r(R.A);
    code.jp('ElevStoreSign');
    code.label('ElevSignOne');
    ldA(1);
    code.label('ElevStoreSign');
    elevSave(ELEV_DATA + 40);

    // Carry the hero along, then let the new tile trigger notes or hazards.
    lda(V.EV_STAND);
    code.and_r(R.A);
    code.jp('ElevNextSlot', 'z');
    lda(V.EV_HX);
    sta(V.PLAYER_X);
    lda(V.EV_HY);
    sta(V.PLAYER_Y);
    lda(V.PLAYER_Y);
    code.ld_r_r(R.B, R.A);
    lda(V.PLAYER_X);
    code.ld_r_r(R.C, R.A);
    code.call('TouchHeroTile');
    code.ret('c');
    code.jp('ElevNextSlot');

    // Blocked: reverse only when there is room to travel the other way.
    code.label('ElevBlocked');
    lda(V.EV_STEP);
    code.and_r(R.A);
    code.jp('ElevBlockedBack', 'z');
    lda(V.EV_OFF);
    code.and_r(R.A);
    code.jp('ElevNextSlot', 'z');
    ldA(1);
    code.jp('ElevSaveFlip');
    code.label('ElevBlockedBack');
    lda(V.EV_OFF);
    code.ld_r_r(R.B, R.A);
    lda(V.EV_DIST);
    code.cp_r(R.B);
    code.jp('ElevNextSlot', 'z');
    code.xor_r(R.A);
    code.label('ElevSaveFlip');
    elevSave(ELEV_DATA + 40);

    code.label('ElevNextSlot');
    lda(V.EV_SLOT);
    code.inc_a();
    sta(V.EV_SLOT);
    code.jp('ElevSlotLoop');

    code.label('ElevAllDone');
    code.and_r(R.A);
    code.ret();

    // ------------------------------------------------------------------
    // Sound: Game Boy APU.
    // ------------------------------------------------------------------
    code.label('SoundInit');
    code.xor_r(R.A);
    code.ldh_n_a(0x26); // NR52 power off
    ldA(0x80);
    code.ldh_n_a(0x26); // NR52 power on
    ldA(0x77);
    code.ldh_n_a(0x24); // NR50 master volume
    ldA(0xFF);
    code.ldh_n_a(0x25); // NR51 all channels routed
    code.xor_r(R.A);
    [0x10, 0x11, 0x12, 0x13, 0x14, 0x16, 0x17, 0x18, 0x19, 0x20, 0x21, 0x22, 0x23].forEach(function (reg) {
      code.ldh_n_a(reg);
    });
    ldA(0x80);
    code.ldh_n_a(0x11); // pulse 1: 50% duty
    code.ldh_n_a(0x16); // pulse 2: 50% duty
    code.ret();

    code.label('SoundUpdate');
    lda(V.SND_ON);
    code.and_r(R.A);
    code.ret('z');
    lda(V.SND_TICK);
    code.inc_a();
    sta(V.SND_TICK);
    code.ld_r_r(R.B, R.A);
    ldA(stepFrames);
    code.cp_r(R.B);
    code.ret('nz');
    code.xor_r(R.A);
    sta(V.SND_TICK);
    code.call('SoundStep');
    code.ret();

    code.label('SoundStep');
    // Advance the melody index through all TUNE_STEPS steps.
    lda(V.SND_STEP);
    code.inc_a();
    code.and_n(GBM.Model.TUNE_STEPS - 1);
    sta(V.SND_STEP);

    // D = hold flag for this step (0 pluck, 1 held).
    code.ld_r_r(R.C, R.A);
    code.ld_r_n(R.B, 0);
    code.ld_hl_nn('hold_table');
    code.add_hl_rr(0);
    code.ld_a_hl();
    code.ld_r_r(R.D, R.A);

    // Melody note lookup.
    code.ld_hl_nn('melody_table');
    code.add_hl_rr(0);
    code.ld_a_hl();
    code.and_r(R.A);
    code.jp('MelodyRest', 'z');

    // A = note index (1..15). Frequency table entries are 2 bytes each.
    code.add_a_r(R.A);
    code.ld_r_r(R.C, R.A);
    code.ld_r_n(R.B, 0);
    code.ld_hl_nn('freq_table');
    code.add_hl_rr(0);
    code.ld_a_hl();
    code.ldh_n_a(0x13); // NR13 frequency low

    // Held steps keep the starting volume but decay much slower.
    code.ld_a_d();
    sta(V.MELODY_HOLD);
    code.and_r(R.A);
    code.jp('MelodyHeldEnv', 'nz');
    ldA(0xC1); // pluck: volume 12, decay pace 1
    code.jp('MelodySetEnv');
    code.label('MelodyHeldEnv');
    ldA(0xC4); // held: volume 12, decay pace 4 (about 0.75 s)
    code.label('MelodySetEnv');
    code.ldh_n_a(0x12); // NR12 envelope

    code.inc_hl_pair();
    code.ld_a_hl();
    code.or_n(0x80); // trigger + frequency high
    code.ldh_n_a(0x14);
    code.jp('MelodyDone');

    code.label('MelodyRest');
    lda(V.MELODY_HOLD);
    code.and_r(R.A);
    code.jp('MelodyDone', 'nz'); // let a held note ring through rests
    code.xor_r(R.A);
    code.ldh_n_a(0x12); // volume 0
    ldA(0x80);
    code.ldh_n_a(0x14); // trigger silent note

    code.label('MelodyDone');
    // Bass: pulse 2 plays the next of the four bass notes on each armed step.
    lda(V.SND_STEP);
    code.ld_r_r(R.C, R.A);
    code.ld_r_n(R.B, 0);
    code.ld_hl_nn('bass_trigger_table');
    code.add_hl_rr(0);
    code.ld_a_hl();
    code.and_r(R.A);
    code.jp('SoundNoBass', 'z');

    // C = current bass slot (0..3); advance the slot for the next trigger.
    lda(V.BASS_INDEX);
    code.ld_r_r(R.C, R.A);
    code.inc_a();
    code.and_n(0x03);
    sta(V.BASS_INDEX);

    // Each bass table entry is 2 bytes (frequency low/high).
    code.ld_a_c();
    code.add_a_r(R.A);
    code.ld_r_r(R.C, R.A);
    code.ld_r_n(R.B, 0);
    code.ld_hl_nn('bass_table');
    code.add_hl_rr(0);
    code.ld_a_hl();
    code.ldh_n_a(0x18); // NR23 frequency low
    ldA(0xA2); // volume 10, decay pace 2
    code.ldh_n_a(0x17); // NR22 envelope
    code.inc_hl_pair();
    code.ld_a_hl();
    code.or_n(0x80);
    code.ldh_n_a(0x19); // NR24 trigger
    code.label('SoundNoBass');
    code.ret();

    code.label('SfxStart');
    ldA(0x2B);
    code.ldh_n_a(0x22); // NR43 high noise clock
    ldA(0xF1); // volume 15, decay pace 1
    code.ldh_n_a(0x21); // NR42 envelope
    ldA(0x80);
    code.ldh_n_a(0x23); // NR44 trigger
    code.ret();

    code.label('SfxCatch');
    ldA(0x2C);
    code.ldh_n_a(0x22);
    ldA(0xE1);
    code.ldh_n_a(0x21);
    ldA(0x80);
    code.ldh_n_a(0x23);
    code.ret();

    code.label('SfxMiss');
    ldA(0x5A);
    code.ldh_n_a(0x22);
    ldA(0xE2);
    code.ldh_n_a(0x21);
    ldA(0x80);
    code.ldh_n_a(0x23);
    code.ret();

    // ------------------------------------------------------------------
    // Data helpers
    // ------------------------------------------------------------------
    code.label('CopyBytes');
    // HL = source, DE = destination, BC = count
    code.ld_a_hlplus(); // A = [HL+]
    code.ld_de_a(); // [DE] = A
    code.inc_de();
    code.dec_bc();
    code.ld_r_r(R.A, R.B);
    code.or_r(R.C);
    code.jr('CopyBytes', 'nz');
    code.ret();

    code.label('FillZero');
    // HL = destination, BC = count
    code.xor_r(R.A);
    code.label('FillZeroLoop');
    code.ld_hlplus_a();
    code.dec_bc();
    code.ld_r_r(R.A, R.B);
    code.or_r(R.C);
    code.jr('FillZeroDone', 'z');
    code.xor_r(R.A);
    code.jr('FillZeroLoop');
    code.label('FillZeroDone');
    code.ret();
  }

  function put(rom, addr, data) {
    for (var i = 0; i < data.length; i++) {
      if (addr + i >= rom.length) throw new Error('Data table overflows the ROM at 0x' + (addr + i).toString(16));
      rom[addr + i] = data[i] & 0xFF;
    }
  }

  function writeData(rom, model) {
    put(rom, DATA.font_tiles, model.fontTiles);
    put(rom, DATA.player_tile, model.playerTileBytes);
    put(rom, DATA.note_tile, model.noteTileBytes);
    put(rom, DATA.freq_table, model.freqTable);
    put(rom, DATA.hold_table, model.holdTable);
    put(rom, DATA.bass_table, model.bassTable);
    put(rom, DATA.bass_trigger_table, model.bassTriggerTable);
    put(rom, DATA.melody_table, model.melodyTable);
    put(rom, DATA.status_title, model.statusTitle);
    put(rom, DATA.status_play, model.statusPlay);
    put(rom, DATA.row1_title, model.row1Title);
    put(rom, DATA.row1_level, model.row1Level);
    put(rom, DATA.row1_win, model.row1Win);
    put(rom, DATA.row2_win, model.row2Win);
    put(rom, DATA.row1_over, model.row1Over);
    put(rom, DATA.row2_over, model.row2Over);
    put(rom, DATA.row3_over, model.row3Over);
    put(rom, DATA.row4_over, model.row4Over);
    put(rom, DATA.controls_row, model.controlsRow);
    put(rom, DATA.bg_map, model.bgMap);
    put(rom, DATA.dma_routine, model.dmaRoutine);
    put(rom, DATA.world_tiles, model.worldTiles);
    put(rom, DATA.actor_tiles, model.actorTiles);
    put(rom, DATA.bg_tiles, model.bgTiles);
    put(rom, DATA.bullet_tile, model.bulletTileBytes);
    put(rom, DATA.tall_hero_tiles, model.tallHeroTiles);
    for (var lm = 0; lm < model.levels.length; lm++) {
      var base = DATA.level_maps + lm * LEVEL_MAP_STRIDE;
      for (var y = 0; y < GBM.Model.LEVEL_HEIGHT; y++) {
        for (var x = 0; x < GBM.Model.LEVEL_WIDTH; x++) {
          rom[base + y * GBM.Model.LEVEL_WIDTH + x] = model.levels[lm][y][x] & 0xFF;
        }
      }
    }
    put(rom, DATA.level_starts, model.levelStarts);
    put(rom, DATA.level_enemies, model.levelEnemies);
  }

  function writeHeader(rom, model, labels) {
    // Entry point at 0x0100: NOP; JP 0x0150.
    rom[0x100] = 0x00;
    rom[0x101] = 0xC3;
    rom[0x102] = 0x50;
    rom[0x103] = 0x01;
    put(rom, 0x104, LOGO);

    var titleBytes = GBM.font.titleHeaderBytes(model.title);
    for (var i = 0; i < 15; i++) rom[0x134 + i] = titleBytes[i] || 0;
    rom[0x143] = 0x00; // DMG (not CGB)
    rom[0x144] = 0x00; // new licensee code
    rom[0x145] = 0x00;
    rom[0x146] = 0x00; // SGB flag
    rom[0x147] = 0x03; // MBC1 + RAM + BATTERY
    rom[0x148] = 0x00; // 32 KB
    rom[0x149] = 0x02; // 8 KB battery-backed RAM
    rom[0x14A] = 0x01; // non-Japanese
    rom[0x14B] = 0x00; // old licensee: none
    rom[0x14C] = 0x00; // mask ROM version
    rom[0x14D] = headerChecksum(rom);
  }

  function patchVectors(rom, labels) {
    if (labels.VBlankISR == null) throw new Error('Cannot patch VBlank vector: label missing');
    if (labels.STATISR == null) throw new Error('Cannot patch LCD STAT vector: label missing');
    rom[0x40] = 0xC3;
    rom[0x41] = labels.VBlankISR & 0xFF;
    rom[0x42] = (labels.VBlankISR >>> 8) & 0xFF;
    rom[0x48] = 0xC3;
    rom[0x49] = labels.STATISR & 0xFF;
    rom[0x4A] = (labels.STATISR >>> 8) & 0xFF;
    // Unused interrupt vectors simply return.
    rom[0x50] = 0xD9;
    rom[0x58] = 0xD9;
    rom[0x60] = 0xD9;
  }

  function finishChecksums(rom) {
    rom[0x14D] = headerChecksum(rom);
    var sum = 0;
    for (var i = 0; i < rom.length; i++) {
      if (i === 0x14E || i === 0x14F) continue;
      sum = (sum + rom[i]) & 0xFFFF;
    }
    rom[0x14E] = (sum >>> 8) & 0xFF;
    rom[0x14F] = sum & 0xFF;
  }

  function headerChecksum(rom) {
    var x = 0;
    for (var i = 0x134; i <= 0x14C; i++) {
      x = (x - rom[i] - 1) & 0xFF;
    }
    return x;
  }

  function containsBytes(haystack, needle) {
    if (!needle.length || haystack.length < needle.length) return false;
    outer: for (var i = 0; i <= haystack.length - needle.length; i++) {
      for (var j = 0; j < needle.length; j++) {
        if (haystack[i + j] !== needle[j]) continue outer;
      }
      return true;
    }
    return false;
  }

  function hex2(n) { return ('0' + (n & 0xFF).toString(16).toUpperCase()).slice(-2); }
  function hex4(n) { return ('000' + (n & 0xFFFF).toString(16).toUpperCase()).slice(-4); }

  GBM.DATA_ADDRESSES = DATA;
  GBM.buildRom = buildRom;
})(window);

/* GB maker: builds a real 32 KB Game Boy ROM from the shared model. */
(function (global) {
  'use strict';

  var GBM = global.GBM = global.GBM || {};
  var DATA = {
    font_tiles: 0x6000,
    player_tile: 0x6400,
    note_tile: 0x6410,
    freq_table: 0x6430,
    bass_table: 0x6450,
    melody_table: 0x6460,
    status_title: 0x6470,
    status_play: 0x6484,
    row1_title: 0x6498,
    row1_over: 0x64AC,
    row2_over: 0x64C0,
    controls_row: 0x64D4,
    bass_trigger_table: 0x64E8,
    bg_map: 0x6500,
    dma_routine: 0x6900,
    row1_level: 0x6920,
    row1_win: 0x6934,
    level_tiles: 0x6960,
    level_maps: 0x6A00,
    level_starts: 0x6D60
  };

  var LEVEL_MAP_STRIDE = 0x120;
  var MAP_SHADOW = 0xC200;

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
    START_Y: 0xC01B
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
    if (0x150 + codeLength > DATA.font_tiles) {
      throw new Error('Program is too large for the cartridge data area (' + codeLength + ' bytes)');
    }

    // Sound engine presence checks: these are real opcodes we must emit.
    var mustContain = [
      { name: 'sound power NR52', bytes: [0xE0, 0x26] },
      { name: 'master volume NR50', bytes: [0xE0, 0x24] },
      { name: 'panning NR51', bytes: [0xE0, 0x25] },
      { name: 'melody trigger NR14', bytes: [0xE0, 0x14] },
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
    if (model.melodyTable.length !== 16) throw new Error('The tune table must be 16 steps');
    if (model.freqTable.length !== 32) throw new Error('The frequency table must hold 16 notes');
    if (model.bassTable.length !== 8) throw new Error('The bass note table must hold 4 notes');
    if (model.bassTriggerTable.length !== 16) throw new Error('The bass trigger table must hold 16 steps');
    if (!model.levels || model.levels.length !== 3) throw new Error('The ROM needs three level maps');
    if (!model.levelBgMaps || model.levelBgMaps.length !== 3) throw new Error('The level maps did not convert');
    if (model.levelBgMaps[0].length !== 280) throw new Error('Each level map must be 20 by 14 tiles');
    if (model.levelStarts.length !== 6) throw new Error('Each level needs a start position');
    if (model.levelTiles.length !== 64) throw new Error('The level tile set must hold four tiles');
    if (model.fontTiles.length !== 59 * 16) throw new Error('The font tile table is incomplete');
    if (model.playerTileBytes.length !== 16 || model.noteTileBytes.length !== 16) {
      throw new Error('Sprite tiles must be 16 bytes each');
    }
    if (rom[0x100] !== 0x00 || rom[0x101] !== 0xC3 || rom[0x102] !== 0x50 || rom[0x103] !== 0x01) {
      throw new Error('Cartridge entry point is corrupt');
    }
    if (rom[0x40] !== 0xC3) throw new Error('VBlank interrupt vector is missing');
    if (rom[0x14D] !== headerChecksum(rom)) throw new Error('Header checksum mismatch');

    checks.asm = true;
    checks.header = true;
    checks.tune = true;
    checks.sound = true;
    checks.sprites = true;

    var bassArmed = 0;
    for (var bi = 0; bi < 16; bi++) if (model.bassTriggers[bi]) bassArmed++;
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
          if (code === 2) notes++;
          else if (code === 3) hazards++;
          else if (code === 4) exits++;
          else if (code === 5) starts++;
        }
      }
      return 'L' + (index + 1) + ' (' + notes + ' notes, ' + hazards + ' hazards, ' + starts + ' start, ' + exits + ' exit)';
    }).join(' | ');
    var stepFrames = Math.max(5, Math.min(12, Math.round(896 / model.bpm)));
    log.push('GBM-1 ROM BUILDER');
    log.push('Title: ' + model.title);
    log.push('Cartridge: ROM ONLY | 32 KB | DMG');
    log.push('Theme: ' + model.theme.label + ' | BGP 0x' + hex2(model.theme.bgp) + ' | OBP 0x' + hex2(model.theme.obp));
    log.push('Entry point: 0x0100 -> 0x0150');
    log.push('Program: ' + codeLength + ' bytes at 0x0150-0x' + hex4(0x150 + codeLength - 1));
    log.push('Data: 0x6000-0x6D65 (font, sprites, levels, tune, bass, rows, BG map)');
    log.push('Levels: ' + levelSummary);
    log.push('Tune: 16 steps | ' + model.bpm + ' BPM | ' + stepFrames + ' frames/step');
    log.push('Bass: ' + bassNames + ' | ' + bassArmed + ' trigger steps');
    log.push('Pace: ' + model.difficulty.label + ' | ' + model.difficulty.moveDelay + ' frames/step');
    log.push('Sound: NR52 power, NR50/NR51 mix, pulse 1 melody, pulse 2 bass, noise ch4 SFX');
    log.push('Sprites: player tile 64, level tiles 60-63, OAM shadow at 0xC100, HRAM DMA at 0xFF80');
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
    var moveDelay = model.difficulty.moveDelay;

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
    copyBlock('level_tiles', 0x83C0, 64);
    copyBlock('player_tile', 0x8400, 16);
    copyBlock('note_tile', 0x8410, 16);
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
      V.START_X, V.START_Y
    ].forEach(function (addr) { sta(addr); });

    ldA(3);
    sta(V.LIVES);
    ldA(0x3F);
    sta(V.RAND_SEED);
    ldA(0xFF); // first SoundStep increment wraps to step 0
    sta(V.SND_STEP);
    ldA(1);
    sta(V.SND_ON);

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
    code.call('GameOverState');
    code.jp('UpdateRender');
    code.label('UpdateTitle');
    code.call('TitleState');
    code.jp('UpdateRender');
    code.label('UpdatePlaying');
    code.call('PlayingState');
    code.label('UpdateRender');
    code.call('RenderSprites');
    code.ret();

    code.label('TitleState');
    lda(V.INPUT);
    code.and_n(0x90); // A or Start
    code.ret('z');
    code.call('StartGame');
    code.ret();

    code.label('GameOverState');
    lda(V.INPUT);
    code.and_n(0x90); // A or Start
    code.ret('z');
    code.call('StartGame');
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
    // Playing: tile-by-tile movement over the loaded level map.
    // ------------------------------------------------------------------
    code.label('PlayingState');
    lda(V.MOVE_DELAY);
    code.and_r(R.A);
    code.jp('PlayCheckInput', 'z');
    code.dec_a();
    sta(V.MOVE_DELAY);
    code.ret();

    code.label('PlayCheckInput');
    lda(V.INPUT);
    code.and_n(0x01);
    code.jp('TryMoveRight', 'nz');
    lda(V.INPUT);
    code.and_n(0x02);
    code.jp('TryMoveLeft', 'nz');
    lda(V.INPUT);
    code.and_n(0x04);
    code.jp('TryMoveUp', 'nz');
    lda(V.INPUT);
    code.and_n(0x08);
    code.jp('TryMoveDown', 'nz');
    code.ret();

    code.label('TryMoveRight');
    lda(V.PLAYER_X);
    code.inc_a();
    code.ld_c_a();
    lda(V.PLAYER_Y);
    code.ld_b_a();
    code.call('AttemptMove');
    code.ret();

    code.label('TryMoveLeft');
    lda(V.PLAYER_X);
    code.dec_a();
    code.ld_c_a();
    lda(V.PLAYER_Y);
    code.ld_b_a();
    code.call('AttemptMove');
    code.ret();

    code.label('TryMoveUp');
    lda(V.PLAYER_Y);
    code.dec_a();
    code.ld_b_a();
    lda(V.PLAYER_X);
    code.ld_c_a();
    code.call('AttemptMove');
    code.ret();

    code.label('TryMoveDown');
    lda(V.PLAYER_Y);
    code.inc_a();
    code.ld_b_a();
    lda(V.PLAYER_X);
    code.ld_c_a();
    code.call('AttemptMove');
    code.ret();

    code.label('AttemptMove');
    code.ld_a_b();
    code.cp_n(GBM.Model.LEVEL_HEIGHT);
    code.jp('MoveBlocked', 'nc');
    code.ld_a_c();
    code.cp_n(GBM.Model.LEVEL_WIDTH);
    code.jp('MoveBlocked', 'nc');

    code.call('GetMapTile');
    code.cp_n(61); // wall
    code.jp('MoveBlocked', 'z');
    code.cp_n(60); // note
    code.jp('MoveNote', 'z');
    code.cp_n(62); // hazard
    code.jp('MoveHazard', 'z');
    code.cp_n(63); // exit
    code.jp('MoveExit', 'z');
    code.jp('MoveOntoCell');

    code.label('MoveBlocked');
    ldA(moveDelay);
    sta(V.MOVE_DELAY);
    code.ret();

    code.label('MoveOntoCell');
    code.ld_a_c();
    sta(V.PLAYER_X);
    code.ld_a_b();
    sta(V.PLAYER_Y);
    ldA(moveDelay);
    sta(V.MOVE_DELAY);
    code.ret();

    code.label('MoveNote');
    code.xor_r(R.A);
    code.ld_hl_a(); // clear the note in the map shadow
    code.call('ClearVramTile');
    code.call('MoveOntoCell');
    code.call('ScoreUp');
    code.call('UpdateScoreDigits');
    code.call('SfxCatch');
    code.ret();

    code.label('MoveHazard');
    code.call('LoseLife');
    lda(V.GAME_STATE);
    code.cp_n(1);
    code.ret('nz');
    lda(V.START_X);
    sta(V.PLAYER_X);
    lda(V.START_Y);
    sta(V.PLAYER_Y);
    ldA(moveDelay);
    sta(V.MOVE_DELAY);
    code.ret();

    code.label('MoveExit');
    code.call('AdvanceLevel');
    code.ret();

    // Read the map shadow at (B = row, C = column); A = tile, HL = shadow cell.
    code.label('GetMapTile');
    code.ld_a_b();
    code.sla_a();
    code.sla_a();
    code.sla_a();
    code.sla_a();
    code.ld_l_a();
    code.ld_r_n(R.H, 0);
    code.ld_a_b();
    code.sla_a();
    code.sla_a();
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

    // Clear the visible BG tile at (B = row, C = column).
    code.label('ClearVramTile');
    code.ld_a_b();
    code.ld_l_a();
    code.ld_r_n(R.H, 0);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.add_hl_rr(2);
    code.ld_a_c();
    code.ld_e_a();
    code.ld_r_n(R.D, 0);
    code.add_hl_rr(1);
    code.ld_de_nn(0x9840);
    code.add_hl_rr(1);
    code.ld_hl_n(0);
    code.ret();

    // Copy 14 rows of 20 tiles from the WRAM shadow (HL) to BG rows 3..16.
    code.label('CopyLevelToVram');
    code.ld_de_nn(0x9840);
    code.ld_r_n(R.B, 14);
    code.label('CopyLevelRow');
    code.push_bc();
    code.ld_r_n(R.C, 20);
    code.label('CopyLevelBytes');
    code.ld_a_hlplus();
    code.ld_de_a();
    code.inc_de();
    code.dec_c();
    code.jr('CopyLevelBytes', 'nz');
    for (var pad = 0; pad < 12; pad++) code.inc_de();
    code.pop_bc();
    code.dec_b();
    code.jr('CopyLevelRow', 'nz');
    code.ret();

    // Load LEVEL_INDEX: copy the map to VRAM + shadow and set the start tile.
    code.label('LoadLevel');
    lda(V.LEVEL_INDEX);
    code.ld_r_r(R.H, R.A);
    code.ld_r_n(R.L, 0);
    code.sla_a();
    code.sla_a();
    code.sla_a();
    code.sla_a();
    code.sla_a();
    code.ld_e_a();
    code.ld_r_n(R.D, 0);
    code.add_hl_rr(1);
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
    code.ld_bc_nn(280);
    code.call('CopyBytes');
    code.ld_hl_nn(MAP_SHADOW);
    code.call('CopyLevelToVram');

    copyBlock('row1_level', 0x9820, 20);
    copyBlock('status_play', 0x9840, 20);
    lda(V.LEVEL_INDEX);
    code.add_a_n(18);
    sta(0x982C); // LEVEL n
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

    ldA(0x93);
    code.ldh_n_a(0x40);
    code.xor_r(R.A);
    code.ldh_n_a(0x0F);
    code.ei();
    code.ret();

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
    code.call('ShowWin');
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
    lda(V.SCORE);
    code.add_a_n(17);
    sta(0x9846);
    lda(V.SCORE + 1);
    code.add_a_n(17);
    sta(0x9847);
    lda(V.SCORE + 2);
    code.add_a_n(17);
    sta(0x9848);
    code.ret();

    code.label('UpdateLivesDigit');
    lda(V.LIVES);
    code.add_a_n(17);
    sta(0x9850); // row 2, col 16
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

    // No lives left: game over.
    ldA(2);
    sta(V.GAME_STATE);
    code.xor_r(R.A);
    sta(V.SND_ON); // stop the tune loop
    code.ldh_n_a(0x12); // silence pulse 1
    ldA(0x80);
    code.ldh_n_a(0x14);
    code.xor_r(R.A);
    code.ldh_n_a(0x17); // silence pulse 2
    ldA(0x80);
    code.ldh_n_a(0x19);
    code.call('ShowGameOver');
    code.ret();

    code.label('ShowGameOver');
    copyBlock('row1_over', 0x9820, 20);
    copyBlock('row2_over', 0x9840, 20);
    lda(V.SCORE);
    code.add_a_n(17);
    sta(0x9831); // row 1, col 17
    lda(V.SCORE + 1);
    code.add_a_n(17);
    sta(0x9832);
    lda(V.SCORE + 2);
    code.add_a_n(17);
    sta(0x9833);
    code.ret();

    code.label('ShowWin');
    copyBlock('row1_win', 0x9820, 20);
    copyBlock('row2_over', 0x9840, 20);
    lda(V.SCORE);
    code.add_a_n(17);
    sta(0x9831); // row 1, col 17
    lda(V.SCORE + 1);
    code.add_a_n(17);
    sta(0x9832);
    lda(V.SCORE + 2);
    code.add_a_n(17);
    sta(0x9833);
    code.ret();

    // ------------------------------------------------------------------
    // Sprites: player tile 64, note tile 65, OAM shadow at 0xC100.
    // ------------------------------------------------------------------
    code.label('RenderSprites');
    code.ld_de_nn(0xC100);
    lda(V.GAME_STATE);
    code.cp_n(1);
    code.jp('PlayerHidden', 'nz');
    lda(V.PLAYER_Y);
    code.sla_a();
    code.sla_a();
    code.sla_a();
    code.add_a_n(40); // screen Y = 24 + tileY * 8, plus OAM offset 16
    code.ld_de_a();
    code.inc_de();
    lda(V.PLAYER_X);
    code.sla_a();
    code.sla_a();
    code.sla_a();
    code.add_a_n(8);
    code.ld_de_a();
    code.inc_de();
    ldA(64);
    code.ld_de_a();
    code.inc_de();
    code.xor_r(R.A); // attr 0: OBP0
    code.ld_de_a();
    code.inc_de();
    code.ret();

    code.label('PlayerHidden');
    code.xor_r(R.A);
    code.ld_de_a(); // Y=0 hides the sprite
    code.inc_de();
    code.ld_de_a(); // X=0
    code.inc_de();
    ldA(64);
    code.ld_de_a();
    code.inc_de();
    code.xor_r(R.A);
    code.ld_de_a();
    code.inc_de();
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
    // Advance the 16-step melody index.
    lda(V.SND_STEP);
    code.inc_a();
    code.and_n(0x0F);
    sta(V.SND_STEP);

    // Melody note lookup.
    code.ld_r_r(R.C, R.A);
    code.ld_r_n(R.B, 0);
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
    ldA(0xC1); // volume 12, decay pace 1
    code.ldh_n_a(0x12); // NR12 envelope
    code.inc_hl_pair();
    code.ld_a_hl();
    code.or_n(0x80); // trigger + frequency high
    code.ldh_n_a(0x14);
    code.jp('MelodyDone');

    code.label('MelodyRest');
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
    put(rom, DATA.bass_table, model.bassTable);
    put(rom, DATA.bass_trigger_table, model.bassTriggerTable);
    put(rom, DATA.melody_table, model.melodyTable);
    put(rom, DATA.status_title, model.statusTitle);
    put(rom, DATA.status_play, model.statusPlay);
    put(rom, DATA.row1_title, model.row1Title);
    put(rom, DATA.row1_level, model.row1Level);
    put(rom, DATA.row1_win, model.row1Win);
    put(rom, DATA.row1_over, model.row1Over);
    put(rom, DATA.row2_over, model.row2Over);
    put(rom, DATA.controls_row, model.controlsRow);
    put(rom, DATA.bg_map, model.bgMap);
    put(rom, DATA.dma_routine, model.dmaRoutine);
    put(rom, DATA.level_tiles, model.levelTiles);
    for (var lm = 0; lm < model.levelBgMaps.length; lm++) {
      put(rom, DATA.level_maps + lm * LEVEL_MAP_STRIDE, model.levelBgMaps[lm]);
    }
    put(rom, DATA.level_starts, model.levelStarts);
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
    rom[0x147] = 0x00; // ROM ONLY
    rom[0x148] = 0x00; // 32 KB
    rom[0x149] = 0x00; // no RAM
    rom[0x14A] = 0x01; // non-Japanese
    rom[0x14B] = 0x00; // old licensee: none
    rom[0x14C] = 0x00; // mask ROM version
    rom[0x14D] = headerChecksum(rom);
  }

  function patchVectors(rom, labels) {
    if (labels.VBlankISR == null) throw new Error('Cannot patch VBlank vector: label missing');
    rom[0x40] = 0xC3;
    rom[0x41] = labels.VBlankISR & 0xFF;
    rom[0x42] = (labels.VBlankISR >>> 8) & 0xFF;
    // Unused interrupt vectors simply return.
    rom[0x48] = 0xD9;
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

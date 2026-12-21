/* GB maker: a small, explicit SM83 code emitter with label fixups.
   No parser, no magic: each helper writes real Game Boy opcodes. */
(function (global) {
  'use strict';

  var GBM = global.GBM = global.GBM || {};

  var REG = { B: 0, C: 1, D: 2, E: 3, H: 4, L: 5, HL: 6, A: 7 };
  var RR = { BC: 0, DE: 1, HL: 2, SP: 3, AF: 3 };
  var COND = { NZ: 0, Z: 1, NC: 2, C: 3 };
  var JR_OP = [0x20, 0x28, 0x30, 0x38];
  var JP_OP = [0xC2, 0xCA, 0xD2, 0xDA];
  var CALL_OP = [0xC4, 0xCC, 0xD4, 0xDC];
  var RET_OP = [0xC0, 0xC8, 0xD0, 0xD8];
  var PUSH_OP = { BC: 0xC5, DE: 0xD5, HL: 0xE5, AF: 0xF5 };
  var POP_OP = { BC: 0xC1, DE: 0xD1, HL: 0xE1, AF: 0xF1 };

  function CodeBuilder(base) {
    this.base = (base == null ? 0 : base) >>> 0;
    this.bytes = [];
    this.labels = Object.create(null);
    this.fixups = [];
    this.errors = [];
  }

  CodeBuilder.REG = REG;
  CodeBuilder.RR = RR;
  CodeBuilder.COND = COND;

  CodeBuilder.prototype._emit = function (value) {
    this.bytes.push(value & 0xFF);
  };

  CodeBuilder.prototype._emitWord = function (value) {
    this._emit(value & 0xFF);
    this._emit((value >>> 8) & 0xFF);
  };

  CodeBuilder.prototype._checkByte = function (name, value) {
    if (typeof value !== 'number' || !isFinite(value) || value < 0 || value > 0xFF) {
      throw new Error(name + ' must be 0..255, got ' + value);
    }
    return value | 0;
  };

  CodeBuilder.prototype._checkWord = function (name, value) {
    if (typeof value !== 'number' || !isFinite(value) || value < 0 || value > 0xFFFF) {
      throw new Error(name + ' must be 0..65535, got ' + value);
    }
    return value | 0;
  };

  CodeBuilder.prototype.setLabel = function (name, address) {
    if (Object.prototype.hasOwnProperty.call(this.labels, name)) {
      throw new Error('Duplicate label: ' + name);
    }
    this.labels[name] = this._checkWord('label ' + name, address);
  };

  CodeBuilder.prototype.label = function (name) {
    this.setLabel(name, this.base + this.bytes.length);
  };

  CodeBuilder.prototype.addr = function (name) {
    return this.base + this.bytes.length;
  };

  CodeBuilder.prototype._target = function (target) {
    if (typeof target !== 'string') throw new Error('Expected a label name for target');
    this.fixups.push({ kind: 'abs16', pos: this.bytes.length, label: target });
    this._emit(0);
    this._emit(0);
  };

  CodeBuilder.prototype.finish = function () {
    var out = this.bytes.slice();
    var self = this;

    this.fixups.forEach(function (fix) {
      if (!Object.prototype.hasOwnProperty.call(self.labels, fix.label)) {
        self.errors.push('Unknown label: ' + fix.label);
        return;
      }
      var target = self.labels[fix.label];

      if (fix.kind === 'abs16') {
        out[fix.pos] = target & 0xFF;
        out[fix.pos + 1] = (target >>> 8) & 0xFF;
      } else if (fix.kind === 'jr') {
        var delta = target - (self.base + fix.pos + 1);
        if (delta < -128 || delta > 127) {
          self.errors.push('JR target out of range: ' + fix.label + ' (' + delta + ' bytes)');
          return;
        }
        out[fix.pos] = delta & 0xFF;
      }
    });

    if (this.errors.length) throw new Error(this.errors.join('; '));
    return { bytes: out, labels: this.labels, base: this.base };
  };

  // ---- fixed instructions ----
  CodeBuilder.prototype.nop = function () { this._emit(0x00); };
  CodeBuilder.prototype.halt = function () { this._emit(0x76); };
  CodeBuilder.prototype.stop = function () { this._emit(0x10); this._emit(0x00); };
  CodeBuilder.prototype.di = function () { this._emit(0xF3); };
  CodeBuilder.prototype.ei = function () { this._emit(0xFB); };
  CodeBuilder.prototype.reti = function () { this._emit(0xD9); };
  CodeBuilder.prototype.rlca = function () { this._emit(0x07); };
  CodeBuilder.prototype.rrca = function () { this._emit(0x0F); };
  CodeBuilder.prototype.rla = function () { this._emit(0x17); };
  CodeBuilder.prototype.rra = function () { this._emit(0x1F); };
  CodeBuilder.prototype.daa = function () { this._emit(0x27); };
  CodeBuilder.prototype.cpl = function () { this._emit(0x2F); };
  CodeBuilder.prototype.scf = function () { this._emit(0x37); };
  CodeBuilder.prototype.ccf = function () { this._emit(0x3F); };
  CodeBuilder.prototype.jp_hl = function () { this._emit(0xE9); };
  CodeBuilder.prototype.jp_nn = function (addr) {
    this._emit(0xC3);
    this._emitWord(this._checkWord('jp nn', addr));
  };
  CodeBuilder.prototype.call_nn = function (addr) {
    this._emit(0xCD);
    this._emitWord(this._checkWord('call nn', addr));
  };

  // ---- 8-bit loads ----
  CodeBuilder.prototype.ld_r_r = function (dst, src) {
    if (dst === 6 && src === 6) throw new Error('ld (hl),(hl) is not a valid instruction');
    this._emit(0x40 | (dst << 3) | src);
  };
  CodeBuilder.prototype.ld_r_n = function (dst, n) {
    this._emit(0x06 | (dst << 3));
    this._emit(this._checkByte('ld r,n', n));
  };
  CodeBuilder.prototype.ld_r_hl = function (dst) { this._emit(0x40 | (dst << 3) | 6); };
  CodeBuilder.prototype.ld_hl_r = function (src) { this._emit(0x70 | src); };
  CodeBuilder.prototype.ld_hl_n = function (n) {
    this._emit(0x36);
    this._emit(this._checkByte('ld (hl),n', n));
  };
  CodeBuilder.prototype.ld_a_bc = function () { this._emit(0x0A); };
  CodeBuilder.prototype.ld_a_de = function () { this._emit(0x1A); };
  CodeBuilder.prototype.ld_bc_a = function () { this._emit(0x02); };
  CodeBuilder.prototype.ld_de_a = function () { this._emit(0x12); };
  CodeBuilder.prototype.ld_a_hlplus = function () { this._emit(0x2A); };
  CodeBuilder.prototype.ld_hlplus_a = function () { this._emit(0x22); };
  CodeBuilder.prototype.ld_a_hlminus = function () { this._emit(0x3A); };
  CodeBuilder.prototype.ld_hlminus_a = function () { this._emit(0x32); };
  CodeBuilder.prototype.ld_a_hl = function () { this._emit(0x7E); };
  CodeBuilder.prototype.ld_hl_a = function () { this._emit(0x77); };
  CodeBuilder.prototype.ld_a_c = function () { this.ld_r_r(REG.A, REG.C); };
  CodeBuilder.prototype.ld_b_a = function () { this.ld_r_r(REG.B, REG.A); };
  CodeBuilder.prototype.ld_c_a = function () { this.ld_r_r(REG.C, REG.A); };
  CodeBuilder.prototype.ld_d_a = function () { this.ld_r_r(REG.D, REG.A); };
  CodeBuilder.prototype.ld_e_a = function () { this.ld_r_r(REG.E, REG.A); };
  CodeBuilder.prototype.ld_h_a = function () { this.ld_r_r(REG.H, REG.A); };
  CodeBuilder.prototype.ld_l_a = function () { this.ld_r_r(REG.L, REG.A); };
  CodeBuilder.prototype.ld_a_b = function () { this.ld_r_r(REG.A, REG.B); };
  CodeBuilder.prototype.ld_a_d = function () { this.ld_r_r(REG.A, REG.D); };
  CodeBuilder.prototype.ld_a_e = function () { this.ld_r_r(REG.A, REG.E); };
  CodeBuilder.prototype.ld_a_h = function () { this.ld_r_r(REG.A, REG.H); };
  CodeBuilder.prototype.ld_a_l = function () { this.ld_r_r(REG.A, REG.L); };

  // ---- absolute memory loads ----
  CodeBuilder.prototype.ld_a_nn = function (addr) {
    this._emit(0xFA);
    this._emitWord(this._checkWord('ld a,[nn]', addr));
  };
  CodeBuilder.prototype.ld_nn_a = function (addr) {
    this._emit(0xEA);
    this._emitWord(this._checkWord('ld [nn],a', addr));
  };
  CodeBuilder.prototype.ld_nn_sp = function (addr) {
    this._emit(0x08);
    this._emitWord(this._checkWord('ld [nn],sp', addr));
  };

  // ---- 16-bit loads ----
  CodeBuilder.prototype.ld_rr_nn = function (rr, value) {
    this._emit([0x01, 0x11, 0x21, 0x31][rr]);
    if (typeof value === 'string') this._target(value);
    else this._emitWord(this._checkWord('ld rr,nn', value));
  };
  CodeBuilder.prototype.ld_bc_nn = function (value) { this.ld_rr_nn(0, value); };
  CodeBuilder.prototype.ld_de_nn = function (value) { this.ld_rr_nn(1, value); };
  CodeBuilder.prototype.ld_hl_nn = function (value) { this.ld_rr_nn(2, value); };
  CodeBuilder.prototype.ld_sp_nn = function (value) { this.ld_rr_nn(3, value); };
  CodeBuilder.prototype.ld_sp_hl = function () { this._emit(0xF9); };

  // ---- LDH / high RAM and I/O ----
  CodeBuilder.prototype.ldh_n_a = function (offset) {
    this._emit(0xE0);
    this._emit(this._checkByte('ldh [n],a', offset));
  };
  CodeBuilder.prototype.ldh_a_n = function (offset) {
    this._emit(0xF0);
    this._emit(this._checkByte('ldh a,[n]', offset));
  };
  CodeBuilder.prototype.ldh_c_a = function () { this._emit(0xE2); };
  CodeBuilder.prototype.ldh_a_c = function () { this._emit(0xF2); };

  // ---- 8-bit arithmetic ----
  CodeBuilder.prototype.add_a_r = function (r) { this._emit(0x80 | r); };
  CodeBuilder.prototype.add_a_n = function (n) { this._emit(0xC6); this._emit(this._checkByte('add a,n', n)); };
  CodeBuilder.prototype.adc_a_r = function (r) { this._emit(0x88 | r); };
  CodeBuilder.prototype.adc_a_n = function (n) { this._emit(0xCE); this._emit(this._checkByte('adc a,n', n)); };
  CodeBuilder.prototype.sub_r = function (r) { this._emit(0x90 | r); };
  CodeBuilder.prototype.sub_n = function (n) { this._emit(0xD6); this._emit(this._checkByte('sub n', n)); };
  CodeBuilder.prototype.sbc_a_r = function (r) { this._emit(0x98 | r); };
  CodeBuilder.prototype.sbc_a_n = function (n) { this._emit(0xDE); this._emit(this._checkByte('sbc a,n', n)); };
  CodeBuilder.prototype.and_r = function (r) { this._emit(0xA0 | r); };
  CodeBuilder.prototype.and_n = function (n) { this._emit(0xE6); this._emit(this._checkByte('and n', n)); };
  CodeBuilder.prototype.xor_r = function (r) { this._emit(0xA8 | r); };
  CodeBuilder.prototype.xor_n = function (n) { this._emit(0xEE); this._emit(this._checkByte('xor n', n)); };
  CodeBuilder.prototype.or_r = function (r) { this._emit(0xB0 | r); };
  CodeBuilder.prototype.or_n = function (n) { this._emit(0xF6); this._emit(this._checkByte('or n', n)); };
  CodeBuilder.prototype.cp_r = function (r) { this._emit(0xB8 | r); };
  CodeBuilder.prototype.cp_n = function (n) { this._emit(0xFE); this._emit(this._checkByte('cp n', n)); };
  CodeBuilder.prototype.and_a = function () { this.and_r(REG.A); };
  CodeBuilder.prototype.cp_a = function () { this.cp_r(REG.A); };
  CodeBuilder.prototype.add_hl_rr = function (rr) { this._emit([0x09, 0x19, 0x29, 0x39][rr]); };

  // ---- increment / decrement ----
  CodeBuilder.prototype.inc_r = function (r) { this._emit(0x04 | (r << 3)); };
  CodeBuilder.prototype.dec_r = function (r) { this._emit(0x05 | (r << 3)); };
  CodeBuilder.prototype.inc_a = function () { this.inc_r(REG.A); };
  CodeBuilder.prototype.dec_a = function () { this.dec_r(REG.A); };
  CodeBuilder.prototype.inc_b = function () { this.inc_r(REG.B); };
  CodeBuilder.prototype.dec_b = function () { this.dec_r(REG.B); };
  CodeBuilder.prototype.inc_c = function () { this.inc_r(REG.C); };
  CodeBuilder.prototype.dec_c = function () { this.dec_r(REG.C); };
  CodeBuilder.prototype.inc_hl = function () { this.inc_r(REG.HL); };
  CodeBuilder.prototype.dec_hl = function () { this.dec_r(REG.HL); };
  CodeBuilder.prototype.inc_rr = function (rr) { this._emit([0x03, 0x13, 0x23, 0x33][rr]); };
  CodeBuilder.prototype.dec_rr = function (rr) { this._emit([0x0B, 0x1B, 0x2B, 0x3B][rr]); };
  CodeBuilder.prototype.inc_bc = function () { this.inc_rr(0); };
  CodeBuilder.prototype.inc_de = function () { this.inc_rr(1); };
  CodeBuilder.prototype.inc_hl_pair = function () { this.inc_rr(2); };
  CodeBuilder.prototype.dec_bc = function () { this.dec_rr(0); };
  CodeBuilder.prototype.dec_de = function () { this.dec_rr(1); };
  CodeBuilder.prototype.dec_hl_pair = function () { this.dec_rr(2); };

  // ---- CB-prefixed bit ops ----
  CodeBuilder.prototype._cb_reg = function (baseOp, r) {
    this._emit(0xCB);
    this._emit(baseOp | r);
  };
  CodeBuilder.prototype.rlc_r = function (r) { this._cb_reg(0x00, r); };
  CodeBuilder.prototype.rrc_r = function (r) { this._cb_reg(0x08, r); };
  CodeBuilder.prototype.rl_r = function (r) { this._cb_reg(0x10, r); };
  CodeBuilder.prototype.rr_r = function (r) { this._cb_reg(0x18, r); };
  CodeBuilder.prototype.sla_r = function (r) { this._cb_reg(0x20, r); };
  CodeBuilder.prototype.sra_r = function (r) { this._cb_reg(0x28, r); };
  CodeBuilder.prototype.swap_r = function (r) { this._cb_reg(0x30, r); };
  CodeBuilder.prototype.srl_r = function (r) { this._cb_reg(0x38, r); };
  CodeBuilder.prototype.bit_n_r = function (bit, r) { this._cb_reg(0x40 | ((bit & 7) << 3), r); };
  CodeBuilder.prototype.res_n_r = function (bit, r) { this._cb_reg(0x80 | ((bit & 7) << 3), r); };
  CodeBuilder.prototype.set_n_r = function (bit, r) { this._cb_reg(0xC0 | ((bit & 7) << 3), r); };
  CodeBuilder.prototype.sla_a = function () { this.sla_r(REG.A); };
  CodeBuilder.prototype.srl_a = function () { this.srl_r(REG.A); };
  CodeBuilder.prototype.swap_a = function () { this.swap_r(REG.A); };
  CodeBuilder.prototype.rr_a = function () { this.rr_r(REG.A); };
  CodeBuilder.prototype.sra_a = function () { this.sra_r(REG.A); };
  CodeBuilder.prototype.bit_a = function (bit) { this.bit_n_r(bit, REG.A); };
  CodeBuilder.prototype.bit_b = function (bit) { this.bit_n_r(bit, REG.B); };

  // ---- stack ----
  CodeBuilder.prototype.push = function (name) {
    var op = PUSH_OP[String(name).toUpperCase()];
    if (op == null) throw new Error('Invalid push register: ' + name);
    this._emit(op);
  };
  CodeBuilder.prototype.pop = function (name) {
    var op = POP_OP[String(name).toUpperCase()];
    if (op == null) throw new Error('Invalid pop register: ' + name);
    this._emit(op);
  };
  CodeBuilder.prototype.push_af = function () { this.push('AF'); };
  CodeBuilder.prototype.push_bc = function () { this.push('BC'); };
  CodeBuilder.prototype.push_de = function () { this.push('DE'); };
  CodeBuilder.prototype.push_hl = function () { this.push('HL'); };
  CodeBuilder.prototype.pop_af = function () { this.pop('AF'); };
  CodeBuilder.prototype.pop_bc = function () { this.pop('BC'); };
  CodeBuilder.prototype.pop_de = function () { this.pop('DE'); };
  CodeBuilder.prototype.pop_hl = function () { this.pop('HL'); };

  // ---- control flow ----
  function condIndex(cond) {
    if (cond == null) return null;
    var idx = COND[String(cond).toUpperCase()];
    if (idx == null) throw new Error('Invalid condition: ' + cond);
    return idx;
  }

  function checkLabelName(label) {
    if (typeof label !== 'string' || !label.length) throw new Error('Expected a label name');
    return label;
  }

  CodeBuilder.prototype.jr = function (label, cond) {
    checkLabelName(label);
    var c = condIndex(cond);
    this._emit(c == null ? 0x18 : JR_OP[c]);
    this.fixups.push({ kind: 'jr', pos: this.bytes.length, label: label });
    this._emit(0);
  };
  CodeBuilder.prototype.jp = function (label, cond) {
    checkLabelName(label);
    var c = condIndex(cond);
    this._emit(c == null ? 0xC3 : JP_OP[c]);
    this._target(label);
  };
  CodeBuilder.prototype.call = function (label, cond) {
    checkLabelName(label);
    var c = condIndex(cond);
    this._emit(c == null ? 0xCD : CALL_OP[c]);
    this._target(label);
  };
  CodeBuilder.prototype.ret = function (cond) {
    var c = condIndex(cond);
    this._emit(c == null ? 0xC9 : RET_OP[c]);
  };

  GBM.CodeBuilder = CodeBuilder;
})(window);

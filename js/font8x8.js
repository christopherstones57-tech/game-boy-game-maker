/* GB maker: a compact 5x7 pixel font for tile 1..59 (ASCII 32..90). */
(function (global) {
  'use strict';

  var GBM = global.GBM = global.GBM || {};

  function rows7() {
    var out = [];
    for (var i = 0; i < arguments.length; i++) out.push(arguments[i]);
    return out;
  }

  var glyphs = {
    ' ': rows7('00000', '00000', '00000', '00000', '00000', '00000', '00000'),
    '!': rows7('00100', '00100', '00100', '00100', '00100', '00000', '00100'),
    '"': rows7('01010', '01010', '00000', '00000', '00000', '00000', '00000'),
    '#': rows7('01010', '11111', '01010', '01010', '11111', '01010', '00000'),
    '$': rows7('00100', '01111', '10100', '01110', '00101', '11110', '00100'),
    '%': rows7('11001', '11010', '00100', '01000', '10110', '10011', '00000'),
    '&': rows7('01100', '10010', '10100', '01000', '10101', '10010', '01101'),
    "'": rows7('00100', '00100', '00000', '00000', '00000', '00000', '00000'),
    '(': rows7('00010', '00100', '01000', '01000', '01000', '00100', '00010'),
    ')': rows7('01000', '00100', '00010', '00010', '00010', '00100', '01000'),
    '*': rows7('00000', '00100', '10101', '01110', '10101', '00100', '00000'),
    '+': rows7('00000', '00100', '00100', '11111', '00100', '00100', '00000'),
    ',': rows7('00000', '00000', '00000', '00000', '00100', '00100', '01000'),
    '-': rows7('00000', '00000', '00000', '11111', '00000', '00000', '00000'),
    '.': rows7('00000', '00000', '00000', '00000', '00000', '00100', '00100'),
    '/': rows7('00001', '00010', '00100', '01000', '10000', '00000', '00000'),
    '0': rows7('01110', '10001', '10011', '10101', '11001', '10001', '01110'),
    '1': rows7('00100', '01100', '00100', '00100', '00100', '00100', '01110'),
    '2': rows7('01110', '10001', '00001', '00010', '00100', '01000', '11111'),
    '3': rows7('11110', '00001', '00001', '01110', '00001', '00001', '11110'),
    '4': rows7('00010', '00110', '01010', '10010', '11111', '00010', '00010'),
    '5': rows7('11111', '10000', '11110', '00001', '00001', '10001', '01110'),
    '6': rows7('00110', '01000', '10000', '11110', '10001', '10001', '01110'),
    '7': rows7('11111', '00001', '00010', '00100', '01000', '01000', '01000'),
    '8': rows7('01110', '10001', '10001', '01110', '10001', '10001', '01110'),
    '9': rows7('01110', '10001', '10001', '01111', '00001', '00010', '01100'),
    ':': rows7('00000', '00100', '00100', '00000', '00100', '00100', '00000'),
    ';': rows7('00000', '00100', '00100', '00000', '00100', '00100', '01000'),
    '<': rows7('00010', '00100', '01000', '10000', '01000', '00100', '00010'),
    '=': rows7('00000', '00000', '11111', '00000', '11111', '00000', '00000'),
    '>': rows7('01000', '00100', '00010', '00001', '00010', '00100', '01000'),
    '?': rows7('01110', '10001', '00001', '00010', '00100', '00000', '00100'),
    '@': rows7('01110', '10001', '00001', '01101', '10101', '10101', '01110'),
    'A': rows7('01110', '10001', '10001', '11111', '10001', '10001', '10001'),
    'B': rows7('11110', '10001', '10001', '11110', '10001', '10001', '11110'),
    'C': rows7('01110', '10001', '10000', '10000', '10000', '10001', '01110'),
    'D': rows7('11100', '10010', '10001', '10001', '10001', '10010', '11100'),
    'E': rows7('11111', '10000', '10000', '11110', '10000', '10000', '11111'),
    'F': rows7('11111', '10000', '10000', '11110', '10000', '10000', '10000'),
    'G': rows7('01110', '10001', '10000', '10111', '10001', '10001', '01111'),
    'H': rows7('10001', '10001', '10001', '11111', '10001', '10001', '10001'),
    'I': rows7('01110', '00100', '00100', '00100', '00100', '00100', '01110'),
    'J': rows7('00111', '00010', '00010', '00010', '00010', '10010', '01100'),
    'K': rows7('10001', '10010', '10100', '11000', '10100', '10010', '10001'),
    'L': rows7('10000', '10000', '10000', '10000', '10000', '10000', '11111'),
    'M': rows7('10001', '11011', '10101', '10101', '10001', '10001', '10001'),
    'N': rows7('10001', '11001', '10101', '10011', '10001', '10001', '10001'),
    'O': rows7('01110', '10001', '10001', '10001', '10001', '10001', '01110'),
    'P': rows7('11110', '10001', '10001', '11110', '10000', '10000', '10000'),
    'Q': rows7('01110', '10001', '10001', '10001', '10101', '10010', '01101'),
    'R': rows7('11110', '10001', '10001', '11110', '10100', '10010', '10001'),
    'S': rows7('01111', '10000', '10000', '01110', '00001', '00001', '11110'),
    'T': rows7('11111', '00100', '00100', '00100', '00100', '00100', '00100'),
    'U': rows7('10001', '10001', '10001', '10001', '10001', '10001', '01110'),
    'V': rows7('10001', '10001', '10001', '10001', '10001', '01010', '00100'),
    'W': rows7('10001', '10001', '10001', '10101', '10101', '10101', '01010'),
    'X': rows7('10001', '10001', '01010', '00100', '01010', '10001', '10001'),
    'Y': rows7('10001', '10001', '01010', '00100', '00100', '00100', '00100'),
    'Z': rows7('11111', '00001', '00010', '00100', '01000', '10000', '11111'),
    '[': rows7('01110', '01000', '01000', '01000', '01000', '01000', '01110'),
    '\\': rows7('10000', '01000', '00100', '00010', '00001', '00000', '00000'),
    ']': rows7('01110', '00010', '00010', '00010', '00010', '00010', '01110'),
    '^': rows7('00100', '01010', '10001', '00000', '00000', '00000', '00000'),
    '_': rows7('00000', '00000', '00000', '00000', '00000', '00000', '11111'),
    '`': rows7('01000', '00100', '00000', '00000', '00000', '00000', '00000')
  };

  var FIRST = 32;
  var LAST = 90; // 'Z'
  var TILE_COUNT = LAST - FIRST + 1; // 59 tiles, indices 1..59

  function toNumericRows(text) {
    return text.map(function (row) { return parseInt(row, 2); });
  }

  // Convert the 5x7 glyph into an 8x8 tile of raw ink values (0 or 3).
  // The 5-pixel glyph sits at x=1..5, y=0..6, centred on the tile.
  function glyphToPixels(char) {
    var pixels = [];
    for (var y = 0; y < 8; y++) {
      var row = [];
      for (var x = 0; x < 8; x++) row.push(0);
      pixels.push(row);
    }
    var key = glyphs[char] ? char : '?';
    var rows = glyphs[key] || glyphs['?'];
    for (var gy = 0; gy < rows.length; gy++) {
      var bits = rows[gy];
      for (var gx = 0; gx < 5; gx++) {
        if (bits.charCodeAt(gx) === 49) pixels[gy][gx + 1] = 3;
      }
    }
    return pixels;
  }

  function glyphToTileBytes(char) {
    var pixels = glyphToPixels(char);
    var out = new Uint8Array(16);
    for (var y = 0; y < 8; y++) {
      var lo = 0, hi = 0;
      for (var x = 0; x < 8; x++) {
        var v = pixels[y][x];
        if (v & 1) lo |= (1 << (7 - x));
        if (v & 2) hi |= (1 << (7 - x));
      }
      out[y * 2] = lo;
      out[y * 2 + 1] = hi;
    }
    return out;
  }

  function tileIndexForChar(char) {
    var code = char.charCodeAt(0);
    if (code < FIRST || code > LAST) return 1; // space
    return code - FIRST + 1;
  }

  function isSupported(char) {
    var code = char.charCodeAt(0);
    return code >= FIRST && code <= LAST && Object.prototype.hasOwnProperty.call(glyphs, char);
  }

  function sanitizeTitle(value, maxLen) {
    var text = String(value == null ? '' : value).toUpperCase();
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (isSupported(ch)) out += ch;
      else out += ' ';
      if (out.length >= maxLen) break;
    }
    // Collapse surrounding whitespace and internal runs for the title only.
    return out.replace(/\s+/g, ' ').trim();
  }

  function sanitizeText(value, maxLen) {
    var text = String(value == null ? '' : value).toUpperCase();
    var out = '';
    for (var i = 0; i < text.length && out.length < maxLen; i++) {
      var ch = text.charAt(i);
      out += isSupported(ch) ? ch : ' ';
    }
    return out;
  }

  // Build a fully indexed BG map row (20 tiles). mode: 'center' or 'left'.
  function rowTiles(value, mode, cols) {
    var width = cols || 20;
    var text = sanitizeText(value, width);
    var tiles = [];
    var i;
    for (i = 0; i < width; i++) tiles.push(1);
    var start = 0;
    if (mode === 'center') start = Math.max(0, Math.floor((width - text.length) / 2));
    for (i = 0; i < text.length; i++) {
      if (start + i < width) tiles[start + i] = tileIndexForChar(text.charAt(i));
    }
    return tiles;
  }

  // 15 bytes of title for the header (the 16th byte at 0x143 is CGB flag).
  function titleHeaderBytes(value) {
    var text = sanitizeText(value, 15);
    var out = new Uint8Array(15);
    for (var i = 0; i < 15; i++) {
      out[i] = i < text.length ? text.charCodeAt(i) : 0;
    }
    return out;
  }

  function charFromTile(tile) {
    var idx = tile - 1;
    if (idx < 0 || idx >= TILE_COUNT) return ' ';
    return String.fromCharCode(FIRST + idx);
  }

  // Convert any 8x8 array of raw ink values (0..3) to 16 tile bytes, 2bpp.
  function pixelGridToTileBytes(grid) {
    var out = new Uint8Array(16);
    for (var y = 0; y < 8; y++) {
      var lo = 0, hi = 0;
      for (var x = 0; x < 8; x++) {
        var v = (grid[y] && grid[y][x]) | 0;
        if (v & 1) lo |= (1 << (7 - x));
        if (v & 2) hi |= (1 << (7 - x));
      }
      out[y * 2] = lo;
      out[y * 2 + 1] = hi;
    }
    return out;
  }

  GBM.font = {
    FIRST: FIRST,
    LAST: LAST,
    TILE_COUNT: TILE_COUNT,
    FIRST_TILE: 1,
    LAST_TILE: TILE_COUNT,
    glyphs: glyphs,
    glyphToPixels: glyphToPixels,
    glyphToTileBytes: glyphToTileBytes,
    tileIndexForChar: tileIndexForChar,
    isSupported: isSupported,
    sanitizeTitle: sanitizeTitle,
    sanitizeText: sanitizeText,
    rowTiles: rowTiles,
    titleHeaderBytes: titleHeaderBytes,
    pixelGridToTileBytes: pixelGridToTileBytes,
    charFromTile: charFromTile
  };
})(window);

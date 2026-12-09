'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const nodeCrypto = require('node:crypto');
const shim = require('../android/js/shims/crypto');

test('اندروید: SHA-1 شیم با crypto خود Node یکی است (شناسهٔ کانفیگ‌ها باید یکسان بماند)', () => {
  for (const s of ['', 'a', 'vless://x@y:443?security=tls#n', 'ایوانا'.repeat(40), 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'x'.repeat(1000)]) {
    assert.equal(shim.createHash('sha1').update(s).digest('hex'), nodeCrypto.createHash('sha1').update(s).digest('hex'));
  }
});

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { allowedFrom, isAllowed } = require('../src/core/versiongate');

test('نسخه‌های مجاز از متن و لینک‌ها خوانده می‌شود', () => {
  const l = allowedFrom('0.1.0\nv0.1.1\nhttps://github.com/Iwanian/Iwana-VPN/releases/tag/0.2.0 - جدید\n');
  assert.deepEqual(l.sort(), ['0.1', '0.1.1', '0.2']);
  assert.equal(isAllowed('0.1.0', l), true);
  assert.equal(isAllowed('0.2.0', l), true);
  assert.equal(isAllowed('v0.1.1', l), true);
  assert.equal(isAllowed('0.0.9', l), false);
  assert.equal(isAllowed('1.0.0', l), false);
});
test('فایل خالی یا بدون نسخه برنامه را قفل نمی‌کند', () => {
  assert.equal(isAllowed('0.1.0', allowedFrom('')), null);
  assert.equal(isAllowed('0.1.0', allowedFrom('سلام')), null);
});

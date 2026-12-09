'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Usage } = require('../src/core/usage');

test('آمار محلی: ساعت/روز/هفته/ماه جمع می‌شود و ماندگار است', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'us-'));
  const now = new Date(2026, 9, 20, 12, 30).getTime();
  const u = new Usage(dir);
  u.add({ sec: 100, up: 10, dn: 90 }, now);
  u.add({ sec: 50, up: 0, dn: 10 }, now - 3 * 86400000);
  const s = new Usage(dir).summary(now);
  assert.deepEqual([s.hour.n, s.hour.sec, s.hour.dn], [1, 100, 90]);
  assert.equal(s.day.sec, 100);
  assert.equal(s.week.sec, 150);
  assert.equal(s.last30d.n, 2);
});

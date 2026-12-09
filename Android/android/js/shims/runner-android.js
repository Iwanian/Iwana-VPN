'use strict';
// XrayRunner اندروید: Xray داخل خود برنامه (کتابخانهٔ Go) اجرا می‌شود.
//  • کانفیگ با ورودی tun ← VpnService (تونل کل گوشی)  • بدون tun ← نمونهٔ آزمایش (فقط ورودی‌های محلی)
const EventEmitter = require('events');
const { call, coded } = require('./native');

class XrayRunner extends EventEmitter {
  constructor() { super(); this.tun = false; this.up = false; this.tail = ''; }
  async start(config) {
    this.tun = (config.inbounds || []).some((i) => i.protocol === 'tun');
    if (!this.tun) {
      const r = await call('testStart', config);
      if (!r.ok) { const e = globalThis.__iwanaEngine; e && e.log('xray_test_fail:' + String(r.error).slice(0, 160)); throw coded('core_failed', r.error); }
      this.up = true; return;
    }
    const eng = globalThis.__iwanaEngine;
    const split = eng && eng.settings && eng.settings.split ? eng.settings.split : { mode: 'all', apps: [] };
    const r = await call('vpnStart', { config, split });
    if (!r.ok) { eng && eng.log('xray_vpn_fail:' + String(r.error).slice(0, 160)); throw coded(r.error === 'vpn_denied' ? 'vpn_denied' : 'core_failed', r.error); }
    this.up = true;
  }
  async stop() {
    if (!this.up) return;
    this.up = false;
    await call(this.tun ? 'vpnStop' : 'testStop');
  }
}
module.exports = { XrayRunner };

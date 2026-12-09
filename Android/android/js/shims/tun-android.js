'use strict';
// تونل را VpnService می‌سازد؛ اینجا فقط رابط‌های بی‌اثر و کلیدقطع‌کن (Kill Switch)
const { call } = require('./native');
const noop = async () => ({ bypass: [] });
module.exports = {
  canElevate: async () => true, isAdmin: async () => true,
  setup: noop, bypassOnly: noop, cleanup: async () => {}, killStale: async () => {}, physicalInterface: async () => null,
  // کلیدقطع‌کن: وقتی فعال است و تونل ناگهانی بمیرد، سرویس یک رابط مسدودکننده نگه می‌دارد تا IP واقعی لو نرود
  killSwitchOn: async () => { await call('killArm', '1'); },
  killSwitchOff: async () => { await call('killArm', '0'); },
};

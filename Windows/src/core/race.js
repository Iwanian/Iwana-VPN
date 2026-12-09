'use strict';
// اجرای چند مسیر هم‌زمان با تأخیر پلکانی؛ اولین نتیجهٔ موفق برنده است و بقیه لغو می‌شوند.
// strat = { delay, run(init) → Promise<value> }؛ run با خطا شکست را اعلام می‌کند.

function race(strats, init = {}, { onFail = () => {}, onWin = () => {} } = {}) {
  return new Promise((resolve, reject) => {
    if (!strats.length) return reject(Object.assign(new Error('no_strategy'), { code: 'api_unreachable' }));
    const ctls = [], timers = [];
    let left = strats.length, done = false, last = null;
    const finish = (fn, v, except = -1) => { if (done) return; done = true; timers.forEach(clearTimeout); ctls.forEach((c, j) => { if (j !== except) c.abort(); }); fn(v); };
    strats.forEach((st, i) => {
      const ctl = new AbortController(); ctls.push(ctl);
      timers.push(setTimeout(async () => {
        if (done) return;
        try {
          const sig = init.signal ? AbortSignal.any([init.signal, ctl.signal]) : ctl.signal;
          const v = await st.run({ ...init, signal: sig });
          if (done) return;
          onWin(st);
          finish(resolve, v, i);
        } catch (e) {
          if (done) return;
          last = e; onFail(st, e);
          if (--left === 0) finish(reject, last);
        }
      }, st.delay || 0));
    });
  });
}

module.exports = { race };

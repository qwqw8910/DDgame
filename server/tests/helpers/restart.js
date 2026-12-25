'use strict';

// 整合測試共用：開一台伺服器、結束它，再用同一個 DB 開一台新的
const { startServer, until } = require('./socketRoom');

/**
 * @param {object} spec  { path, appId, event, register(io, db) }；event = 推送視圖的事件（例 'sm:state'）
 * @param {object} db    兩台伺服器共用的假 DB
 */
async function restartable(spec, db) {
  const open = () => startServer({ path: spec.path, appId: spec.appId, register: io => spec.register(io, db) });
  let server = await open();
  const joinAll = async (roomId, names) => {
    const ps = [];
    for (const n of names) ps.push(await server.join(roomId, n));
    return ps;
  };
  return {
    async room(roomId, names, opts) {
      const host = await server.create(roomId, names[0], opts);
      return [host, ...await joinAll(roomId, names.slice(1))];
    },
    joinAll,
    join: (...args) => server.join(...args),
    async restart(opts) { await server.kill(opts); server = await open(); },
    // 部署時新舊並存：開一台新的，回傳舊的那台
    async deploy() { const old = server; server = await open(); return old; },
    close: () => server.close(),
  };
}

// 把存檔裡的時間都改成一分鐘前，模擬重啟花了很久
function expireDeadlines(db) {
  for (const row of db._rows ? db._rows('game_snapshots') : db.rows('game_snapshots')) {
    if (!row.state) continue;
    row.state = JSON.stringify(JSON.parse(row.state, (_k, v) => (typeof v === 'number' && v > 1.5e12 ? Date.now() - 60000 : v)));
  }
}

// 拿掉每次都不同的時間，用來比較重啟前後的畫面
const withoutTimes = view => JSON.parse(JSON.stringify(view), (_k, v) => (typeof v === 'number' && v > 1.5e12 ? 'time' : v));

const viewIs = (p, event, pred, label) => until(() => p.last(event) && pred(p.last(event)), label ?? `${p.name} 的畫面`);

module.exports = { restartable, expireDeadlines, withoutTimes, viewIs };

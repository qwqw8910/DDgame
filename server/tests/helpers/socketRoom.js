'use strict';

// 整合測試共用：在記憶體開 Socket.io server，並用 client 記錄收到的每個事件
const http = require('node:http');
const { Server } = require('socket.io');
const { io: ioc } = require('socket.io-client');
const { managers } = require('../../lib/gameSnapshots');

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function until(fn, label = 'condition', ms = 5000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(10);
  }
  throw new Error(`timeout waiting for ${label}`);
}

/**
 * @param {string} path   namespace 路徑
 * @param {string} appId  room:create 帶的 appId
 * @param {(io) => void} register  註冊遊戲 namespace
 */
async function startServer({ path, appId, register }) {
  const httpServer = http.createServer();
  const io = new Server(httpServer);
  const existing = new Set(managers);
  register(io);
  const own = [...managers].filter(m => !existing.has(m)); // 這台伺服器的存檔
  await new Promise(r => httpServer.listen(0, r));
  const origin = `http://localhost:${httpServer.address().port}`;
  const sockets = [];

  // p.log 依序存 { ev, data }；of(ev) = 收過的所有 payload、last(ev) = 最近一次、clear() = 從現在開始重新記
  async function connect(name, ns = path) {
    const socket = ioc(`${origin}${ns}`, { transports: ['websocket'], reconnection: false, forceNew: true });
    sockets.push(socket);
    const p = {
      name, id: `id-${name}`, socket, log: [],
      of: ev => p.log.filter(x => x.ev === ev).map(x => x.data),
      last: ev => p.of(ev).at(-1),
      clear: () => { p.log = []; },
      send: (ev, data = {}) => socket.emit(ev, data),
      wait: (ev, pred = () => true) => until(() => p.of(ev).find(pred), `${name} 收到 ${ev}`),
    };
    socket.onAny((ev, data) => p.log.push({ ev, data }));
    await new Promise(r => socket.on('connect', r));
    return p;
  }

  // 帶 secret 的 client（新版頁面）由伺服器算出 playerId，進房後以 join-ack 為準
  async function enter(p, event, payload) {
    p.send(event, payload);
    await until(() => p.last('room:join-ack') || p.last('room:error') || p.last('room:moved'), `${p.name} 進房結果`);
    p.id = p.last('room:join-ack')?.myPlayerId ?? p.id;
    return p;
  }

  async function create(roomId, name, { maxPlayers = 8, options, secret } = {}) {
    const p = await connect(name);
    await enter(p, 'room:create', { roomId, nickname: name, playerId: p.id, secret, maxPlayers, appId, options });
    await p.wait('room:join-ack');
    return p;
  }

  // ns：進同一台伺服器的另一款遊戲（register 有註冊才行）
  async function join(roomId, name, { secret, playerId, ns } = {}) {
    const p = await connect(name, ns);
    return enter(p, 'room:join', { roomId, nickname: name, playerId: playerId ?? p.id, secret });
  }

  function close() {
    sockets.forEach(s => s.close());
    io.close();
    httpServer.close();
  }

  // 模擬程序被結束：先存檔（flush: false = 當機，來不及存），連線直接中斷，伺服器端不會執行斷線處理
  async function kill({ flush = true } = {}) {
    if (flush) await Promise.all(own.map(m => m.flush()));
    for (const s of io.of(path).sockets.values()) s.removeAllListeners('disconnect');
    close();
  }

  return { create, join, close, kill };
}

module.exports = { startServer, until, sleep };

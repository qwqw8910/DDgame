'use strict';

// 整合測試共用：在記憶體開 Socket.io server，並用 client 記錄收到的每個事件
const http = require('node:http');
const { Server } = require('socket.io');
const { io: ioc } = require('socket.io-client');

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
  register(io);
  await new Promise(r => httpServer.listen(0, r));
  const url = `http://localhost:${httpServer.address().port}${path}`;
  const sockets = [];

  // p.log 依序存 { ev, data }；of(ev) = 收過的所有 payload、last(ev) = 最近一次、clear() = 從現在開始重新記
  async function connect(name) {
    const socket = ioc(url, { transports: ['websocket'], reconnection: false, forceNew: true });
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

  async function create(roomId, name, { maxPlayers = 8, options } = {}) {
    const p = await connect(name);
    p.send('room:create', { roomId, nickname: name, playerId: p.id, maxPlayers, appId, options });
    await p.wait('room:join-ack');
    return p;
  }

  async function join(roomId, name) {
    const p = await connect(name);
    p.send('room:join', { roomId, nickname: name, playerId: p.id });
    await until(() => p.last('room:join-ack') || p.last('room:error'), `${name} 進房結果`);
    return p;
  }

  function close() {
    sockets.forEach(s => s.close());
    io.close();
    httpServer.close();
  }

  return { create, join, close };
}

module.exports = { startServer, until, sleep };

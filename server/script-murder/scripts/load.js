'use strict';

// 劇本殺 — 從資料夾讀出一本劇本。一本劇本一個資料夾，資料夾名稱＝劇本 id：
//
//   <id>/script.json      基本資料、規則、背景、地圖、地點；roles 是角色 id 的順序（決定顏色與發言順序）
//   <id>/roles/<角色>.json 一個角色一個檔（含手冊）
//   <id>/acts.json        每一幕
//   <id>/clues.json       線索
//   <id>/truth.json       真相
//
// 組起來的物件就是引擎與視圖用的劇本格式（見 docs/script-murder-spec.md 第 3 節）。

const fs = require('node:fs');
const path = require('node:path');

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`[script-murder] 讀不到或格式錯誤：${file}（${err.message}）`);
  }
}

function loadScript(dir) {
  const read = name => readJson(path.join(dir, `${name}.json`));
  const script = read('script');
  const folder = path.basename(dir);
  if (script.id !== folder) throw new Error(`[script-murder] 資料夾 ${folder} 的 script.json id 是 ${script.id}，兩者必須相同`);
  return {
    ...script,
    roles: (script.roles ?? []).map(id => read(`roles/${id}`)),
    acts: read('acts'),
    clues: read('clues'),
    truth: read('truth'),
  };
}

// root 底下所有含 script.json 的資料夾；_ 開頭的略過（寫到一半的劇本可以先這樣放）
function loadAll(root) {
  return fs.readdirSync(root, { withFileTypes: true })
    .filter(d => d.isDirectory() && !d.name.startsWith('_') && fs.existsSync(path.join(root, d.name, 'script.json')))
    .map(d => loadScript(path.join(root, d.name)))
    .sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || (a.id < b.id ? -1 : 1));
}

module.exports = { loadScript, loadAll };

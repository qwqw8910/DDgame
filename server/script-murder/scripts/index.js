'use strict';

// ================================================================
//  劇本殺 — 劇本登記處
//
//  劇本全文（含真相）只存在後端。啟動時自動載入這個資料夾底下的每一本並驗證。
//  新增劇本：複製一個資料夾改內容就好，不用改程式（步驟見 docs/script-murder/adding-a-script.md）。
//  大廳順序看 script.json 的 order（小的在前，沒寫＝100）；第一本是預設劇本。
//
//  load.js 讀檔組合／validate.js 格式檢查／publicScript.js 可公開的部分／nameForms.js 檢查漏登記的稱呼
// ================================================================

const { loadAll } = require('./load');
const { validate } = require('./validate');
const { catalogEntry, publicScript } = require('./publicScript');
const { undeclaredNameForms } = require('./nameForms');

const SCRIPTS = new Map(loadAll(__dirname).map(s => [s.id, validate(s)]));
if (!SCRIPTS.size) throw new Error('[script-murder] 一本劇本都沒有');

const DEFAULT_SCRIPT_ID = SCRIPTS.keys().next().value;

const getScript = id => SCRIPTS.get(id) ?? null;
const catalog = () => [...SCRIPTS.values()].map(catalogEntry);

module.exports = { getScript, catalog, publicScript, DEFAULT_SCRIPT_ID, validate, undeclaredNameForms };

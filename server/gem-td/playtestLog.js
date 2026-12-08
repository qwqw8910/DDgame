'use strict';

// ================================================================
//  合作迷宮試玩紀錄：一局一行 JSON（JSON Lines），附加到
//    server/logs/gem-td-coop-playtest.jsonl
//  路徑可用環境變數 GEM_TD_PLAYTEST_LOG 覆寫。寫檔失敗只記 log，不影響遊戲。
//  非同步寫檔（不卡事件迴圈上所有房間的 tick）：呼叫端不必 await，回傳的 Promise 永遠 resolve。
//  紀錄內容由 gameLogic.buildPlaytestRecord 產生（不含暱稱與帳號）。
// ================================================================

const fs = require('fs').promises;
const path = require('path');

const defaultFile = () => process.env.GEM_TD_PLAYTEST_LOG || path.join(__dirname, '..', 'logs', 'gem-td-coop-playtest.jsonl');

/** @returns {Promise<boolean>} 寫入成功 true；失敗只記 log 並回 false，不丟例外 */
async function appendPlaytest(record, file = defaultFile()) {
  try {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.appendFile(file, `${JSON.stringify(record)}\n`);
    console.log(`[GemTD] coop playtest record → ${file}`);
    return true;
  } catch (err) {
    console.error('[GemTD] playtest log failed:', err.message);
    return false;
  }
}

module.exports = { appendPlaytest, defaultFile };

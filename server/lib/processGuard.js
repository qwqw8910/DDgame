'use strict';

// ================================================================
//  程序層級的保護：漏接的錯誤只記錄、不讓所有遊戲一起斷線；關機前先存檔
//
//  所有遊戲跑在同一個程序，任何一處漏接的錯誤都會結束程序、中斷全部房間。
//  這裡刻意不在 uncaughtException 後重啟：遊戲進度會從存檔接回（lib/gameSnapshots.js），
//  若錯誤就出在某一局的狀態，重啟後接回同一局會再錯一次，變成不斷重啟。
//
//  SIGTERM：Render 部署新版、重啟、休眠前都會送。存完就直接結束程序，
//  連線由系統關閉，client 會自動重連；不走 io.close()，免得每個人被當成斷線而推進遊戲。
// ================================================================

const FLUSH_TIMEOUT_MS = 8000; // Render 預設 30 秒後強制結束，留足餘裕

/**
 * 在伺服器開始接受連線後呼叫（啟動階段的錯誤仍應讓程序直接結束）。
 * @param {object} opts
 * @param {() => Promise<void>} opts.flush  關機前要做的事（存檔）
 * @param {NodeJS.EventEmitter} [opts.proc]  測試用
 * @param {(code: number) => void} [opts.exit]  測試用
 */
function installProcessGuard({ flush, proc = process, exit = code => process.exit(code), timeoutMs = FLUSH_TIMEOUT_MS }) {
  let closing = false;

  async function shutdown(signal) {
    if (closing) return;
    closing = true;
    console.log(`[Process] 收到 ${signal}，存檔後結束`);
    let timer;
    const timeout = new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs); });
    try {
      await Promise.race([flush(), timeout]);
    } catch (err) {
      console.error('[Process] 存檔失敗', err);
    }
    clearTimeout(timer);
    exit(0);
  }

  proc.on('SIGTERM', () => shutdown('SIGTERM'));
  proc.on('SIGINT', () => shutdown('SIGINT'));
  proc.on('uncaughtException', err => console.error('[Process] 漏接的錯誤', err));
  proc.on('unhandledRejection', err => console.error('[Process] 漏接的 rejection', err));
}

module.exports = { installProcessGuard };

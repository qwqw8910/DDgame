// 圖片壓縮 Worker；訊息格式見 compress.worker.js
export const createCompressWorker = () => new Worker(new URL('./compress.worker.js', import.meta.url), { type: 'module' })

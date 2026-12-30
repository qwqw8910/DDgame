import { createCompressWorker } from '@/shared/workers/createCompressWorker.js'

// 上傳前在瀏覽器裡裁切、壓成 WebP。重新編碼也會去掉照片裡的 GPS 等資訊

const MAX_FULL = 100 * 1024
const FULL_STEPS = [[720, 70], [720, 40], [720, 20], [512, 40], [512, 20]] // [邊長, 畫質]，太大就往下試
const THUMB = [200, 60]

let worker = null
let queue = Promise.resolve()

function run(file, crop, [maxEdge, quality]) {
  worker ??= createCompressWorker()
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => (data.ok ? resolve(new Blob([data.buffer], { type: 'image/webp' })) : reject(new Error(data.error)))
    worker.onerror = e => reject(new Error(e.message || '壓縮失敗'))
    worker.postMessage({ file, crop, maxEdge, format: 'webp', options: { quality, method: 4 } })
  })
}

async function squeeze(file, crop) {
  let full
  for (const step of FULL_STEPS) {
    full = await run(file, crop, step)
    if (full.size <= MAX_FULL) break
  }
  return { full, thumb: await run(file, crop, THUMB) }
}

// crop：{ x, y, width, height }（原圖像素）。一次處理一張
export function squeezePhoto(file, crop) {
  const job = queue.then(() => squeeze(file, crop))
  queue = job.catch(() => {})
  return job
}

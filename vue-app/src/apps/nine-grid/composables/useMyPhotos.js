import { ref, computed, onMounted } from 'vue'
import { fetchMyPhotos, uploadPhoto, deleteMyPhoto } from '../data/photoApi.js'
import { squeezePhoto } from '../engine/squeeze.js'
import { PHOTO_LIMITS } from '../data/constants.js'

// 自己上傳的照片：選檔 → 一張一張裁切 → 壓縮上傳
export function useMyPhotos() {
  const items = ref([])
  const status = ref('loading') // loading | ready | error
  const error = ref('')
  const queue = ref([])         // 等著裁切的檔案
  const picked = ref(0)         // 這次一共選了幾張
  const uploading = ref(0)

  const room = computed(() => PHOTO_LIMITS.perOwner - items.value.length - uploading.value)

  async function refresh() {
    status.value = 'loading'
    try {
      items.value = await fetchMyPhotos()
      status.value = 'ready'
    } catch (err) {
      status.value = 'error'
      error.value = err.message
    }
  }

  function choose(files) {
    error.value = files.length > room.value ? `每人最多 ${PHOTO_LIMITS.perOwner} 張，只留前 ${room.value} 張` : ''
    queue.value = files.slice(0, room.value)
    picked.value = queue.value.length
  }

  const skip = () => { queue.value = queue.value.slice(1) }

  async function upload(crop) {
    const [file] = queue.value
    skip()
    uploading.value++
    try {
      items.value = [await uploadPhoto(await squeezePhoto(file, crop)), ...items.value]
      status.value = 'ready'
    } catch (err) {
      error.value = err.message
    } finally { uploading.value-- }
  }

  async function remove(id) {
    error.value = ''
    try {
      await deleteMyPhoto(id)
      items.value = items.value.filter(p => p.id !== id)
    } catch (err) { error.value = err.message }
  }

  onMounted(refresh)
  return { items, status, error, queue, picked, uploading, room, refresh, choose, skip, upload, remove }
}

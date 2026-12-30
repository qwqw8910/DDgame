<!-- 站長管理：列出所有人的照片，多選刪除。密碼只留在這次開啟的畫面 -->
<template>
    <form v-if="!stats" class="flex flex-col gap-3" @submit.prevent="load()">
        <label class="flex flex-col gap-2 text-base font-bold">管理密碼
            <input v-model="password" type="password" autocomplete="off" class="h-12 rounded-xl border-2 border-hairline bg-white px-4 text-lg text-ink focus-visible:border-brand focus-visible:outline-none" />
        </label>
        <p v-if="error" role="alert" class="m-0 text-base font-bold text-danger-ink">{{ error }}</p>
        <button type="submit" class="ng-btn-primary" :disabled="!password || busy">{{ busy ? '確認中…' : '進入' }}</button>
    </form>

    <div v-else class="flex flex-col gap-3">
        <p class="m-0 text-base font-bold tabular-nums">共 {{ stats.total }} 張，已用 {{ (stats.bytes / 1024 / 1024).toFixed(1) }} MB</p>
        <div class="ng-seg" role="group" aria-label="排序">
            <button type="button" :aria-pressed="!oldest" @click="sort(false)">最新在前</button>
            <button type="button" :aria-pressed="oldest" @click="sort(true)">最舊在前</button>
        </div>
        <p v-if="error" role="alert" class="m-0 text-base font-bold text-danger-ink">{{ error }}</p>
        <p v-if="!items.length && !busy" class="m-0 py-8 text-center text-base">沒有圖片。</p>
        <ul class="m-0 grid list-none grid-cols-3 gap-2.5 p-0 sm:grid-cols-4">
            <li v-for="p in items" :key="p.id"><PhotoTile :photo="p" :selected="marked.has(p.id)" @click="mark(p.id)" /></li>
        </ul>
        <button v-if="more" type="button" class="ng-btn" :disabled="busy" @click="load(items.at(-1).at)">載入更多</button>
        <div class="sticky -bottom-4 -mx-4 -mb-4 border-t border-hairline bg-raised p-3">
            <button type="button" class="ng-btn-primary w-full bg-(--ng-alarm)!" :disabled="!marked.size || busy" @click="remove">刪除選取的 {{ marked.size }} 張</button>
        </div>
    </div>
</template>

<script setup>
import { ref } from 'vue'
import PhotoTile from './PhotoTile.vue'
import { fetchAllPhotos, deletePhotos } from '../../data/photoApi.js'
import { useConfirm } from '@/shared/composables/useConfirm.js'

const confirm = useConfirm()
const password = ref('')
const stats = ref(null)
const items = ref([])
const more = ref(false)
const oldest = ref(false)
const marked = ref(new Set())
const busy = ref(false)
const error = ref('')

async function run(job) {
    busy.value = true
    error.value = ''
    try { await job() } catch (err) { error.value = err.message } finally { busy.value = false }
}

const load = cursor => run(async () => {
    const page = await fetchAllPhotos(password.value, { oldest: oldest.value, cursor })
    items.value = cursor ? [...items.value, ...page.items] : page.items
    more.value = page.more
    stats.value = page.stats
})
function sort(value) {
    oldest.value = value
    marked.value = new Set()
    load()
}
function mark(id) {
    const next = new Set(marked.value)
    if (!next.delete(id)) next.add(id)
    marked.value = next
}
async function remove() {
    const ids = [...marked.value]
    if (!await confirm({ title: `刪除 ${ids.length} 張圖片？`, message: '會從所有人的圖庫移除，不能復原。', confirmText: '刪除', danger: true })) return
    await run(() => deletePhotos(password.value, ids))
    if (error.value) return
    marked.value = new Set()
    load()
}
</script>

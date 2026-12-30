<!-- 丟圖片的地方：整個視窗都能放，也可以點按鈕選。圖片只留在瀏覽器裡 -->
<template>
    <div class="flex flex-col gap-3 rounded-2xl border-3 border-dashed p-3" :class="over ? 'border-brand bg-brand-soft' : 'border-hairline bg-fill'">
        <button type="button" class="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl text-center focus-visible:outline-3 focus-visible:outline-brand" @click="picker.click()">
            <span class="font-display text-2xl leading-tight">{{ over ? '放開就加入' : '把圖片丟進來' }}</span>
            <span class="text-base">或點這裡選圖片，可以一次多張</span>
        </button>
        <input ref="picker" type="file" accept="image/*" multiple class="hidden" @change="pick" />
        <ul v-if="photos.length" class="m-0 flex list-none flex-wrap gap-2 p-0">
            <li v-for="(src, i) in photos" :key="src" class="relative size-20">
                <img :src="src" :alt="`第 ${i + 1} 張圖片`" class="block size-full rounded-xl object-cover" />
                <button type="button" class="ng-btn-icon absolute! -top-1 -right-1 origin-top-right scale-75" :aria-label="`拿掉第 ${i + 1} 張`" @click="$emit('change', photos.filter(p => p !== src))"><NgIcon name="close" /></button>
            </li>
        </ul>
        <p class="m-0 text-base leading-snug">{{ photos.length > 1 ? `開始時從 ${photos.length} 張裡隨機抽一張。` : '' }}圖片只留在這台裝置，不會上傳。</p>
        <p v-if="error" role="alert" class="m-0 text-base font-bold text-danger-ink">{{ error }}</p>
    </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import NgIcon from '../NgIcon.vue'
import { loadSquarePhoto } from '../../engine/photo.js'

const props = defineProps({ photos: { type: Array, required: true } })
const emit = defineEmits(['change'])

const picker = ref(null)
const over = ref(false)
const error = ref('')

async function add(files) {
    if (!files.length) return
    error.value = ''
    const results = await Promise.allSettled(files.map(loadSquarePhoto))
    const loaded = results.filter(r => r.status === 'fulfilled').map(r => r.value)
    const failed = files.length - loaded.length
    if (failed) error.value = `有 ${failed} 個檔案打不開，請換 JPG 或 PNG。`
    emit('change', [...new Set([...props.photos, ...loaded])])
}
function pick(e) {
    add([...e.target.files])
    e.target.value = '' // 同一張也能再選一次
}

// 監聽整個視窗：丟歪了也收得到，瀏覽器不會跳去打開圖片
function onOver(e) {
    e.preventDefault()
    over.value = true
}
function onLeave(e) { if (!e.relatedTarget) over.value = false }
function onDrop(e) {
    e.preventDefault()
    over.value = false
    const files = [...e.dataTransfer.files]
    if (files.length) add(files)
    else error.value = '沒有收到圖片檔。網頁上的圖片請先存到電腦再丟進來。'
}
onMounted(() => {
    window.addEventListener('dragover', onOver)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', onDrop)
})
onUnmounted(() => {
    window.removeEventListener('dragover', onOver)
    window.removeEventListener('dragleave', onLeave)
    window.removeEventListener('drop', onDrop)
})
</script>

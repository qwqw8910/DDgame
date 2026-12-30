<!-- 開始前：選玩法與題目、調時間 -->
<template>
    <div class="flex min-h-0 flex-1 overflow-y-auto p-4">
        <section class="m-auto flex w-full max-w-md flex-col gap-4 rounded-3xl bg-raised p-5 side:max-w-3xl side:flex-row side:items-center side:gap-8 side:p-6">
            <div class="flex items-center gap-4 side:w-64 side:flex-none side:flex-col side:items-start">
                <BrokenPicture class="w-28 flex-none side:w-[min(100%,36dvh)]" />
                <div>
                    <h1 class="m-0 font-display text-[28px] leading-tight font-normal">九宮格<br>失控修復</h1>
                    <p class="mt-2 mb-0 text-base leading-relaxed">一個人畫中間，其他人只看得到一小塊，輪流把整張圖接完。</p>
                </div>
            </div>

            <div class="flex min-w-0 flex-1 flex-col gap-4">
                <LayoutPicker :value="settings.layout" :player-count="settings.slices" @change="id => settings.layout = id" />
                <div v-if="settings.layout === 'slices'" class="flex items-center gap-2">
                    <span class="flex-1 text-base font-bold">切幾片（多人時是人數）</span>
                    <button type="button" class="ng-btn-icon" aria-label="少一片" :disabled="settings.slices <= MIN_PLAYERS" @click="settings.slices--">−</button>
                    <span class="w-14 text-center text-base font-bold tabular-nums">{{ settings.slices }} 片</span>
                    <button type="button" class="ng-btn-icon" aria-label="多一片" :disabled="settings.slices >= MAX_PLAYERS" @click="settings.slices++">＋</button>
                </div>
                <div class="ng-seg" role="group" aria-label="題目來源">
                    <button type="button" :aria-pressed="topic.type === 'word'" @click="$emit('reroll')">系統出題</button>
                    <button type="button" :aria-pressed="topic.type === 'photo'" @click="picker.click()">用自己的圖片</button>
                </div>
                <input ref="picker" type="file" accept="image/*" class="hidden" @change="pickPhoto" />

                <div v-if="topic.type === 'word'" class="flex items-center gap-3 rounded-2xl bg-brand-soft p-3 pl-4">
                    <p class="m-0 min-w-0 flex-1 font-display text-2xl leading-tight">{{ topic.word }}</p>
                    <button type="button" class="ng-btn flex-none" @click="$emit('reroll')">換一題</button>
                </div>
                <div v-else class="flex items-center gap-3 rounded-2xl bg-brand-soft p-3">
                    <PhotoGrid :src="topic.src" :layout="layout" class="size-24 flex-none" />
                    <div class="min-w-0 flex-1">
                        <p class="m-0 mb-2 text-base leading-snug">圖片只留在這支手機，不會上傳。</p>
                        <button type="button" class="ng-btn" @click="picker.click()">換一張</button>
                    </div>
                </div>
                <p v-if="error" role="alert" class="m-0 text-base font-bold text-danger-ink">{{ error }}</p>

                <TrySettings :settings="settings" />

                <button type="button" class="ng-btn-primary" @click="$emit('begin')">開始修圖</button>
                <button v-if="saved" type="button" class="ng-btn" @click="$emit('resume')">{{ saved.turn < layoutOf(saved.layout).order.length ? `接著上次的（畫到第 ${saved.turn + 1} 塊）` : '看上次的成品' }}</button>
            </div>
        </section>
    </div>
</template>

<script setup>
import { ref } from 'vue'
import PhotoGrid from '../draw/PhotoGrid.vue'
import LayoutPicker from '../lobby/LayoutPicker.vue'
import BrokenPicture from './BrokenPicture.vue'
import TrySettings from './TrySettings.vue'
import { MIN_PLAYERS, MAX_PLAYERS } from '../../data/constants.js'
import { layoutOf } from '../../data/layouts.js'
import { loadSquarePhoto } from '../../engine/photo.js'

defineProps({
    layout: { type: Object, required: true },
    topic: { type: Object, required: true },
    settings: { type: Object, required: true },
    saved: { type: Object, default: null },
})
const emit = defineEmits(['photo', 'reroll', 'begin', 'resume'])

const picker = ref(null)
const error = ref('')

async function pickPhoto(e) {
    const [file] = e.target.files
    e.target.value = '' // 同一張也能再選一次
    if (!file) return
    error.value = ''
    try {
        emit('photo', await loadSquarePhoto(file))
    } catch {
        error.value = '這張圖片打不開，請換 JPG 或 PNG。'
    }
}
</script>

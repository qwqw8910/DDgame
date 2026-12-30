<!-- 開始前：丟圖片、選玩法與人數、調時間與線索大小 -->
<template>
    <div class="flex min-h-0 flex-1 overflow-y-auto p-4">
        <section class="m-auto flex w-full max-w-md flex-col gap-4 rounded-3xl bg-raised p-5 side:max-w-3xl side:flex-row side:items-center side:gap-8 side:p-6">
            <div class="flex items-center gap-4 side:w-64 side:flex-none side:flex-col side:items-start">
                <MiniBoard :layout="layout" current="C" class="w-28 flex-none side:w-[min(100%,36dvh)]" />
                <div>
                    <h1 class="m-0 font-display text-[28px] leading-tight font-normal">九宮格<br>失控修復</h1>
                    <p class="mt-2 mb-0 text-base leading-relaxed">{{ settings.mode === 'grid' ? '外圍 8 格各照著原圖中間靠自己那側往外畫' : `外圈照著原圖正中央的 ${settings.percent}% 往外畫` }}，最後把中間拿掉，只看四周補回來。</p>
                </div>
            </div>

            <div class="flex min-w-0 flex-1 flex-col gap-4">
                <PhotoDrop :photos="photos" @change="list => $emit('photos', list)" />
                <div class="ng-seg" role="group" aria-label="玩法">
                    <button v-for="m in LAYOUTS" :key="m.id" type="button" :aria-pressed="settings.mode === m.id" @click="settings.mode = m.id">{{ m.name }}</button>
                </div>
                <p v-if="settings.mode === 'grid'" class="m-0 text-base">一個人輪流畫 9 塊：外圍 8 格，最後補正中央。</p>
                <div v-else class="flex items-center gap-2">
                    <span class="flex-1 text-base font-bold">模擬幾個人<span class="block font-normal">{{ settings.players - 1 }} 人畫外圈，1 人畫中間</span></span>
                    <button type="button" class="ng-btn-icon" aria-label="少一人" :disabled="settings.players <= MIN_PLAYERS" @click="settings.players--">−</button>
                    <span class="w-14 text-center text-base font-bold tabular-nums">{{ settings.players }} 人</span>
                    <button type="button" class="ng-btn-icon" aria-label="多一人" :disabled="settings.players >= MAX_PLAYERS" @click="settings.players++">＋</button>
                </div>

                <TrySettings :settings="settings" />

                <button type="button" class="ng-btn-primary" :disabled="!photos.length" @click="$emit('begin')">{{ photos.length ? '開始修圖' : '先放一張圖片' }}</button>
                <button v-if="saved" type="button" class="ng-btn" @click="$emit('resume')">{{ saved.turn < layoutOf(saved.layout).order.length ? `接著上次的（畫到第 ${saved.turn + 1} 塊）` : '看上次的成品' }}</button>
            </div>
        </section>
    </div>
</template>

<script setup>
import MiniBoard from '../MiniBoard.vue'
import PhotoDrop from './PhotoDrop.vue'
import TrySettings from './TrySettings.vue'
import { LAYOUTS, MIN_PLAYERS, MAX_PLAYERS } from '../../data/constants.js'
import { layoutOf } from '../../data/layouts.js'

defineProps({
    layout: { type: Object, required: true },
    photos: { type: Array, required: true },
    settings: { type: Object, required: true }, // useTryGame 的 reactive 設定，直接改
    saved: { type: Object, default: null },
})
defineEmits(['photos', 'begin', 'resume'])
</script>

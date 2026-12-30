<!-- 畫中心格的人看的照片：整張標出分割線＋放大中間那塊 -->
<template>
    <div class="ng-guide flex flex-none items-center gap-3 self-center rounded-2xl bg-raised p-2.5">
        <PhotoGrid :src="src" :layout="layout" class="ng-guide-photo flex-none" />
        <div role="img" aria-label="放大的中間那格" class="ng-guide-photo flex-none border-3 border-brand" :style="zoom"></div>
        <p class="m-0 text-base leading-snug font-bold">只畫藍框<br>這一格的內容</p>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import PhotoGrid from './PhotoGrid.vue'

const props = defineProps({ src: { type: String, required: true }, layout: { type: Object, required: true } })
const zoom = computed(() => ({ background: `url("${props.src}") center / ${100 / props.layout.byId.C.frame.size}%` }))
</script>

<style scoped>
.ng-guide { margin: 12px 12px 0; }
.ng-guide-photo { width: 5.5rem; aspect-ratio: 1; }
/* 高度不夠時移到畫布左邊（見 DrawStage），兩張圖上下疊 */
@media (orientation: landscape), (max-height: 720px) {
    .ng-guide { flex-direction: column; margin: 0 0 0 8px; padding: 8px; }
    .ng-guide-photo { width: clamp(4.5rem, 20dvh, 10rem); }
}
@media (orientation: portrait) and (max-height: 720px) {
    .ng-guide-photo { width: 5rem; }
    .ng-guide p { width: 5rem; }
    .ng-guide br { display: none; }
}
</style>

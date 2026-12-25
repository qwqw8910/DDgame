<template>
    <!-- 地點的場景圖（劇本 locations[].image）：放在卡片最上面、貼齊卡片邊緣，沒有圖就不顯示。
         外層要有 p-4（tile、手機底部面板都是）。還沒開放的地點壓暗。
         compact：電腦版用的矮版，下面的地點名稱疊在淡出的地方，線索卡才不會被擠出畫面 -->
    <div v-if="src && !failed" :class="['-mx-4 -mt-4 overflow-hidden', compact ? '-mb-4' : 'mb-3']" aria-hidden="true">
        <img :key="src" :src="src" alt="" draggable="false" @error="failed = true"
            :class="['sm-loc-scene block w-full object-cover', compact ? 'aspect-[4/1]' : 'aspect-[5/2]', !open && 'is-locked']" />
    </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { assetUrl } from '../../data/constants.js'

const props = defineProps({
    scriptId: { type: String, required: true },
    location: { type: Object, required: true },
    open: { type: Boolean, default: true },
    compact: { type: Boolean, default: false },
})
const src = computed(() => assetUrl(props.scriptId, props.location.image))
const failed = ref(false)
watch(src, () => { failed.value = false })
</script>

<style scoped>
/* 走進現場：由暗到亮，鏡頭慢慢往前；底部淡出，接到下面的文字 */
.sm-loc-scene {
    mask-image: linear-gradient(black 62%, transparent);
    animation: sm-loc-in 900ms ease-out, sm-loc-push 9s ease-out both;
}
.sm-loc-scene.is-locked { filter: grayscale(1) brightness(0.45); }
@keyframes sm-loc-in { from { opacity: 0; } }
@keyframes sm-loc-push { from { transform: scale(1); } to { transform: scale(1.06); } }
@media (prefers-reduced-motion: reduce) {
    .sm-loc-scene { animation: none; }
}
</style>

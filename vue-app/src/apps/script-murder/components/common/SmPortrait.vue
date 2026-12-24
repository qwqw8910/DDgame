<template>
    <!--
      角色立繪：有圖（劇本 roles[].portrait／victim.portrait）就顯示圖，沒有或載入失敗就退回「名字第一個字」的頭像。
        shape="circle" 圓形大頭（聚光燈、人物表、開票）：把半身立繪放大裁到臉
        shape="card"   直式 3:4 卡片（手冊頂部、兇手檔案、序章）：整張半身立繪
      size：寬度（rem）；card 的高度自動是寬的 4/3。外框顏色＝角色固定色。
    -->
    <span :class="['sm-portrait', `sm-portrait--${shape}`]" :style="boxStyle" aria-hidden="true">
        <img v-if="src && !failed" :src="src" alt="" loading="lazy" draggable="false" class="sm-portrait-img" @error="failed = true" />
        <span v-else class="sm-portrait-initial">{{ initial }}</span>
    </span>
</template>

<script setup>
import { ref, computed, inject, watch } from 'vue'
import { assetUrl, SM_SCRIPT } from '../../data/constants.js'
import { roleColorVar } from '../../data/roleColors.js'

const props = defineProps({
    roleId: { type: String, default: '' },
    victim: { type: Boolean, default: false },  // 死者（不在 roles 裡）
    shape: { type: String, default: 'circle' }, // circle | card
    size: { type: Number, default: 3 },         // 寬度 rem
})
const script = inject(SM_SCRIPT, null)

const person = computed(() => {
    const s = script?.value
    if (!s) return null
    return props.victim ? s.victim : s.roles?.find(r => r.id === props.roleId) ?? null
})
const src = computed(() => (person.value?.portrait ? assetUrl(script.value.id, person.value.portrait) : ''))
const failed = ref(false)
watch(src, () => { failed.value = false })

const initial = computed(() => person.value?.name?.slice(0, 1) ?? '')
const color = computed(() => (props.victim ? 'var(--sm-victim)' : roleColorVar(script?.value, props.roleId) ?? 'var(--color-brand)'))
const boxStyle = computed(() => ({
    '--who': color.value,
    width: `${props.size}rem`,
    height: `${props.shape === 'card' ? (props.size * 4) / 3 : props.size}rem`,
    fontSize: `${props.size * 0.46}rem`,
}))
</script>

<style>
/* 放在 components 層：外面傳進來的 Tailwind class（lg:hidden、grayscale…）才蓋得過 */
@layer components {
    .sm-portrait {
        position: relative;
        display: inline-grid;
        flex-shrink: 0;
        place-items: center;
        overflow: hidden;
        background: color-mix(in srgb, var(--who) 18%, var(--color-fill));
        color: var(--who);
        box-shadow: 0 0 0 2px var(--who);
    }
    .sm-portrait--circle { border-radius: 999px; }
    .sm-portrait--card { border-radius: 0.6rem; }
    .sm-portrait-initial { font-family: var(--font-display); line-height: 1; }
    .sm-portrait-img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
        object-position: 50% 15%;
    }
    /* 圓形：半身立繪（3:4，臉在上方約 40% 處）放大後對準臉；數值照實際立繪試出來的，換劇本可用 --sm-face-zoom 微調 */
    .sm-portrait--circle .sm-portrait-img {
        transform: scale(var(--sm-face-zoom, 1.45));
        transform-origin: 50% 45%;
    }
}
</style>

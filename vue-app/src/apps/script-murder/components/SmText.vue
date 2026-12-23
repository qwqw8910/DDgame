<template>
    <!-- 文字裡的角色名稱套上固定顏色（顏色之外名稱本身就是文字，不只靠顏色辨識） -->
    <template v-for="(p, i) in parts" :key="i">
        <span v-if="p.color" class="font-medium" :style="{ color: `var(--sm-${p.color})` }">{{ p.text }}</span>
        <template v-else>{{ p.text }}</template>
    </template>
</template>

<script setup>
import { computed, inject } from 'vue'
import { SM_NAMES, splitNames } from '../data/roleColors.js'

const props = defineProps({ text: { type: [String, Number], default: '' } })
const index = inject(SM_NAMES, null)
const parts = computed(() => splitNames(props.text, index?.value))
</script>

<style>
/* 深色（預設）：300 色階，對 #1C1917 皆 > 8:1 */
:root, .sm-on-dark {
    --sm-c0: #7DD3FC; --sm-c1: #F0ABFC; --sm-c2: #FCD34D; --sm-c3: #6EE7B7;
    --sm-c4: #C4B5FD; --sm-c5: #FDBA74; --sm-c6: #5EEAD4; --sm-c7: #BEF264;
    --sm-victim: #FCA5A5;
}
/* 淺色：700 色階，對白底皆 > 4.5:1 */
[data-theme="light"] {
    --sm-c0: #0369A1; --sm-c1: #A21CAF; --sm-c2: #B45309; --sm-c3: #047857;
    --sm-c4: #6D28D9; --sm-c5: #C2410C; --sm-c6: #0F766E; --sm-c7: #4D7C0F;
    --sm-victim: #B91C1C;
}
[data-theme="light"] .sm-on-dark {
    --sm-c0: #7DD3FC; --sm-c1: #F0ABFC; --sm-c2: #FCD34D; --sm-c3: #6EE7B7;
    --sm-c4: #C4B5FD; --sm-c5: #FDBA74; --sm-c6: #5EEAD4; --sm-c7: #BEF264;
    --sm-victim: #FCA5A5;
}
</style>

<template>
    <!-- 圖示：有圖用圖，沒有就退回 emoji（素材登記在 data/assets.js） -->
    <img v-if="src" :src="src" :width="size" :height="size" alt="" draggable="false"
        class="inline-block shrink-0 object-contain align-middle" />
    <span v-else class="inline-block shrink-0 text-center leading-none align-middle" aria-hidden="true"
        :style="{ fontSize: `${size}px`, width: `${size}px`, height: `${size}px`, lineHeight: `${size}px` }">{{ icon }}</span>
</template>

<script setup>
import { computed } from 'vue'
import { ROLE_ASSETS, ICON_ASSETS, roleImg, iconImg } from '../data/assets.js'

const props = defineProps({
    // 'icon'：功能圖示；'role'：角色
    kind: { type: String, default: 'icon' },
    id: { type: String, required: true },
    size: { type: Number, default: 24 },
})

const table = computed(() => (props.kind === 'role' ? ROLE_ASSETS : ICON_ASSETS))
const icon = computed(() => table.value[props.id]?.icon ?? '❔')
const src = computed(() => (props.kind === 'role' ? roleImg(props.id) : iconImg(props.id)))
</script>

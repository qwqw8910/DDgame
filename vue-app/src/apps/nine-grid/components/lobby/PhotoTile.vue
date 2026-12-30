<!-- 挑照片用的一格：縮圖、誰傳的、什麼時候傳的、玩過沒；內建名畫只有名稱 -->
<template>
    <button type="button" :aria-pressed="selected" :aria-label="label"
        class="relative flex w-full cursor-pointer flex-col rounded-xl border-0 bg-fill p-0 text-left text-ink aria-pressed:outline-4 aria-pressed:outline-brand focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-brand disabled:cursor-default disabled:opacity-50">
        <img :src="photo.thumb" alt="" loading="lazy" class="block aspect-square w-full rounded-t-xl bg-hairline object-cover" />
        <span v-if="selected" class="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-brand text-on-brand"><NgIcon name="check" class="size-5!" /></span>
        <span v-if="photo.played" class="absolute top-1.5 left-1.5 rounded-lg bg-(--ng-bench) px-2 text-base font-bold text-white">玩過</span>
        <span class="w-full px-2 py-1.5 text-base leading-snug"><span v-if="photo.owner" class="block truncate font-bold">{{ photo.owner }}</span><span class="block truncate" :class="photo.title ? 'font-bold' : 'text-ink-muted'">{{ photo.title || when }}</span></span>
    </button>
</template>

<script setup>
import { computed } from 'vue'
import NgIcon from '../NgIcon.vue'

const props = defineProps({
    photo: { type: Object, required: true }, // { id, thumb, owner, at, played }；內建名畫是 { id, thumb, title }
    selected: { type: Boolean, default: false },
})

const when = computed(() => {
    const date = new Date(props.photo.at)
    const minutes = (Date.now() - date) / 60000
    if (minutes < 1) return '剛剛'
    if (minutes < 60) return `${Math.floor(minutes)} 分鐘前`
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} 小時前`
    const year = date.getFullYear() === new Date().getFullYear() ? '' : `${date.getFullYear()}/`
    return `${year}${date.getMonth() + 1}/${date.getDate()}`
})
const label = computed(() => props.photo.title || [props.photo.owner && `${props.photo.owner}傳的圖片`, when.value, props.photo.played && '玩過'].filter(Boolean).join('，'))
</script>

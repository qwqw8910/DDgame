<template>
    <div class="grid gap-3" role="radiogroup" aria-label="選擇劇本">
        <button v-for="s in catalog" :key="s.id" type="button" role="radio" :aria-checked="s.id === selectedId"
            :disabled="!isHost" :class="['group flex flex-col overflow-hidden rounded-inset border-0 p-0 text-left transition-[box-shadow] duration-150',
                'enabled:cursor-pointer disabled:cursor-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                s.id === selectedId ? 'bg-brand-soft shadow-[inset_0_0_0_2px_var(--color-brand)]' : 'bg-fill shadow-[inset_0_0_0_1px_var(--color-hairline)]']"
            @click="emit('select', s.id)">
            <img v-if="s.cover" :src="assetUrl(s.id, s.cover)" alt="" class="aspect-video w-full object-cover" loading="lazy" />
            <span class="flex flex-col gap-1.5 p-3">
                <span class="flex flex-wrap items-baseline justify-between gap-2">
                    <span class="font-display text-xl text-ink">{{ s.title }}</span>
                    <span class="text-base font-medium text-brand">{{ s.players }} 人（固定）</span>
                </span>
                <span class="text-base leading-snug text-ink-muted">{{ s.summary }}</span>
                <span class="flex flex-wrap gap-1.5 text-sm text-ink-muted">
                    <span class="rounded-full bg-raised px-2 py-0.5">約 {{ s.durationMin }} 分鐘</span>
                    <span class="rounded-full bg-raised px-2 py-0.5">難度：{{ s.difficulty }}</span>
                    <span v-for="t in s.tags" :key="t" class="rounded-full bg-raised px-2 py-0.5">{{ t }}</span>
                </span>
            </span>
        </button>
    </div>
</template>

<script setup>
import { assetUrl } from '../../data/constants.js'

defineProps({
    catalog: { type: Array, default: () => [] },
    selectedId: { type: String, default: '' },
    isHost: { type: Boolean, default: false },
})
const emit = defineEmits(['select'])
</script>

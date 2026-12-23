<template>
    <article :class="['rounded-inset p-3', clue.text ? 'bg-raised shadow-(--shadow-tile)' : 'bg-fill shadow-[inset_0_0_0_1px_var(--color-hairline)]']">
        <header class="flex flex-wrap items-baseline justify-between gap-2">
            <h4 class="m-0 text-lg font-medium text-ink">{{ clue.title }}</h4>
            <span class="text-sm text-ink-muted">{{ badge }}</span>
        </header>

        <!-- 看得到內容 -->
        <template v-if="clue.text">
            <img v-if="clue.image" :src="assetUrl(scriptId, clue.image)" alt="" class="mt-2 w-full rounded-inset" loading="lazy" />
            <p class="m-0 mt-2 text-base leading-relaxed text-ink">{{ clue.text }}</p>
            <div v-if="mine" class="mt-3 flex flex-wrap gap-2">
                <button v-if="!clue.public" type="button" :class="smallBtn + ' bg-brand text-on-brand'" @click="emit('reveal', clue.id)">公開到桌上</button>
                <button v-if="clue.deep === 'available' && canSearch" type="button" :class="smallBtn + ' bg-fill text-ink hover:bg-hairline'"
                    :disabled="points <= 0" @click="emit('deep', clue.id)">深入調查（1 點）</button>
            </div>
            <button v-else-if="clue.public && clue.deep === 'available' && canSearch" type="button"
                :class="smallBtn + ' mt-3 bg-fill text-ink hover:bg-hairline'" :disabled="points <= 0" @click="emit('deep', clue.id)">
                深入調查（1 點）
            </button>
            <p v-if="clue.deep === 'later'" class="m-0 mt-2 text-sm text-ink-muted">好像還能查得更深，但現在查不出來，之後的幕次再試試。</p>
            <p v-else-if="clue.deep === 'taken'" class="m-0 mt-2 text-sm text-ink-muted">已經有人深入調查過了。</p>
        </template>

        <!-- 還沒被翻 -->
        <button v-else-if="clue.available" type="button" :class="smallBtn + ' mt-2 bg-brand text-on-brand'"
            :disabled="!canSearch || points <= 0" @click="emit('search', clue.id)">
            搜查（1 點）
        </button>

        <!-- 被別人拿走 -->
        <p v-else-if="clue.taken" class="m-0 mt-1 text-base text-ink-muted">已被 {{ ownerName }} 取得</p>
    </article>
</template>

<script setup>
import { computed } from 'vue'
import { assetUrl } from '../data/constants.js'
import { smallBtn } from '../data/ui.js'

const props = defineProps({
    clue: { type: Object, required: true },
    scriptId: { type: String, required: true },
    myId: { type: String, default: '' },
    names: { type: Object, default: () => ({}) },
    canSearch: { type: Boolean, default: false },
    points: { type: Number, default: 0 },
})
const emit = defineEmits(['search', 'deep', 'reveal'])

const mine = computed(() => !!props.myId && props.clue.owner === props.myId)
const ownerName = computed(() => props.names[props.clue.owner] ?? '某人')
const badge = computed(() => {
    const c = props.clue
    if (c.public) return '已公開'
    if (mine.value) return '只有你看得到'
    if (c.text) return ''
    if (c.taken) return '已被取得'
    return '未調查'
})
</script>

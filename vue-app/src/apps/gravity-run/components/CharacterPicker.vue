<template>
    <!--
      角色與顏色選擇（單人入口、同機每位玩家各一份）。
      taken：{ [colorId]: '被誰用了' }；點到別人用的顏色會自動換成下一個空的顏色並提示。
    -->
    <div class="flex flex-col" :class="compact ? 'gap-1.5' : 'gap-3'">
        <div role="radiogroup" :aria-label="`${who}角色造型`" class="flex flex-wrap" :class="compact ? 'gap-1' : 'gap-2'">
            <button v-for="ch in CHARACTERS" :key="ch.id" type="button" role="radio" :aria-checked="modelValue.character === ch.id"
                :aria-label="ch.name" :title="ch.name" @click="pickCharacter(ch.id)"
                class="grid cursor-pointer place-items-center border-0 bg-fill transition-[background-color,box-shadow,scale] duration-150 ease-soft active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
                :class="[compact ? 'size-9 rounded-lg p-1.5' : 'size-12 rounded-inset p-2.5',
                    modelValue.character === ch.id ? 'shadow-[inset_0_0_0_2px_var(--color-ink)]' : 'shadow-[inset_0_0_0_1px_var(--color-hairline)] hover:bg-raised']">
                <CharIcon :shape="ch.shape" :color="hex" class="size-full" />
            </button>
        </div>
        <div role="radiogroup" :aria-label="`${who}顏色`" class="flex flex-wrap" :class="compact ? 'gap-1' : 'gap-2'">
            <button v-for="c in COLORS" :key="c.id" type="button" role="radio" :aria-checked="modelValue.color === c.id"
                :aria-label="taken[c.id] ? `${c.name}（${taken[c.id]} 已使用）` : c.name" :title="c.name" @click="pickColor(c.id)"
                class="relative cursor-pointer rounded-full border-0 p-0 transition-[scale,opacity] duration-150 ease-soft active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
                :class="[compact ? 'size-7' : 'size-9', taken[c.id] ? 'opacity-30' : '',
                    modelValue.color === c.id ? 'shadow-[0_0_0_2px_var(--color-canvas),0_0_0_4px_var(--color-ink)]' : '']"
                :style="{ backgroundColor: colorHex[c.id] }" />
        </div>
        <p v-if="!compact" class="m-0 text-base text-ink-muted">{{ current.name }}</p>
        <p v-if="hint" class="m-0 text-sm text-warning-ink" role="status">{{ hint }}</p>
    </div>
</template>

<script setup>
import { computed, ref, onUnmounted } from 'vue'
import CharIcon from './CharIcon.vue'
import { CHARACTERS, COLORS, characterById, resolveColor } from '../data/constants.js'

const props = defineProps({
    modelValue: { type: Object, required: true }, // { character, color }
    taken: { type: Object, default: () => ({}) },
    compact: { type: Boolean, default: false },
    who: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue'])

// 色票依主題不同：監看 <html data-theme> 變化，切深淺色時重新讀取
const themeTick = ref(0)
const themeObserver = typeof MutationObserver === 'undefined' ? null
    : new MutationObserver(() => { themeTick.value++ })
themeObserver?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
const colorHex = computed(() => {
    void themeTick.value
    return Object.fromEntries(COLORS.map(c => [c.id, resolveColor(c.id)]))
})
const hex = computed(() => colorHex.value[props.modelValue.color])
const current = computed(() => characterById(props.modelValue.character))

const hint = ref('')
let hintTimer = 0
function say(msg) {
    hint.value = msg
    clearTimeout(hintTimer)
    hintTimer = setTimeout(() => { hint.value = '' }, 2200)
}
onUnmounted(() => {
    clearTimeout(hintTimer)
    themeObserver?.disconnect()
})

function pickCharacter(id) {
    emit('update:modelValue', { ...props.modelValue, character: id })
}

function pickColor(id) {
    if (props.taken[id]) {
        // 顏色不可重複：從被點的顏色往後找第一個空的
        const start = COLORS.findIndex(c => c.id === id)
        const free = COLORS.map((_, k) => COLORS[(start + k) % COLORS.length]).find(c => !props.taken[c.id])
        if (!free) return
        emit('update:modelValue', { ...props.modelValue, color: free.id })
        say(`${COLORS[start].name}已被 ${props.taken[id]} 使用，幫你換成${free.name}`)
        return
    }
    emit('update:modelValue', { ...props.modelValue, color: id })
}
</script>

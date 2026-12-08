<template>
    <div class="flex flex-col items-center gap-4">
        <SwTimer :ends-at="endsAt" :total="total" :now="now" variant="ring" :tick="canWrite && !quiet" />

        <form v-if="canWrite" class="flex w-full max-w-sm flex-col gap-2" @submit.prevent="send">
            <!-- 不用 v-model：中文輸入法組字中 v-model 不會更新，Android 鍵盤常常一直停在組字狀態，
                 送出鈕就一直是 disabled、按 Enter 也送不出去，時間到變成空白 -->
            <label class="sr-only" for="sw-word-input">你的詞</label>
            <input id="sw-word-input" :value="draft" ref="inputRef" type="text" maxlength="12" autocomplete="off" autocapitalize="off"
                enterkeyhint="send" placeholder="第一個想到的詞"
                class="h-14 w-full rounded-inset border-0 bg-fill px-4 text-center font-display text-3xl text-ink shadow-[inset_0_0_0_1px_var(--color-hairline)] placeholder:text-ink-faint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                @input="onInput" @keydown.enter="onEnter" />
            <p class="m-0 min-h-6 text-center text-base" :class="shownError ? 'text-danger-ink' : 'text-ink-faint'" aria-live="polite">
                {{ shownError || (myWord ? `已送出「${myWord}」，截止前可再改` : '寫好按送出，全員送出就立刻揭曉') }}
            </p>
            <button type="submit" :class="primaryBtn" :disabled="!draft.trim()">{{ myWord ? '更新答案' : '送出' }}</button>
        </form>
        <p v-else class="m-0 text-base text-ink-muted">你正在觀戰，這一輪等大家寫完。</p>
    </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { checkWord, normalizeWord } from '../data/constants.js'
import { primaryBtn } from '../data/ui.js'
import SwTimer from './SwTimer.vue'

const props = defineProps({
    endsAt: { type: Number, default: null },      // 本輪截止時間（ms）
    now: { type: Number, required: true },
    total: { type: Number, required: true },      // 總秒數
    myWord: { type: String, default: null },
    canWrite: { type: Boolean, default: true },
    round: { type: Number, required: true },
    usedWords: { type: Array, default: () => [] }, // 接龍：前面用過的詞
    serverError: { type: String, default: '' },    // 伺服器退回的錯誤，顯示在提示行
})
const emit = defineEmits(['submit', 'clear-error'])

const seconds = computed(() => (props.endsAt ? (props.endsAt - props.now) / 1000 : 0))

const draft = ref(props.myWord ?? '')
const hint = ref('')
const inputRef = ref(null)
const shownError = computed(() => hint.value || props.serverError)

// 已送出且輸入框內容沒改過：不用再提醒倒數
const quiet = computed(() => !!props.myWord && normalizeWord(draft.value) === props.myWord)

// 新的一輪清空輸入框並聚焦
watch(() => props.round, () => { draft.value = ''; hint.value = ''; autoSent = false; lastSent = null; inputRef.value?.focus() })
onMounted(() => inputRef.value?.focus())

function onInput(e) {
    draft.value = e.target.value
    hint.value = ''
    emit('clear-error')
}

// 注音選字時按的 Enter 只用來確認選字，不送出
function onEnter(e) {
    if (e.isComposing) e.preventDefault()
}

// 以輸入框實際的字為準（組字中 draft 可能還沒同步）
const currentText = () => normalizeWord(inputRef.value?.value ?? draft.value)

// 接龍：用過的詞（不分大小寫）送出前先擋
function problem(text) {
    const err = checkWord(text)
    if (err) return err
    const key = text.toLowerCase()
    return props.usedWords.some(w => w.toLowerCase() === key) ? '這個詞前面用過了' : ''
}

function send() {
    const text = currentText()
    const err = problem(text)
    if (err) { hint.value = err; return }
    draft.value = text
    // 連按 Enter 不重送同一個詞（避免最後一人送出後立刻揭曉，第二下跳出錯誤提示）
    if (text === lastSent || text === props.myWord) return
    lastSent = text
    emit('submit', text)
}
let lastSent = null

// 保險：快到時間還有沒送出（或改過沒更新）的合法詞，自動幫忙送出
let autoSent = false
watch(seconds, (s) => {
    if (autoSent || !props.canWrite || s > 1.2 || s <= 0) return
    const text = currentText()
    if (!text || text === props.myWord || text === lastSent || problem(text)) return
    autoSent = true
    lastSent = text
    emit('submit', text)
})
</script>

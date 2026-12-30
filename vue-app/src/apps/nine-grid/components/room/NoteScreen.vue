<!-- 這一輪休息：看下一張的原圖寫一句說明；已經是最後一張時，替這張圖取名字 -->
<template>
    <div class="ng-review">
        <div class="ng-note min-h-0 flex-1 overflow-y-auto p-3">
            <form class="m-auto flex w-full max-w-md flex-col gap-3 rounded-3xl bg-raised p-4" @submit.prevent="send">
                <label for="ng-note-text" class="font-display text-2xl leading-tight">{{ hint ? '替下一張圖寫一句說明' : '替這張圖取個名字' }}</label>
                <img v-if="topic?.type === 'photo'" :src="topic.src" alt="原圖" class="ng-note-photo mx-auto aspect-square rounded-xl object-cover" />
                <p v-else-if="topic" class="m-0 rounded-2xl bg-brand-soft p-4 text-center font-display text-[32px] leading-tight">{{ topic.word }}</p>
                <p class="m-0 text-base leading-snug text-ink-muted">{{ hint ? '畫的人看不到原圖，只看得到你這句話。不要直接寫出答案。' : '修好之後會和成品一起公布。' }}</p>
                <div class="flex gap-2">
                    <input id="ng-note-text" v-model="text" type="text" :maxlength="NOTE_CHARS" autocomplete="off" enterkeyhint="send" :placeholder="hint ? '例：牠看起來很累' : '例：失控的早晨'"
                        class="min-h-13 min-w-0 flex-1 rounded-2xl border-2 border-hairline bg-white px-4 text-lg text-ink focus-visible:border-brand focus-visible:outline-none" />
                    <button type="submit" class="ng-btn-primary flex-none px-5!" :disabled="!changed">{{ saved ? '更新' : '送出' }}</button>
                </div>
                <p class="m-0 flex justify-between text-base" aria-live="polite"><span class="font-bold text-brand-ink">{{ saved && !changed ? '收到了，時間到之前都可以改' : '' }}</span><span class="tabular-nums">{{ text.length }} / {{ NOTE_CHARS }}</span></p>
            </form>
        </div>
        <div class="ng-review-side">
            <BenchPlate name="這一輪不用畫" :note="note">
                <p class="m-0 flex-none pr-1 font-display text-[32px] leading-none text-white tabular-nums">{{ secondsLeft }}<span class="ml-1 text-base">秒</span></p>
            </BenchPlate>
        </div>
    </div>
</template>

<script setup>
import { ref, computed, onBeforeUnmount } from 'vue'
import BenchPlate from '../BenchPlate.vue'
import { NOTE_CHARS } from '../../data/constants.js'

const props = defineProps({
    writing: { type: Object, required: true }, // { round, image, kind, text }；換一輪時由外面換 key 重建
    topic: { type: Object, default: null },
    note: { type: String, default: '' },
    secondsLeft: { type: Number, required: true },
})
const emit = defineEmits(['send'])

const { round } = props.writing
const hint = props.writing.kind === 'hint'
const text = ref(props.writing.text)
const saved = computed(() => props.writing.text)
const changed = computed(() => !!text.value.trim() && text.value.trim() !== saved.value)

function send() { if (changed.value) emit('send', round, text.value) }
// 時間到還沒按送出：打到一半的也送出去
onBeforeUnmount(send)
</script>

<style scoped>
.ng-note { display: flex; }
/* 鍵盤打開時高度很小，圖跟著縮，輸入框才留在畫面上 */
.ng-note-photo { width: min(100%, 38dvh); }
</style>

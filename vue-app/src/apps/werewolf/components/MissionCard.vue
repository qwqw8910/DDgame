<template>
    <!--
      我的任務卡：給沒玩過的人看「我是誰、怎麼贏、晚上和白天要做什麼」。
      只顯示自己的角色；每個角色的欄位與按鈕位置完全一樣（防止旁人從閱讀時間猜身份）。
      分頁切到背景時自動蓋回，避免螢幕分享時露出身份。
      用原生 <dialog> showModal()：焦點鎖在卡片內、Esc 可關、關閉後焦點回到開啟鈕。
    -->
    <dialog ref="dialogEl" aria-labelledby="ww-mission-title"
        class="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-md flex-col overflow-hidden rounded-tile border-0 bg-raised p-0 text-ink shadow-(--shadow-tile) open:flex open:animate-pop-in backdrop:bg-black/80 backdrop:backdrop-blur-sm"
        @click.self="close" @cancel.prevent="close" @close="open && close()">
        <template v-if="open && info">
            <div class="flex shrink-0 items-center gap-3 border-b border-hairline p-3">
                <img v-if="art" :src="art" alt="" draggable="false" class="aspect-[2/3] w-20 shrink-0 rounded-inset object-cover" />
                <WwIcon v-else kind="role" :id="role" :size="64" />
                <div class="min-w-0 flex-1">
                    <h2 id="ww-mission-title" class="m-0 text-2xl font-bold">你是{{ info.name }}</h2>
                    <p class="m-0 text-base text-ink-muted">{{ TEAM_NAMES[info.team] }}</p>
                </div>
                <span v-if="seconds > 0" role="timer" class="shrink-0 self-start font-mono text-xl font-bold tabular-nums">
                    {{ formatSeconds(seconds) }}
                </span>
            </div>

            <dl class="m-0 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-4">
                <div v-for="row in rows" :key="row.label" class="flex gap-3">
                    <span class="shrink-0 text-xl leading-7" aria-hidden="true">{{ row.emoji }}</span>
                    <div class="min-w-0">
                        <dt class="text-base text-ink-muted">{{ row.label }}</dt>
                        <dd class="m-0 text-base leading-relaxed">{{ row.text }}</dd>
                    </div>
                </div>
            </dl>

            <div class="flex shrink-0 gap-2 border-t border-hairline p-3">
                <button type="button" :class="[btnClass, 'bg-fill text-ink hover:bg-hairline', confirmLabel ? 'flex-1' : 'w-full']" @click="close">
                    蓋起來
                </button>
                <button v-if="confirmLabel" type="button" :class="[btnClass, 'flex-1 bg-brand font-medium text-on-brand']" @click="emit('confirm')">
                    {{ confirmLabel }}
                </button>
            </div>
        </template>
    </dialog>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import WwIcon from './WwIcon.vue'
import { ROLES, ROLE_GUIDE, TEAM_NAMES, winGoal, formatSeconds } from '../data/constants.js'
import { roleArt } from '../data/assets.js'

const props = defineProps({
    open: { type: Boolean, default: false },
    role: { type: String, default: null },
    winMode: { type: String, default: null },
    mates: { type: String, default: '' },   // 狼同伴名單；其他角色為空字串
    seconds: { type: Number, default: 0 },  // 發牌階段剩餘秒數；0 = 不顯示
    confirmLabel: { type: String, default: '' }, // 有值才顯示確認鈕
})
const emit = defineEmits(['close', 'confirm'])

const btnClass = 'inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full border-0 px-4 text-base transition-[background-color,scale] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none'

const info = computed(() => (props.role ? ROLES[props.role] : null))
const art = computed(() => (props.role ? roleArt(props.role) : null))
const rows = computed(() => {
    const guide = ROLE_GUIDE[props.role]
    if (!guide) return []
    return [
        { emoji: '🎯', label: '怎麼贏', text: winGoal(info.value.team, props.winMode) },
        { emoji: '🌙', label: '晚上要做什麼', text: guide.night },
        { emoji: '☀️', label: '白天要做什麼', text: guide.day },
        { emoji: '⚠️', label: '小心', text: guide.warn },
        { emoji: '🤝', label: '你知道的同伴', text: props.mates || '沒有。你不知道其他人的身份。' },
    ]
})

function close() {
    emit('close')
}

const dialogEl = ref(null)
// post：等內容渲染完才 showModal，焦點才會落在卡片內的按鈕
watch(() => props.open && !!info.value, (show) => {
    const el = dialogEl.value
    if (!el) return
    if (show && !el.open) el.showModal()
    else if (!show && el.open) el.close()
}, { flush: 'post' })

function onVisibility() {
    if (document.hidden && props.open) close()
}
onMounted(() => document.addEventListener('visibilitychange', onVisibility))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisibility))
</script>

<template>
    <!-- 夜晚的操作區內容（多個根節點，直接排進房間頁的操作卡片） -->
    <!-- 夜晚進度：所有人看到一樣的回合順序與目前位置 -->
    <!-- 手機直式輪到自己行動時收起，讓行動按鈕留在畫面內（狀態列仍顯示目前回合） -->
    <div v-if="view.night" class="flex-col gap-2 border-b border-hairline pb-3" :class="actingNow ? 'hidden side:flex' : 'flex'">
    <ol class="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="今晚的回合順序">
        <li v-for="(k, i) in view.night.steps" :key="k" :aria-current="!inPrelude && i === view.night.stepNo - 1 ? 'step' : undefined"
            class="rounded-full px-3 py-1 text-base"
            :class="!inPrelude && i === view.night.stepNo - 1 ? 'bg-brand font-semibold text-on-brand' : !inPrelude && i < view.night.stepNo - 1 ? 'text-ink-faint' : 'bg-fill text-ink'">
            <span v-if="!inPrelude && i < view.night.stepNo - 1" aria-label="已結束">✓ </span>
            <span v-else-if="!inPrelude && i === view.night.stepNo - 1" aria-hidden="true">▶ </span>{{ NIGHT_STEPS[k].name }}
        </li>
    </ol>
    <p class="m-0 text-base" role="status">{{ nightStepText }}</p>
    </div>

    <template v-if="me?.prompt && me.alive && !inPrelude">
    <!-- 守衛 -->
    <template v-if="me.prompt.step === 'guard'">
        <p class="m-0 text-lg font-semibold"><WwIcon id="guard" :size="22" /> 今晚要守護誰？</p>
        <p class="m-0 text-base text-ink-muted">在左邊點一個座位{{ me.prompt.forbiddenId ? `（不能連續守 ${seatLabel(me.prompt.forbiddenId)}）` : '' }}。</p>
        <template v-if="!me.prompt.done">
            <button type="button" :class="primaryBtnClass" :disabled="!picked"
                @click="emit('night-act', { target: picked })">{{ picked ? `守護 ${seatLabel(picked)}` : '先選一個座位' }}</button>
            <button type="button" :class="ghostBtnClass" @click="emit('night-act', { skip: true })">今晚不守</button>
        </template>
    </template>

    <!-- 狼人 -->
    <template v-else-if="me.prompt.step === 'wolves'">
        <p class="m-0 text-lg font-semibold"><WwIcon id="wolfAttack" :size="22" /> 今晚要刀誰？</p>
        <p class="m-0 text-base text-ink-muted">點座位提名，點同一個再按一次可取消。多數決，平票隨機。可以空刀、也可以刀自己人。</p>
        <p class="m-0 text-base">
            提名：<span class="text-ink-muted">{{ marksText }}</span>
        </p>
    </template>

    <!-- 女巫 -->
    <template v-else-if="me.prompt.step === 'witch'">
        <p class="m-0 text-lg font-semibold"><WwIcon id="antidote" :size="22" /> 女巫行動</p>
        <p class="m-0 text-base">
            {{ me.prompt.attackedId ? `今晚被襲擊的是 ${seatLabel(me.prompt.attackedId)}` : '今晚平安，沒有人被襲擊' }}
        </p>
        <template v-if="!me.prompt.done">
            <button type="button" :class="primaryBtnClass" :disabled="!canSave"
                @click="emit('night-act', { save: true })">
                {{ me.witch.antidote ? (canSave ? '使用解藥救他' : '無法使用解藥') : '解藥已用完' }}
            </button>
            <button type="button" :class="witchPoisonMode ? primaryBtnClass : ghostBtnClass" :disabled="!me.witch.poison"
                @click="emit('toggle-poison')">
                {{ me.witch.poison ? (witchPoisonMode ? '取消下毒' : '使用毒藥…') : '毒藥已用完' }}
            </button>
            <button v-if="witchPoisonMode" type="button" :class="primaryBtnClass" :disabled="!picked"
                @click="emit('night-act', { poison: picked })">{{ picked ? `毒殺 ${seatLabel(picked)}` : '在左邊選一個座位' }}</button>
            <button type="button" :class="ghostBtnClass" @click="emit('night-act', { skip: true })">這晚不用藥</button>
        </template>
    </template>

    <!-- 預言家 -->
    <template v-else-if="me.prompt.step === 'seer'">
        <p class="m-0 text-lg font-semibold"><WwIcon id="seerCheck" :size="22" /> 今晚要查驗誰？</p>
        <template v-if="!me.prompt.done">
            <button type="button" :class="primaryBtnClass" :disabled="!picked"
                @click="emit('night-act', { target: picked })">{{ picked ? `查驗 ${seatLabel(picked)}` : '先選一個座位' }}</button>
            <button type="button" :class="ghostBtnClass" @click="emit('night-act', { skip: true })">今晚不查</button>
        </template>
        <p v-else-if="latestSeer" class="m-0 text-lg">
            {{ seatLabel(latestSeer.targetId) }}：<b :class="latestSeer.isWolf ? 'text-ruby' : 'text-success-text'">{{ latestSeer.isWolf ? '狼人' : '好人' }}</b>
        </p>
    </template>

    <p v-if="me.prompt.done" class="m-0 text-base text-success-text">已完成，請等這一步結束（每一步時間固定）。</p>
    </template>
    <template v-else>
    <p class="m-0 text-lg font-semibold"><WwIcon id="mute" :size="22" /> 天黑請閉眼</p>
    <p class="m-0 text-base text-ink-muted">請在 Discord 關閉麥克風，等天亮。</p>
    </template>

    <!-- 夜間預測小遊戲：所有人（含死者、沒有技能的人、有技能的人）看到一模一樣的面板，只是好玩，不影響遊戲 -->
    <div v-if="me" class="flex flex-col gap-2 border-t border-hairline pt-3">
    <p class="m-0 text-base font-semibold">🔮 猜猜今晚誰會出局 <span class="font-normal text-ink-faint">（只是好玩，不影響遊戲）</span></p>
    <div class="flex flex-wrap gap-2" role="group" aria-label="預測今晚出局的人">
        <button v-for="s in aliveSeatList" :key="s.id" type="button" :aria-pressed="me.guess === s.id"
            :aria-label="`預測 ${seatLabel(s.id)}`"
            class="inline-flex size-11 cursor-pointer items-center justify-center rounded-full border-0 text-base font-bold tabular-nums transition-[background-color,scale] duration-150 active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
            :class="me.guess === s.id ? 'bg-brand text-on-brand' : 'bg-fill text-ink hover:bg-hairline'"
            @click="emit('guess', s.id)">{{ s.seatNo }}</button>
    </div>
    <p class="m-0 text-base text-ink-muted">
        {{ me.guess ? `你猜：${seatLabel(me.guess)}（再點一次取消）` : '點號碼猜一個，也可以不猜。' }}
        <span v-if="me.guessStats.total" class="text-ink-faint">　累計猜中 {{ me.guessStats.hits }} / {{ me.guessStats.total }} 夜</span>
    </p>
    </div>

    <!-- 狼人夜間頻道（房主開啟才有）：整個夜晚都在，不因輪到誰而變化 -->
    <div v-if="view.settings?.wolfChat && me?.role === 'wolf' && me.alive" class="flex flex-col gap-2 border-t border-hairline pt-3">
    <p class="m-0 text-base font-semibold">狼人頻道（只有狼人看得到）</p>
    <ul ref="wolfChatEl" class="m-0 flex max-h-32 list-none flex-col gap-1 overflow-y-auto p-0 text-base">
        <li v-for="m in me.wolfChat ?? []" :key="m.id" class="break-words">
            <span class="text-ink-muted">{{ seatLabel(m.from) }}：</span>{{ m.text }}
        </li>
        <li v-if="!(me.wolfChat ?? []).length" class="text-ink-faint">還沒有訊息</li>
    </ul>
    <form class="flex gap-2" @submit.prevent="sendWolfChat">
        <input v-model="chatText" type="text" maxlength="200" placeholder="跟同伴說…" aria-label="狼人頻道訊息"
            :class="inputClass" />
        <button type="submit" :class="ghostBtnClass">送出</button>
    </form>
    </div>
</template>

<script setup>
// ================================================================
//  月夜村莊 — 夜晚操作區：回合進度、各角色行動、夜間預測、狼人頻道
//  只負責顯示與送出意圖；選座位（picked）與毒藥模式由房間頁管理（盤面點選要用）。
// ================================================================
import { ref, computed, watch, nextTick } from 'vue'
import WwIcon from './WwIcon.vue'
import { NIGHT_STEPS } from '../data/constants.js'
import { inputClass, ghostBtnClass, primaryBtnClass } from '../data/ui.js'

const props = defineProps({
    view: { type: Object, required: true },
    me: { type: Object, default: null },
    myId: { type: String, default: null },
    picked: { type: String, default: null },
    inPrelude: { type: Boolean, default: false },      // 入夜緩衝中（還不能行動）
    actingNow: { type: Boolean, default: false },      // 輪到我行動：手機直式收起回合進度
    nightStepText: { type: String, default: '' },
    witchPoisonMode: { type: Boolean, default: false },
    seatLabel: { type: Function, required: true },
})
const emit = defineEmits(['night-act', 'toggle-poison', 'guess', 'wolf-chat'])

// 狼人提名一覽
const marksText = computed(() => {
    const marks = Object.entries(props.me?.wolfMarks ?? {})
    return marks.length ? marks.map(([w, t]) => `${props.seatLabel(w)}→${props.seatLabel(t)}`).join('、') : '還沒有人提名（空刀）'
})

// 女巫：有解藥、今晚有人被襲擊、不是自救或允許自救
const canSave = computed(() => {
    const p = props.me?.prompt
    return !!(p && props.me.witch?.antidote && p.attackedId && (p.attackedId !== props.myId || p.canSaveSelf))
})

// 預言家：本晚查驗結果
const latestSeer = computed(() => {
    const log = props.me?.seerLog ?? []
    return log.length ? log[log.length - 1] : null
})

const aliveSeatList = computed(() => (props.view?.seats ?? []).filter(s => s.alive))

// ── 狼人頻道 ──────────────────────────────────────────────────────
const chatText = ref('')
const wolfChatEl = ref(null)
function sendWolfChat() {
    const t = chatText.value.trim()
    if (!t) return
    emit('wolf-chat', t)
    chatText.value = ''
}
watch(() => props.me?.wolfChat?.length, () => nextTick(() => {
    if (wolfChatEl.value) wolfChatEl.value.scrollTop = wolfChatEl.value.scrollHeight
}))
</script>

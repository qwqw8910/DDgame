<template>
    <div class="grid grid-cols-3 gap-2 max-sm:grid-cols-1" role="radiogroup" aria-label="遊戲模式">
        <button v-for="m in MODE_CHOICES" :key="m.id" type="button" role="radio" :aria-checked="opts.mode === m.id"
            :disabled="!isHost"
            :class="[modeCard, opts.mode === m.id ? modeCardOn : modeCardOff]"
            @click="emit('set-options', { mode: m.id })">
            <span class="text-lg text-ink">{{ m.title }}</span>
            <span class="text-base leading-snug text-ink-muted">{{ m.desc }}</span>
        </button>
    </div>

    <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label v-if="opts.mode === 'prompts'" :class="fieldLabel">題目數量
            <select :class="selectClass" :disabled="!isHost" :value="opts.rounds"
                @change="e => emit('set-options', { rounds: +e.target.value })">
                <option v-for="r in roundChoices" :key="r" :value="r">{{ r }} 題</option>
            </select>
        </label>
        <label v-if="opts.mode !== 'relay'" :class="fieldLabel">思考時間
            <select :class="selectClass" :disabled="!isHost" :value="opts.timerSeconds"
                @change="e => emit('set-options', { timerSeconds: +e.target.value })">
                <option v-for="s in timerChoices" :key="s" :value="s">{{ s }} 秒</option>
            </select>
        </label>
        <template v-else>
            <label :class="fieldLabel">每棒時間
                <select :class="selectClass" :disabled="!isHost" :value="opts.turnSeconds"
                    @change="e => emit('set-options', { turnSeconds: +e.target.value })">
                    <option v-for="s in turnChoices" :key="s" :value="s">{{ s }} 秒{{ s <= 5 ? '（極限）' : '' }}</option>
                </select>
            </label>
            <label :class="fieldLabel">每人接幾次
                <select :class="selectClass" :disabled="!isHost" :value="opts.laps"
                    @change="e => emit('set-options', { laps: +e.target.value })">
                    <option v-for="n in lapChoices" :key="n" :value="n">{{ n }} 次（共 {{ segCount(n) }} 段{{ n * playerCount > RELAY_MAX_SEGMENTS ? `，上限 ${RELAY_MAX_SEGMENTS} 段` : '' }}）</option>
                </select>
            </label>
        </template>
        <label v-if="opts.mode !== 'relay'" :class="fieldLabel">揭曉停留
            <select :class="selectClass" :disabled="!isHost" :value="opts.revealSeconds"
                @change="e => emit('set-options', { revealSeconds: +e.target.value })">
                <option v-for="s in revealChoices" :key="s" :value="s">{{ s }} 秒</option>
            </select>
        </label>
        <label v-if="opts.mode === 'prompts'"
            class="flex min-h-11 items-center justify-between gap-3 rounded-inset bg-fill px-4 py-3 sm:col-span-2"
            :class="isHost ? 'cursor-pointer' : 'cursor-default'">
            <span class="flex flex-col gap-0.5">
                <span class="text-lg text-ink">終局挑戰</span>
                <span class="text-base leading-snug text-ink-muted">最後全員合作，一起收斂到同一個詞（最多 3 次）</span>
            </span>
            <input type="checkbox" class="size-5 shrink-0 accent-brand" :checked="opts.converge" :disabled="!isHost"
                @change="e => emit('set-options', { converge: e.target.checked })" />
        </label>
    </div>

    <p class="m-0 mt-4 text-base leading-relaxed text-ink-muted">
        <template v-if="opts.mode === 'relay'">玩法：抽一張主題卡，依隨機順序輪流接「三個字」，每棒只看得到上一個人寫的三個字。全部接完揭曉整段話，給別人的每一段按讚或大便，最後頒發神接手、大便製造機、閃電手、卡關王。約 {{ estimateMinutes }} 分鐘{{ estimateMinutes > 10 ? '，偏長，可以減少每人接的次數' : '' }}。</template>
        <template v-else-if="opts.mode === 'chain'">玩法：第 1 輪給題目，之後每輪看上一輪大家的詞，寫一個新詞（用過的不能再寫）。同詞 k 人各得 k−1 分；全員同詞 +3 並提早通關。共 {{ CHAIN_ROUNDS }} 輪，約 {{ estimateMinutes }} 分鐘。</template>
        <template v-else>玩法：每題同時寫下第一個想到的詞。同詞 k 人，每人得 k−1 分；全員同詞再各 +3。約 {{ estimateMinutes }} 分鐘一局。</template>
    </p>
</template>

<script setup>
import { computed } from 'vue'
import { MIN_PLAYERS, ROUND_PRESETS, TIMER_PRESETS, REVEAL_PRESETS, RELAY_MAX_SEGMENTS, CHAIN_ROUNDS, MODE_CHOICES, TURN_PRESETS, LAP_PRESETS } from '../data/constants.js'
import { selectClass, modeCard, modeCardOn, modeCardOff, fieldLabel } from '../data/ui.js'

const props = defineProps({
    opts: { type: Object, required: true },
    isHost: { type: Boolean, default: false },
    playerCount: { type: Number, required: true },
})
const emit = defineEmits(['set-options'])

// 計時與題數選項：預設值之外若房主設過自訂值也要列出
const choices = (presets, current) => [...new Set([...presets, current])].sort((a, b) => a - b)
const timerChoices = computed(() => choices(TIMER_PRESETS, props.opts.timerSeconds))
const roundChoices = computed(() => choices(ROUND_PRESETS, props.opts.rounds))
const revealChoices = computed(() => choices(REVEAL_PRESETS, props.opts.revealSeconds))
const segCount = n => Math.min(n * Math.max(MIN_PLAYERS, props.playerCount), RELAY_MAX_SEGMENTS)
const turnChoices = computed(() => choices(TURN_PRESETS, props.opts.turnSeconds))
const lapChoices = computed(() => choices(LAP_PRESETS, props.opts.laps))
const estimateMinutes = computed(() => {
    const o = props.opts
    if (o.mode === 'relay') {
        const segs = segCount(o.laps)
        return Math.max(2, Math.round((segs * (o.turnSeconds * 0.7 + 1) + 75) / 60))
    }
    const perRound = o.timerSeconds * 0.7 + o.revealSeconds + 5
    const rounds = o.mode === 'chain' ? CHAIN_ROUNDS : o.rounds + (o.converge ? 1.5 : 0)
    return Math.max(3, Math.round((perRound * rounds) / 60))
})
</script>

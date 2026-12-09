<template>
    <div class="flex flex-col gap-4">
        <p class="m-0 text-base text-ink-muted">
            板子：{{ boardText }}
        </p>
        <label class="flex flex-col gap-1 text-base text-ink">
            勝負模式
            <select :class="selectClass" :disabled="!isHost" :value="view.settings.winMode"
                @change="emit('settings', { winMode: $event.target.value })">
                <option v-for="(label, k) in WIN_MODE_LABELS" :key="k" :value="k">{{ label }}</option>
            </select>
        </label>
        <label class="flex flex-col gap-1 text-base text-ink">
            每人發言時間
            <select :class="selectClass" :disabled="!isHost" :value="view.settings.speakSeconds"
                @change="emit('settings', { speakSeconds: Number($event.target.value) })">
                <option v-for="s in SPEAK_CHOICES" :key="s" :value="s">{{ s }} 秒</option>
            </select>
        </label>
        <label class="flex flex-col gap-1 text-base text-ink">
            夜晚每一步時間（狼人那一步多 10 秒）
            <select :class="selectClass" :disabled="!isHost" :value="view.settings.nightStepSeconds"
                @change="emit('settings', { nightStepSeconds: Number($event.target.value) })">
                <option v-for="s in NIGHT_STEP_CHOICES" :key="s" :value="s">{{ s }} 秒</option>
            </select>
        </label>
        <label class="flex min-h-11 items-center gap-3 text-base text-ink">
            <input type="checkbox" class="size-5 cursor-pointer accent-[var(--color-brand)]" :disabled="!isHost"
                :checked="view.settings.deadSeeAll" @change="emit('settings', { deadSeeAll: $event.target.checked })" />
            出局的人可以看到所有人的身份
        </label>
        <label class="flex min-h-11 items-center gap-3 text-base text-ink">
            <input type="checkbox" class="size-5 cursor-pointer accent-[var(--color-brand)]" :disabled="!isHost"
                :checked="view.settings.wolfChat" @change="emit('settings', { wolfChat: $event.target.checked })" />
            狼人夜晚可以打字溝通（傳統玩法沒有，只能靠提名標記）
        </label>
        <label class="flex flex-col gap-1 text-base text-ink">
            丟東西（番茄、拖鞋、花）
            <select :class="selectClass" :disabled="!isHost" :value="view.settings.throwMode ?? 'all'"
                @change="emit('settings', { throwMode: $event.target.value })">
                <option v-for="(label, k) in THROW_MODE_LABELS" :key="k" :value="k">{{ label }}</option>
            </select>
        </label>
        <p class="m-0 text-base text-ink-faint">夜晚每一步的時間是固定的（有人行動完也要等），這樣沒人能從節奏猜出誰有能力。</p>

        <div v-if="view.devBots && isHost" class="flex flex-col gap-2 rounded-tile border border-dashed border-hairline p-3">
            <div class="flex flex-wrap items-center gap-2">
                <button type="button" :class="primaryBtnClass" @click="emit('solo')">🎮 單人試玩（6 人，機器人補滿，立刻開始）</button>
            </div>
            <p class="m-0 text-base text-ink-faint">只有你一個真人，其餘座位由機器人自動行動，用來查看每個階段的畫面與說明。僅限測試環境，正式環境不會出現。</p>
        </div>
        <div v-if="view.devBots && isHost" class="flex flex-wrap items-center gap-2">
            <span class="text-base text-ink-muted">測試用機器人補滿：</span>
            <button v-for="n in BOARD_SIZES" :key="n" type="button" :class="ghostBtnClass" @click="emit('bots', n)">{{ n }} 人</button>
            <button type="button" :class="ghostBtnClass" @click="emit('bots', 0)">移除</button>
        </div>
    </div>
</template>

<script setup>
// 月夜村莊 — 大廳設定（板子說明、勝負模式、發言與夜晚時間、測試機器人）；非房主只能看
import { selectClass, ghostBtnClass, primaryBtnClass } from '../data/ui.js'
import { THROW_MODE_LABELS } from '../data/play.js'
import { WIN_MODE_LABELS, SPEAK_CHOICES, NIGHT_STEP_CHOICES, BOARD_SIZES } from '../data/constants.js'

defineProps({
    view: { type: Object, required: true },
    isHost: { type: Boolean, default: false },
    boardText: { type: String, default: '' },
})
const emit = defineEmits(['settings', 'bots', 'solo'])
</script>

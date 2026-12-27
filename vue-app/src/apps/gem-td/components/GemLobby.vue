<template>
    <!-- 等待大廳：房號、玩家、房主設定（快速設定 + 進階）、開始遊戲 -->
    <main class="mx-auto flex w-full max-w-[520px] flex-1 flex-col gap-6 overflow-y-auto px-4 py-6">
        <div>
            <h1 class="m-0 font-sans text-3xl font-bold text-(--gt-ink)">等待玩家</h1>
            <p class="mt-2 mb-0 select-all text-3xl font-bold tabular-nums text-(--gt-accent-ink)" aria-label="房號">{{ roomState.roomId }}</p>
            <button class="gt-btn mt-3 w-full sm:w-auto" @click="emit('invite')">邀請朋友</button>
        </div>

        <ul class="m-0 flex list-none flex-col gap-2 p-0">
            <li v-for="(p, i) in roomState.players" :key="p.id" class="gt-row">
                <span class="size-2.5 shrink-0 rounded-full" :style="{ background: p.is_online ? PLAYER_MARKS[i % PLAYER_MARKS.length] : 'var(--gt-faint)' }" aria-hidden="true" />
                <span class="min-w-0 flex-1 truncate text-(--gt-ink)">{{ p.nickname }}</span>
                <span v-if="p.id === roomState.room?.host_player_id" class="text-(--gt-muted)">房主</span>
                <span v-if="p.id === roomState.myPlayerId" class="text-(--gt-muted)">我</span>
            </li>
        </ul>

        <!-- 房主：先挑一組快速設定，要細調再展開進階；其他人只看目前的設定 -->
        <section v-if="roomState.isHost" class="flex flex-col gap-3" aria-label="房間設定">
            <div>
                <p class="m-0 mb-1.5 text-(--gt-muted)">快速設定</p>
                <div class="grid grid-cols-3 gap-2" role="group" aria-label="快速設定">
                    <button v-for="p in PRESETS" :key="p.id" class="gt-btn flex flex-col items-center justify-center !px-2 !py-2 leading-tight"
                        :class="activePreset === p.id && 'gt-btn--on'" :aria-pressed="activePreset === p.id" @click="emit('set-options', p.options)">
                        <span>{{ p.label }}</span>
                        <span class="text-sm font-normal text-(--gt-muted)">{{ p.hint }}</span>
                    </button>
                </div>
                <p class="mt-2 mb-0 text-(--gt-muted)">{{ activePreset ? '' : '自訂：' }}{{ settingsLine }}</p>
            </div>
            <label class="flex flex-col gap-1 text-(--gt-muted)">
                模式
                <select class="gt-input cursor-pointer" :value="view.options.mode" @change="emit('set-options', { mode: $event.target.value })">
                    <option v-for="c in MODE_CHOICES" :key="c.value" :value="c.value">{{ c.label }}</option>
                </select>
            </label>
            <label v-if="view.options.mode === 'single'" class="flex flex-col gap-1 text-(--gt-muted)">
                地圖
                <select class="gt-input cursor-pointer" :value="view.options.map ?? 0"
                    @change="emit('set-options', { map: $event.target.value === 'random' ? 'random' : Number($event.target.value) })">
                    <option v-for="c in mapChoices" :key="c.value" :value="c.value">{{ c.label }}</option>
                </select>
            </label>
            <label v-if="view.options.mode === 'relay'" class="flex flex-col gap-1 text-(--gt-muted)">
                區域數
                <select class="gt-input cursor-pointer" :value="roomState.players.length > 1 ? roomState.players.length : view.options.zones" :disabled="roomState.players.length > 1"
                    @change="emit('set-options', { zones: Number($event.target.value) })">
                    <option v-for="c in ZONE_CHOICES" :key="c.value" :value="c.value">{{ c.label }}</option>
                </select>
                <span class="text-sm">{{ roomState.players.length > 1 ? `多位真人時，區域數 = 玩家數（${roomState.players.length} 區）。` : '只有一位真人時，其餘區域由電腦控制；單人可切換到任何一區操作。' }}強制共用血量。</span>
            </label>
            <p v-if="coop" class="m-0 text-sm" :class="coopCountOk ? 'text-(--gt-muted)' : 'text-(--gt-accent-ink)'" role="status">
                合作迷宮需要 {{ coopLimits.minPlayers }}～{{ coopLimits.maxPlayers }} 位玩家（目前 {{ roomState.players.length }} 位）；{{ coopLimits.minPlayers }} 人 35×35、{{ coopLimits.maxPlayers }} 人 40×40 的大地圖，全隊共用血量，每人各自的金幣與研究。僅限電腦遊玩。
            </p>
            <details class="gt-fold">
                <summary class="gt-heading !mb-0">進階設定<GemHeaderIcon name="chevron" class="gt-fold-arrow text-(--gt-muted)" /></summary>
                <div class="flex flex-col gap-3 pt-2">
                    <label class="flex flex-col gap-1 text-(--gt-muted)">
                        難度
                        <select class="gt-input cursor-pointer" :value="view.options.difficulty" @change="emit('set-options', { difficulty: $event.target.value })">
                            <option v-for="c in DIFFICULTY_CHOICES" :key="c.value" :value="c.value">{{ c.label }}</option>
                        </select>
                    </label>
                    <label v-if="view.options.mode === 'single'" class="flex flex-col gap-1 text-(--gt-muted)">
                        血量模式
                        <select class="gt-input cursor-pointer" :value="view.options.livesMode" @change="emit('set-options', { livesMode: $event.target.value })">
                            <option v-for="c in LIVES_CHOICES" :key="c.value" :value="c.value">{{ c.label }}</option>
                        </select>
                    </label>
                    <label class="flex flex-col gap-1 text-(--gt-muted)">
                        波數
                        <select class="gt-input cursor-pointer" :value="view.options.waves" @change="emit('set-options', { waves: Number($event.target.value) })">
                            <option v-for="c in WAVE_CHOICES" :key="c.value" :value="c.value">{{ c.label }}</option>
                        </select>
                    </label>
                    <label class="flex flex-col gap-1 text-(--gt-muted)">
                        每回合建造時間
                        <select class="gt-input cursor-pointer" :value="view.options.buildSeconds" @change="emit('set-options', { buildSeconds: Number($event.target.value) })">
                            <option v-for="c in BUILD_CHOICES" :key="c.value" :value="c.value">{{ c.label }}</option>
                        </select>
                    </label>
                </div>
            </details>
        </section>
        <section v-else class="flex flex-col gap-2" aria-label="房間設定">
            <h2 class="gt-heading !mb-0">房間設定<span class="ml-2 font-normal text-(--gt-muted)">房主決定</span></h2>
            <dl class="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <template v-for="r in settingRows" :key="r[0]">
                    <dt class="text-(--gt-muted)">{{ r[0] }}</dt>
                    <dd class="m-0 text-(--gt-ink)">{{ r[1] }}</dd>
                </template>
            </dl>
        </section>

        <p v-if="coop && isPhone" class="m-0 text-(--gt-accent-ink)" role="status">合作迷宮的大地圖請用電腦遊玩。</p>
        <button v-if="roomState.isHost" class="gt-btn gt-btn--lamp" :disabled="coop && !coopCountOk" @click="emit('start')">{{ coop && !coopCountOk ? `合作迷宮需要 ${coopLimits.minPlayers}～${coopLimits.maxPlayers} 位玩家` : '開始遊戲' }}</button>
        <p v-else-if="roomState.isSpectator" class="m-0 text-(--gt-muted)">你正在觀戰。
            <button class="gt-btn gt-btn--small" @click="emit('join')">加入遊戲</button></p>
        <p v-else class="m-0 text-(--gt-muted)">等房主開始遊戲。</p>
        <SwitchGameButton light class="gt-btn" />
    </main>
</template>

<script setup>
// ================================================================
//  甜點守衛戰 — 等待大廳
//  房主：先挑一組快速設定，要細調再展開進階；其他人只看目前的設定。設定變更一律 emit 給房間頁送出。
// ================================================================
import { computed } from 'vue'
import SwitchGameButton from '@/shared/components/room/SwitchGameButton.vue'
import GemHeaderIcon from './GemHeaderIcon.vue'
import { COOP_LIMITS, PRESETS, WAVE_CHOICES, BUILD_CHOICES, LIVES_CHOICES, DIFFICULTY_CHOICES, MODE_CHOICES, ZONE_CHOICES, PLAYER_MARKS } from '../data/gems.js'

const props = defineProps({
    view: { type: Object, required: true },
    roomState: { type: Object, required: true },
    catalog: { type: Object, default: null },
    isPhone: { type: Boolean, default: false },
})
const emit = defineEmits(['invite', 'set-options', 'start', 'join'])

// 合作迷宮：人數限制由伺服器型錄提供
const coop = computed(() => props.view.options?.mode === 'coop')
const coopLimits = computed(() => props.catalog?.coop ?? COOP_LIMITS)
const coopCountOk = computed(() => {
    const n = props.roomState.players.length
    return n >= coopLimits.value.minPlayers && n <= coopLimits.value.maxPlayers
})

// 地圖選項：清單由伺服器型錄提供，最前面是原本的經典圖（0 號），最後加「隨機」
const mapChoices = computed(() => [
    ...(props.catalog?.maps ?? [{ id: 0, name: '經典對角' }]).map(m => ({ value: m.id, label: m.name })),
    { value: 'random', label: '隨機（九宮格，每局不同）' },
])

// 目前設定的摘要（房主看一行，其他人看清單）
const shortLabel = (choices, value) => (choices.find(c => c.value === value)?.label ?? '').replace(/（.*$/, '')
const settingRows = computed(() => {
    const o = props.view.options
    if (!o) return []
    const relay = o.mode === 'relay'
    const zones = props.roomState.players.length > 1 ? props.roomState.players.length : o.zones
    return [
        ['模式', shortLabel(MODE_CHOICES, o.mode)],
        ...(o.mode === 'coop' ? [['人數', `${coopLimits.value.minPlayers}～${coopLimits.value.maxPlayers} 人`]] : relay ? [['區域數', `${zones} 區`]] : [['地圖', shortLabel(mapChoices.value, o.map ?? 0)], ['血量', shortLabel(LIVES_CHOICES, o.livesMode)]]),
        ['難度', shortLabel(DIFFICULTY_CHOICES, o.difficulty)],
        ['波數', shortLabel(WAVE_CHOICES, o.waves)],
        ['建造時間', shortLabel(BUILD_CHOICES, o.buildSeconds)],
    ]
})
const settingsLine = computed(() => settingRows.value.map(r => r[1]).join('・'))
const activePreset = computed(() => {
    const o = props.view.options
    return PRESETS.find(p => Object.entries(p.options).every(([k, v]) => o?.[k] === v))?.id ?? null
})
</script>

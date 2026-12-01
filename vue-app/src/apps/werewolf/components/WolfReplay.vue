<template>
    <!-- 真相回放：結算後全員可見所有隱藏資訊（全螢幕面板，內部捲動） -->
    <Teleport to="body">
        <div v-if="open" class="fixed inset-0 z-[100] flex items-stretch justify-center bg-black/70 p-0 sm:p-6" role="dialog"
            aria-modal="true" aria-label="真相回放" @click.self="emit('close')">
            <div class="flex min-h-0 w-full max-w-3xl flex-col overflow-hidden bg-canvas text-ink sm:rounded-tile">
                <header class="flex shrink-0 items-center justify-between gap-2 border-b border-hairline px-4 py-3">
                    <h2 class="m-0 font-display text-2xl font-normal">真相回放</h2>
                    <button type="button" class="h-11 cursor-pointer rounded-full border-0 bg-fill px-4 text-base text-ink hover:bg-hairline"
                        @click="emit('close')">關閉</button>
                </header>

                <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
                    <section class="mb-5">
                        <h3 class="m-0 mb-2 text-lg font-medium">全員身份</h3>
                        <ul class="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-3">
                            <li v-for="s in seats" :key="s.id" class="flex items-center gap-2 rounded-inset bg-raised px-3 py-2">
                                <WwIcon kind="role" :id="result.roles[s.id]" :size="24" />
                                <span class="min-w-0 truncate text-base">{{ label(s.id) }}</span>
                                <span class="ml-auto shrink-0 text-base" :class="ROLES[result.roles[s.id]].team === 'wolf' ? 'text-ruby' : 'text-ink-muted'">
                                    {{ ROLES[result.roles[s.id]].name }}
                                </span>
                            </li>
                        </ul>
                    </section>

 <section v-if="badges.length" class="mb-5 rounded-tile bg-raised p-4">
                        <h3 class="m-0 mb-2 text-lg font-medium">🏅 本局勳章</h3>
                        <ul class="m-0 flex list-none flex-col gap-1 p-0 text-base">
                            <li v-for="b in badges" :key="b">{{ b }}</li>
                        </ul>
                    </section>

                    <section v-for="(e, i) in result.log" :key="i" class="mb-4 rounded-tile bg-raised p-4">
                        <template v-if="e.t === 'night'">
                            <h3 class="m-0 mb-2 flex items-center gap-2 text-lg font-medium"><WwIcon id="night" :size="22" /> 第 {{ e.round }} 夜</h3>
                            <ul class="m-0 flex list-none flex-col gap-1 p-0 text-base text-ink-muted">
                                <li v-if="e.guard">守衛守護了 <b class="text-ink">{{ label(e.guard) }}</b></li>
                                <li>
                                    狼人{{ marksText(e.wolfMarks) }}，最後刀 <b class="text-ink">{{ e.wolfTarget ? label(e.wolfTarget) : '（空刀）' }}</b>
                                </li>
                                <li v-if="e.witchSave">女巫使用解藥救人</li>
                                <li v-if="e.witchPoison">女巫毒殺了 <b class="text-ink">{{ label(e.witchPoison) }}</b></li>
                                <li v-if="e.seer">預言家查驗 <b class="text-ink">{{ label(e.seer.targetId) }}</b>：{{ e.seer.isWolf ? '狼人' : '好人' }}</li>
                                <li class="text-ink">
                                    {{ e.deaths.length ? `出局：${e.deaths.map(d => `${label(d.id)}（${CAUSE_LABELS[d.cause]}）`).join('、')}` : '平安夜，沒有人出局' }}
                                </li>
                            </ul>
                        </template>
                        <template v-else-if="e.t === 'vote'">
                            <h3 class="m-0 mb-2 flex items-center gap-2 text-lg font-medium">
                                <WwIcon id="vote" :size="22" /> 第 {{ e.day }} 天 {{ e.round === 2 ? 'PK 投票' : '投票' }}
                            </h3>
                            <ul class="m-0 flex list-none flex-col gap-1 p-0 text-base text-ink-muted">
                                <li v-for="(t, voter) in e.votes" :key="voter">
                                    {{ label(voter) }} → <b class="text-ink">{{ t === 'abstain' ? '棄票' : label(t) }}</b>
                                </li>
                                <li class="text-ink">
                                    {{ e.exiledId ? `${label(e.exiledId)} 被放逐` : e.tie && e.round === 1 ? `平票，${e.pkIds.map(label).join('、')} 進入 PK` : '沒有人被放逐' }}
                                </li>
                            </ul>
                        </template>
                        <template v-else-if="e.t === 'prank'">
                            <h3 class="m-0 flex items-center gap-2 text-lg font-medium">
                                <WwIcon kind="role" id="prankster" :size="22" />
                                {{ label(e.prankId) }} 指定 {{ label(e.targetId) }} 發言時要說：<span class="text-brand">「{{ e.text }}」</span>
                            </h3>
                        </template>
                        <template v-else-if="e.t === 'shot'">
                            <h3 class="m-0 flex items-center gap-2 text-lg font-medium">
                                <WwIcon id="hunterShot" :size="22" />
                                {{ label(e.hunterId) }} {{ e.targetId ? `開槍帶走了 ${label(e.targetId)}` : '放棄開槍' }}
                            </h3>
                        </template>
                    </section>

                    <section v-if="result.wolfChat?.length" class="mb-2 rounded-tile bg-raised p-4">
                        <h3 class="m-0 mb-2 text-lg font-medium">狼人夜間頻道</h3>
                        <ul class="m-0 flex list-none flex-col gap-1 p-0 text-base text-ink-muted">
                            <li v-for="m in result.wolfChat" :key="m.id">第 {{ m.round }} 夜・{{ label(m.from) }}：<span class="text-ink">{{ m.text }}</span></li>
                        </ul>
                    </section>
                </div>
            </div>
        </div>
    </Teleport>
</template>

<script setup>
import { computed } from 'vue'
import WwIcon from './WwIcon.vue'
import { ROLES, CAUSE_LABELS } from '../data/constants.js'

const props = defineProps({
    open: { type: Boolean, default: false },
    result: { type: Object, required: true },
    seats: { type: Array, required: true },
})
const emit = defineEmits(['close'])

// 勳章：最神算子（夜間預測猜中最多）、搗亂者成功整蠱
const badges = computed(() => {
    const list = []
    const g = props.result.guess
    if (g?.bestIds?.length) {
        const top = g.stats.find(x => x.id === g.bestIds[0])
        list.push(`🔮 最神算子：${g.bestIds.map(label).join('、')}（猜中 ${top.hits} / ${top.total} 夜）`)
    }
    const pr = props.result.prank
    if (pr) {
        const happy = pr.verdicts.filter(v => v.verdict === 'happy').length
        const unhappy = pr.verdicts.length - happy
        const head = `🎭 搗亂者 ${label(pr.prankId)} 指定 ${label(pr.targetId)} 說：「${pr.text}」`
        list.push(pr.verdicts.length
            ? `${head}。表態：😊 滿意 ${happy} 次、😈 不滿意 ${unhappy} 次${happy > 0 ? `，成功整蠱 ${label(pr.targetId)}` : ''}`
            : `${head}。（這局沒有表態）`)
    }
    return list
})
const label = id => {
    const s = props.seats.find(x => x.id === id)
    return s ? `${s.seatNo} 號 ${s.nickname}` : '?'
}
const marksText = marks => {
    const entries = Object.entries(marks ?? {})
    return entries.length ? `（${entries.map(([w, t]) => `${label(w)}提名${label(t)}`).join('、')}）` : '（沒有提名）'
}
</script>

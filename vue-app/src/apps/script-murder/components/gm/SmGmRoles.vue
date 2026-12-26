<template>
    <!-- 主持人：每個角色的進度，點一個看他的整本手冊（含之後幕次的必說） -->
    <div class="flex flex-col gap-3">
        <section :class="tile" :aria-labelledby="titleId">
            <h3 :id="titleId" :class="sectionTitle">選一個角色看手冊</h3>
            <div class="flex flex-col gap-2" role="radiogroup" :aria-labelledby="titleId">
                <button v-for="r in rows" :key="r.roleId" type="button" role="radio" :aria-checked="r.roleId === roleId"
                    :class="['flex min-h-14 cursor-pointer items-center gap-3 rounded-inset border-0 px-3 py-2 text-left transition-[background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                        r.roleId === roleId ? 'bg-brand-soft shadow-[inset_0_0_0_2px_var(--color-brand)]' : 'bg-fill hover:bg-hairline']"
                    @click="roleId = r.roleId">
                    <SmPortrait :role-id="r.roleId" :size="2.5" />
                    <span class="min-w-0 flex-1">
                        <span class="block text-base text-ink"><SmText :text="roleName(view, r.roleId)" /></span>
                        <span class="block text-sm text-ink-muted">{{ r.status }}</span>
                    </span>
                    <span v-if="truthShown && r.faction === 'killer'" class="shrink-0 rounded-full bg-brand px-2.5 py-0.5 text-sm font-medium text-on-brand">兇手</span>
                </button>
            </div>
            <p v-if="view.gm.hiddenKiller" class="m-0 mt-3 text-sm leading-relaxed text-ink-muted">這本劇本的兇手，一開始不知道自己是兇手，別說溜嘴。</p>
        </section>

        <SmBook :key="roleId" gm :view="bookView" :my-id="current?.playerId ?? ''" />
    </div>
</template>

<script setup>
import { computed, ref, useId } from 'vue'
import SmText from '../common/SmText.vue'
import SmPortrait from '../common/SmPortrait.vue'
import SmBook from '../story/SmBook.vue'
import { tile, sectionTitle } from '../../data/ui.js'
import { roleName } from '../../data/view.js'

const props = defineProps({
    view: { type: Object, required: true },
    truthShown: { type: Boolean, default: false }, // 打開過「真相」才標出兇手，免得旁邊的人瞄到
})
const titleId = useId()

const roleId = ref(props.view.gm.roles[0]?.roleId ?? '')
const current = computed(() => props.view.gm.roles.find(r => r.roleId === roleId.value) ?? null)

// 這個人現在的進度：離線／投票／搜證點／準備
function statusOf(r) {
    const v = props.view
    const seat = v.seats.find(s => s.roleId === r.roleId)
    const parts = [seat?.bot ? '電腦' : seat?.online ? '在線' : '離線']
    if (r.voted !== null) parts.push(r.voted ? '已投票' : '還沒投票')
    else if (v.step === 'search') parts.push(`搜證點剩 ${r.points} / ${r.pointsMax}`)
    if (seat?.ready) parts.push('準備好了')
    return parts.join('・')
}
const rows = computed(() => props.view.gm.roles.map(r => ({ ...r, status: statusOf(r) })))

// 借用玩家的手冊元件。陣營照玩家自己看到的給，「能不能說」的標籤才會和他手上的一致
const bookView = computed(() => {
    const r = current.value
    const faction = r?.faction === 'detective' ? 'detective' : props.view.gm.hiddenKiller ? 'suspect' : r?.faction
    return { ...props.view, me: r && { roleId: r.roleId, faction, book: r.book } }
})
</script>

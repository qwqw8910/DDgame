<template>
    <!-- 輪到我：提詞卡。必說直接放大放在最上面，不用切去手冊找 -->
    <section v-if="myTurn" class="sm-spot rounded-tile p-5" :style="{ '--spot': myColor }" aria-live="assertive" :aria-labelledby="spotId">
        <div class="flex items-center justify-between gap-2">
            <h3 :id="spotId" class="m-0 font-text text-base font-semibold tracking-wider text-brand-ink">輪到你發言</h3>
            <span class="sm-spot-mic" aria-hidden="true"><RoomIcon name="chat" /></span>
        </div>
        <template v-if="v.actIndex === 0 && !myMustSay.length">
            <p class="m-0 mt-2 text-base text-ink-muted">用一句話介紹自己，以及你和死者的關係。當天的經過先不說：</p>
            <p :class="[storyText, 'm-0 mt-3 text-2xl max-sm:text-xl']"><SmText :text="myRole?.name" :nick="false" /><span class="ml-2 text-lg text-ink-muted">{{ myRole?.title }}</span></p>
        </template>
        <template v-else>
            <p class="m-0 mt-2 text-base text-ink-muted">照著說就好，可以用自己的話：</p>
            <ol class="m-0 mt-3 flex list-none flex-col gap-3 p-0">
                <li v-for="(line, i) in myMustSay" :key="i" :class="[storyText, 'flex gap-3 text-xl max-sm:text-lg']">
                    <span class="shrink-0 font-text text-base font-semibold text-brand-ink tabular-nums">{{ i + 1 }}</span>
                    <span><SmText :text="line" /></span>
                </li>
            </ol>
        </template>
        <p class="m-0 mt-4 text-sm text-ink-muted">說完按下方的「我說完了」。</p>
    </section>

    <!-- 輪到別人：聚光燈，大家看同一個人 -->
    <section v-else-if="speaker" class="sm-spot flex items-center gap-4 rounded-tile p-5" :style="{ '--spot': speakerColor }" aria-live="polite" :aria-label="`${speakerRole?.name} 發言中`">
        <SmPortrait class="sm-spot-avatar" :role-id="speaker.roleId" :size="4.5" />
        <div class="min-w-0 flex-1">
            <p class="m-0 font-text text-sm font-semibold tracking-wider text-ink-muted">
                {{ speaker.bot ? '輪到電腦（不會發言）' : '發言中・請大家聽他說' }}
            </p>
            <p :class="[storyText, 'm-0 mt-1 text-2xl max-sm:text-xl']"><SmText :text="speakerRole?.name" :nick="false" /></p>
            <p class="m-0 truncate text-base text-ink-muted">
                {{ speakerRole?.title }}<template v-if="speakerNick">・{{ speakerNick }} 扮演</template>
            </p>
        </div>
        <span v-if="!speaker.bot" class="sm-spot-mic" aria-hidden="true"><RoomIcon name="chat" /></span>
    </section>
</template>

<script setup>
// 發言聚光燈：輪到我 → 必說放大成提詞卡；輪到別人 → 大家看同一個人。沒有人在發言時不顯示
import { computed, useId } from 'vue'
import SmText from '../common/SmText.vue'
import SmPortrait from '../common/SmPortrait.vue'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import { storyText } from '../../data/ui.js'
import { roleColorVar } from '../../data/roleColors.js'
import { findRole, briefItemOf, isMyTurn, mustSayNow } from '../../data/view.js'

const props = defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
})
const spotId = useId()
const v = computed(() => props.view)
const item = computed(() => briefItemOf(v.value))
const myTurn = computed(() => isMyTurn(v.value, props.myId))

// 我
const myRole = computed(() => findRole(v.value, v.value.me?.roleId))
const myColor = computed(() => roleColorVar(v.value.script, v.value.me?.roleId) ?? 'var(--color-brand)')
const myMustSay = computed(() => mustSayNow(v.value))

// 正在發言的別人：角色顏色、扮演者
const speaker = computed(() => (item.value?.kind === 'speak' && !myTurn.value ? item.value : null))
const speakerRole = computed(() => findRole(v.value, speaker.value?.roleId))
const speakerColor = computed(() => (speaker.value ? roleColorVar(v.value.script, speaker.value.roleId) : null))
const speakerNick = computed(() => (speaker.value && !speaker.value.bot ? v.value.names?.[speaker.value.playerId] ?? '' : ''))
</script>

<style scoped>
/* 聚光燈卡：角色色的光暈從左上打下來，外框用角色色 */
.sm-spot {
    --spot: var(--color-brand);
    background:
        radial-gradient(ellipse at 15% 0%, color-mix(in srgb, var(--spot) 22%, transparent), transparent 65%),
        var(--color-raised);
    box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--spot) 70%, transparent), 0 10px 30px rgb(0 0 0 / 0.35);
    animation: sm-spot-in 500ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
/* 頭像本體是 SmPortrait；這裡只加說話中的波紋 */
.sm-spot-avatar { animation: sm-spot-ring 1.8s ease-out infinite; }
.sm-spot-mic {
    display: grid;
    flex-shrink: 0;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 999px;
    color: var(--spot);
    background: color-mix(in srgb, var(--spot) 14%, transparent);
}
@keyframes sm-spot-in {
    from { opacity: 0; transform: translateY(-6px) scale(0.98); }
    to { opacity: 1; transform: none; }
}
/* 說話中：頭像外圈一圈一圈往外擴 */
@keyframes sm-spot-ring {
    0% { box-shadow: 0 0 0 2px var(--spot), 0 0 0 0 color-mix(in srgb, var(--spot) 45%, transparent); }
    100% { box-shadow: 0 0 0 2px var(--spot), 0 0 0 14px transparent; }
}
@media (prefers-reduced-motion: reduce) {
    .sm-spot, .sm-spot-avatar { animation: none; }
}
</style>

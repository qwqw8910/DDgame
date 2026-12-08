<template>
    <section class="game-card flex shrink-0 flex-col gap-4" aria-label="我的區域">
        <div v-if="view.me.card" class="flex flex-col items-center gap-1.5">
            <LodgeCard :card="view.me.card" peekable toggle />
            <span class="text-xs text-body">我的角色牌</span>
        </div>

        <!-- 傳牌：輪到我 -->
        <div v-if="phase === 'passing' && isMyTurn" class="animate-slide-up flex flex-col gap-3 border-t border-divider pt-4">
            <p class="m-0 font-semibold text-heading">
                {{ myHand.length ? `輪到你了！先看清這兩張牌（${PASS_LOCK_SECONDS} 秒閱牌後才能傳牌），選一張留下` : '' }}
            </p>
            <div class="flex flex-wrap justify-center gap-4">
                <div v-for="h in myHand" :key="h.id" class="flex flex-col items-center gap-2">
                    <!-- 別人傳來的牌直接開著（他傳牌時會口頭講傳了什麼，開牌才能比對有沒有說謊）；自己剛抽到的牌蓋著，點一下翻面 -->
                    <LodgeCard :card="h" :revealed="h.from === 'passed'" :peekable="h.from !== 'passed'" :toggle="h.from !== 'passed'" />
                    <span class="text-xs text-body">{{ h.from === 'passed' ? `來自 ${nameOf(h.fromPlayerId)}` : '剛抽到' }}</span>
                    <button type="button" :class="keepChoice === h.id ? 'btn-primary' : 'btn-secondary'"
                        :aria-pressed="keepChoice === h.id" @click="keepChoice = h.id">
                        {{ keepChoice === h.id ? '✓ 留下這張' : '留下這張' }}
                    </button>
                </div>
            </div>
            <p v-if="isLastPlayer" class="m-0 text-sm text-body text-center">
                你是最後一位：另一張牌會被放進客房。
            </p>
            <p v-else class="m-0 text-sm text-body text-center">
                {{ keepChoice ? '接著點盤面上「還沒有角色」的地點，把另一張牌傳過去（可以口頭說謊 😈）' : '先選要留下的牌' }}
            </p>
            <button class="btn-primary btn-full" :disabled="!canConfirmPass || passLocked" @click="$emit('confirm-pass')">
                {{ passLocked ? `🔒 閱牌中… ${Math.ceil(remaining)} 秒後才能傳牌` : isLastPlayer ? '留下這張，另一張放進客房' : '確認傳牌' }}
            </button>
        </div>
        <p v-else-if="phase === 'passing'" class="m-0 text-center text-body border-t border-divider pt-4">
            {{ view.me.card ? '你已經留下一張牌，等待其他人傳牌…' : `等待 ${nameOf(view.actorId)} 傳牌…` }}
        </p>

        <!-- 討論階段的能力入口：每位玩家看到的按鈕都一樣、預設收合，旁人看畫面分不出誰有能力 -->
        <button v-if="phase === 'discussion'" type="button" class="btn-secondary btn-full"
            :aria-expanded="abilityOpen" @click="abilityOpen = !abilityOpen">
            {{ abilityOpen ? '🔒 收起角色能力' : '🔒 角色能力（點開前先確認沒人在看）' }}
        </button>
        <p v-if="phase === 'discussion' && abilityOpen && !showAbilityPanel" class="m-0 text-center text-sm text-body">
            你的角色在討論階段沒有可發動的能力。
        </p>

        <!-- 角色能力（自願公開，沒有操作就沒有能力）：討論階段偵探 / 管家，開票階段律師 / 富商 -->
        <div v-if="showAbilityPanel"
            :class="['animate-slide-up flex flex-col gap-2 pt-4', view.me.canReveal ? 'rounded-xl border border-amber-300/70 bg-amber-400/10 p-3' : 'border-t border-divider',
                view.me.canReveal && phase === 'reveal' ? 'animate-ability-glow' : '']">
            <p class="m-0 font-semibold text-heading">{{ ROLES[abilityRole].emoji }} 你是{{ ROLES[abilityRole].name }}{{ view.me.canReveal ? '：⚡ 你可以發動能力！' : '' }}</p>
            <p v-if="!view.me.canReveal" class="m-0 text-success-text text-sm">已公開身份。</p>
            <template v-else-if="abilityRole === 'lawyer'">
                <p class="m-0 text-sm text-label">
                    {{ lawyerTarget ? `公開身份後，${nameOf(lawyerTarget)}（你投的地點主人）的 1 票作廢。` : '你投的是客房、沒投票，或對方沒投票：公開也沒有票可以作廢。' }}
                </p>
                <button class="btn-primary btn-full" @click="$emit('reveal-ability')">公開身份</button>
            </template>
            <template v-else-if="abilityRole === 'merchant'">
                <p class="m-0 text-sm text-label">公開身份後，你的票算 2 票；不公開則算 1 票。</p>
                <button class="btn-primary btn-full" @click="$emit('reveal-ability')">公開身份，票算 2 票</button>
            </template>
            <template v-else-if="abilityRole === 'detective'">
                <p class="m-0 text-sm text-label">指定一處直接送進鍋爐室並結算本局。不指定就照常投票。</p>
                <div class="flex flex-wrap gap-2">
                    <button v-for="id in detectiveTargets" :key="id" type="button"
                        :class="accuseChoice === id ? 'btn-primary' : 'btn-secondary'"
                        :aria-pressed="accuseChoice === id" @click="accuseChoice = id">
                        {{ targetName(id) }}
                    </button>
                </div>
                <button class="btn-primary btn-full" :disabled="!accuseChoice" @click="$emit('confirm-accuse')">
                    {{ accuseChoice ? `公開身份，指定「${targetName(accuseChoice)}」` : '請先選擇對象' }}
                </button>
            </template>
            <template v-else>
                <p class="m-0 text-sm text-label">公開身份可查看鍋爐室旁的 2 張角色牌，但本局失去投票權。</p>
                <button class="btn-primary btn-full" @click="$emit('confirm-butler')">公開身份，查看角色</button>
            </template>
        </div>

        <!-- 管家：看到的離場角色，可選擇給大家看 -->
        <div v-if="view.me.asideCards" class="flex flex-col items-center gap-2 border-t border-divider pt-4">
            <p class="m-0 text-sm text-label">事前離開的角色{{ view.asideCards ? '（已公開給大家）' : '（目前只有你看得到）' }}</p>
            <div class="flex gap-3">
                <LodgeCard v-for="c in view.me.asideCards" :key="c.id" :card="c" revealed compact />
            </div>
            <button v-if="!view.asideCards" class="btn-secondary btn-full" @click="$emit('show-aside')">給所有人看</button>
        </div>

        <!-- 投票 -->
        <div v-if="phase === 'voting'" class="animate-slide-up flex flex-col gap-2 border-t border-divider pt-4">
            <p v-if="view.lostVoteIds.includes(myId)" class="m-0 text-center text-body">你已公開管家身份，本局不能投票。</p>
            <template v-else-if="view.me.myVote">
                <p class="m-0 text-center text-success-text font-semibold">
                    已投給「{{ locationOf(view.me.myVote).name }}」，等待其他人…
                </p>
            </template>
            <template v-else>
                <p class="m-0 text-center text-label">點選盤面上的地點（也可以投自己的，或投客房），確認後無法更改。</p>
                <button class="btn-primary btn-full" :disabled="!voteChoice" @click="$emit('confirm-vote')">
                    {{ voteChoice ? `投給「${locationOf(voteChoice).name}」` : '請先選擇地點' }}
                </button>
            </template>
        </div>
    </section>
</template>

<script setup>
import LodgeCard from './LodgeCard.vue'
import { ROLES, PASS_LOCK_SECONDS } from '../data/constants.js'

defineProps({
    view: Object, phase: String, myId: String, remaining: Number,
    isMyTurn: Boolean, myHand: Array, isLastPlayer: Boolean,
    canConfirmPass: Boolean, passLocked: Boolean, voteChoice: String,
    abilityRole: String, showAbilityPanel: Boolean, lawyerTarget: String, detectiveTargets: Array,
    nameOf: Function, locationOf: Function, targetName: Function,
})
defineEmits(['confirm-pass', 'confirm-vote', 'confirm-accuse', 'confirm-butler', 'reveal-ability', 'show-aside'])

const keepChoice = defineModel('keepChoice')
const abilityOpen = defineModel('abilityOpen', { type: Boolean })
const accuseChoice = defineModel('accuseChoice')
</script>

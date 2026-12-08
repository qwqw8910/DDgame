<template>
    <!-- 討論階段的能力入口：每位玩家看到的按鈕都一樣、預設收合，旁人看畫面分不出誰有能力 -->
    <template v-if="phase === 'discussion'">
        <button type="button" class="btn-secondary btn-full" :aria-expanded="abilityOpen" @click="abilityOpen = !abilityOpen">
            {{ abilityOpen ? '🔒 收起角色能力' : '🔒 角色能力（點開前先確認沒人在看）' }}
        </button>
        <p v-if="abilityOpen && !showAbilityPanel" class="m-0 text-center text-sm text-body">
            你的角色在討論階段沒有可發動的能力。
        </p>
    </template>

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
            <button class="btn-primary btn-full" :disabled="pending" @click="confirmReveal">{{ pending ? '送出中…' : '公開身份' }}</button>
        </template>
        <template v-else-if="abilityRole === 'merchant'">
            <p class="m-0 text-sm text-label">公開身份後，你的票算 2 票；不公開則算 1 票。</p>
            <button class="btn-primary btn-full" :disabled="pending" @click="confirmReveal">{{ pending ? '送出中…' : '公開身份，票算 2 票' }}</button>
        </template>
        <template v-else-if="abilityRole === 'detective'">
            <p class="m-0 text-sm text-label">直接點盤面上的地點（或客房），指定一處送進鍋爐室並結算本局。不指定就照常投票。</p>
            <!-- 備援：小螢幕不好點盤面時，也可以從這排按鈕選 -->
            <div class="flex flex-wrap gap-2">
                <button v-for="id in detectiveTargets" :key="id" type="button"
                    :class="accuseChoice === id ? 'btn-primary' : 'btn-secondary'"
                    :aria-pressed="accuseChoice === id" @click="accuseChoice = id">
                    {{ targetName(id) }}
                </button>
            </div>
            <button class="btn-primary btn-full" :disabled="!accuseChoice || pending" @click="confirmAccuse">
                {{ pending ? '送出中…' : accuseChoice ? `公開身份，指定「${targetName(accuseChoice)}」` : '請先選擇對象' }}
            </button>
        </template>
        <template v-else>
            <p class="m-0 text-sm text-label">公開身份可查看鍋爐室旁的 2 張角色牌，但本局失去投票權。</p>
            <button class="btn-primary btn-full" :disabled="pending" @click="confirmButler">{{ pending ? '送出中…' : '公開身份，查看角色' }}</button>
        </template>
    </div>

    <!-- 管家：看到的離場角色，可選擇給大家看 -->
    <div v-if="view.me.asideCards" class="flex flex-col items-center gap-2 border-t border-divider pt-4">
        <p class="m-0 text-sm text-label">事前離開的角色{{ view.asideCards ? '（已公開給大家）' : '（目前只有你看得到）' }}</p>
        <div class="flex gap-3">
            <LodgeCard v-for="c in view.me.asideCards" :key="c.id" :card="c" revealed compact />
        </div>
        <button v-if="!view.asideCards" class="btn-secondary btn-full" :disabled="pending" @click="showAside">給所有人看</button>
    </div>
</template>

<script setup>
import LodgeCard from './LodgeCard.vue'
import { ROLES } from '../data/constants.js'
import { useLodgeContext } from '../composables/useLodgeRoom.js'

const {
    view, phase, abilityRole, showAbilityPanel, abilityOpen, accuseChoice, lawyerTarget, detectiveTargets,
    nameOf, targetName, pending, confirmReveal, confirmAccuse, confirmButler, showAside,
} = useLodgeContext()
</script>

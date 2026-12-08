<template>
    <!-- 我的身份與預言家紀錄（多個根節點，直接排進操作區） -->
    <div v-if="me" class="flex shrink-0 items-center gap-3 rounded-tile bg-raised p-3 shadow-(--shadow-tile)">
        <div class="w-24 shrink-0"><RoleCard :role="me.role" peekable /></div>
        <div class="min-w-0 text-base">
            <p class="m-0 font-semibold">{{ me.seatNo }} 號・{{ me.alive ? '存活' : '已出局' }}</p>
            <p class="m-0 text-ink-muted">按住左邊的牌翻開身份，放開就蓋回去。</p>
            <button type="button" :class="[ghostBtnClass, 'mt-2']" @click="emit('mission')">我要怎麼玩？</button>
            <p v-if="me.wolfMates.length" class="m-0 mt-1 text-ink-muted">
                同伴：<span class="text-ink">{{ me.wolfMates.map(seatLabel).join('、') }}</span>
            </p>
        </div>
    </div>
    <div v-else class="shrink-0 rounded-tile bg-raised p-3 text-base text-ink-muted shadow-(--shadow-tile)">
        你正在觀戰，看不到任何人的身份。
    </div>

    <!-- 預言家紀錄 -->
    <div v-if="me?.seerLog?.length" class="shrink-0 rounded-tile bg-raised p-3 shadow-(--shadow-tile)">
        <p class="m-0 mb-1 text-base font-semibold">查驗紀錄</p>
        <ul class="m-0 flex list-none flex-col gap-0.5 p-0 text-base">
            <li v-for="r in me.seerLog" :key="r.round">
                第 {{ r.round }} 夜：{{ seatLabel(r.targetId) }}
                <b :class="r.isWolf ? 'text-ruby' : 'text-success-text'">{{ r.isWolf ? '是狼人' : '是好人' }}</b>
            </li>
        </ul>
    </div>
</template>

<script setup>
import RoleCard from './RoleCard.vue'
import { ghostBtnClass } from '../data/ui.js'

defineProps({
    me: { type: Object, default: null },
    seatLabel: { type: Function, required: true },
})
const emit = defineEmits(['mission'])
</script>

<template>
    <!-- 發牌階段的操作區內容（多個根節點，直接排進房間頁的操作卡片） -->
    <p class="m-0 text-lg font-semibold">{{ me ? '看一下你的身份' : '發牌中' }}</p>
    <template v-if="me">
        <p class="m-0 text-base text-ink-muted">第一次玩？打開任務卡，看你是誰、要做什麼。不要讓別人看到。</p>
        <button type="button" :class="primaryBtnClass" @click="emit('mission')">打開我的任務卡</button>
    </template>
    <p v-else class="m-0 text-base text-ink-muted">玩家正在看自己的身份，請稍等。</p>
    <!-- 搗亂者：指定對象 + 台詞（整局有效） -->
    <template v-if="me?.role === 'prankster' && !me.confirmed">
        <p class="m-0 text-base font-semibold"><WwIcon kind="role" id="prankster" :size="22" /> 指定一個人，他發言時必須說這句話</p>
        <p class="m-0 text-base text-ink-muted">先在左邊點一個座位，再寫下台詞。整局有效，你死了才會消失。對方不會知道是誰指定的。</p>
        <input v-model="prankText" type="text" :maxlength="PRANK_TEXT_MAX" placeholder="例如：我昨晚睡得很好" aria-label="要對方說的話"
            :class="inputClass" />
        <button type="button" :class="primaryBtnClass" :disabled="!picked || !prankText.trim()"
            @click="emit('set-prank', picked, prankText.trim())">
            {{ picked ? `指定 ${seatLabel(picked)}，我知道了` : '先選一個座位' }}
        </button>
        <p class="m-0 text-base text-ink-faint">時間到沒寫的話，系統會隨機幫你選人和台詞。</p>
    </template>
    <button v-else-if="me" type="button" :class="[ghostBtnClass, 'w-full']" :disabled="me.confirmed" @click="emit('confirm-role')">
        {{ me.confirmed ? '已確認，等其他人…' : '我知道了' }}
    </button>
    <p v-if="me?.prank" class="m-0 text-base text-success-text">已指定 {{ seatLabel(me.prank.targetId) }}：「{{ me.prank.text }}」</p>
</template>

<script setup>
import WwIcon from './WwIcon.vue'
import { PRANK_TEXT_MAX } from '../data/constants.js'
import { inputClass, ghostBtnClass, primaryBtnClass } from '../data/ui.js'

defineProps({
    me: { type: Object, default: null },
    picked: { type: String, default: null },
    seatLabel: { type: Function, required: true },
})
// 台詞留在房間頁，元件卸載後內容不會消失
const prankText = defineModel('prankText', { type: String, required: true })
const emit = defineEmits(['mission', 'set-prank', 'confirm-role'])
</script>

<template>
    <RoomEntry title="同詞相遇" :eyebrow="`${MIN_PLAYERS} ～ ${MAX_PLAYERS} 人`"
        tagline="每題同時寫下第一個想到的詞，看誰跟誰最有默契。"
        create-note="模式、計時與題目數量進房間後再調整。"
        :capacity-options="capacityOptions" :default-capacity="8"
        :rules="RULES" :create="createRoom" :join="joinRoom" />
</template>

<script setup>
import { useRouter } from 'vue-router'
import RoomEntry from '@/shared/components/room/RoomEntry.vue'
import { getOrCreatePlayerId, generateRoomId } from '@/shared/data/identity.js'
import { MIN_PLAYERS, MAX_PLAYERS } from '../data/constants.js'

const router = useRouter()

const capacityOptions = Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => ({
    value: MIN_PLAYERS + i, label: `最多 ${MIN_PLAYERS + i} 人`,
}))

const RULES = [
    '題目模式：每題大家同時寫一個詞，同詞 k 人各得 k−1 分，全員同詞再加分。',
    '最後有終局挑戰：全員合作，往中間靠攏，一起寫出同一個詞。',
    '接龍模式：只有第 1 輪有題目，之後看上一輪大家的詞接下去，用過的詞不能再寫。',
    '接句模式：輪流接三個字，只看得到上一段，最後揭曉整段話並投票。',
]

// 依房間系統統一規範：入口只做輸入驗證 + 路由跳轉，不碰 DB / Socket
function createRoom(nickname, max) {
    getOrCreatePlayerId()
    router.push({ name: 'same-word-room', query: { id: generateRoomId(), nickname, create: '1', max } })
}

function joinRoom(code, nickname) {
    router.push({ name: 'same-word-room', query: { id: code, nickname } })
}
</script>

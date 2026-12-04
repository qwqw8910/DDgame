<template>
    <RoomEntry title="懂我再說" eyebrow="2 ～ 12 人" tagline="輪流當被猜的人，看看朋友有多了解你。"
        create-note="誰才是最懂你的人？建好房間後把連結傳給朋友。"
        :capacity-options="capacityOptions" :default-capacity="8"
        :rules="RULES" :create="createRoom" :join="joinRoom" />
</template>

<script setup>
import { useRouter } from 'vue-router'
import RoomEntry from '@/shared/components/room/RoomEntry.vue'
import { generateRoomId } from '@/shared/data/identity.js'

const router = useRouter()

const capacityOptions = Array.from({ length: 11 }, (_, i) => ({ value: i + 2, label: `最多 ${i + 2} 人` }))

const RULES = [
    '每回合抽一位被猜的人，他先選一個主題，再悄悄選下自己的答案。',
    '其他人猜他會選哪一個，猜中就得分。',
    '全部揭曉後換下一位，看誰最懂誰。',
]

// 建房與加入都在房間頁透過 socket（room:create / room:join）完成，前端不直接寫資料庫
function createRoom(nickname, maxPlayers) {
    router.push({ name: 'room', query: { id: generateRoomId(), nickname, create: '1', max: String(maxPlayers) } })
}
function joinRoom(code, nickname) {
    router.push({ name: 'room', query: { id: code, nickname } })
}
</script>

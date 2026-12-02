<template>
    <RoomEntry title="步步為營" eyebrow="2～4 人對戰"
        tagline="搶先走到對面；也可以放擋板，把對手的路拉長。"
        create-note="進房間後可選 2 人或 4 人，等人到齊就能開始。"
        :rules="RULES" :create="createRoom" :join="joinRoom" />
</template>

<script setup>
import { useRouter } from 'vue-router'
import RoomEntry from '@/shared/components/room/RoomEntry.vue'
import { getOrCreatePlayerId, generateRoomId } from '@/shared/data/identity.js'

const router = useRouter()

const RULES = [
    '9×9 棋盤，每人從自己那邊的正中央出發，先走到正對面那一邊的人獲勝。',
    '每回合二選一：走一格（上下左右），或放一片 2 格長的擋板。2 人每人 10 片，4 人每人 5 片。',
    '擋板不能重疊或交叉，也不能把任何一個人的路完全堵死。',
    '和對手面對面時可以直接跳過去；後方被擋住就改跳到對手的左右側。',
    '4 人局順時針輪流；中途投降或離開的人棋子退場、擋板留在盤上，剩最後一人時由他獲勝。',
]

// 依房間系統統一規範：入口只做輸入驗證 + 路由跳轉，不碰 DB / Socket
function createRoom(nickname) {
    getOrCreatePlayerId()
    router.push({ name: 'quoridor-room', query: { id: generateRoomId(), nickname, create: '1' } })
}

function joinRoom(code, nickname) {
    router.push({ name: 'quoridor-room', query: { id: code, nickname } })
}
</script>

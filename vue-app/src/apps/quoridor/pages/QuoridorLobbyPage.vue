<template>
    <RoomEntry title="步步為營" eyebrow="2 人對戰"
        tagline="搶先走到對面底線；也可以放擋板，把對手的路拉長。"
        create-note="進房間後等對手加入就能開始。"
        :rules="RULES" :create="createRoom" :join="joinRoom" />
</template>

<script setup>
import { useRouter } from 'vue-router'
import RoomEntry from '@/shared/components/room/RoomEntry.vue'
import { getOrCreatePlayerId, generateRoomId } from '@/shared/data/identity.js'

const router = useRouter()

const RULES = [
    '9×9 棋盤，雙方從各自底線中央出發，先走到對面底線的人獲勝。',
    '每回合二選一：走一格（上下左右），或放一片 2 格長的擋板。每人 10 片。',
    '擋板不能重疊或交叉，也不能把任何一方的路完全堵死。',
    '和對手面對面時可以直接跳過去；後方被擋住就改跳到對手的左右側。',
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

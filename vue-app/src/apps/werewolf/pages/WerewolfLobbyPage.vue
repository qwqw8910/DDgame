<template>
    <RoomEntry title="月夜村莊" eyebrow="6～12 人・系統當法官"
        tagline="天黑請閉眼——狼人藏在村民之中。白天找出他們，夜晚活下去。"
        create-note="建立的人是房主，可以調整計時設定。人數 6～12 人都能開始，角色依人數自動配置；不需要另外找人主持，伺服器會擔任法官。"
        nickname-placeholder="和 Discord 相同的暱稱"
        rules-title="開始前請注意" :rules="RULES" :create="createRoom" :join="joinRoom" />
</template>

<script setup>
import { useRouter } from 'vue-router'
import RoomEntry from '@/shared/components/room/RoomEntry.vue'
import { getOrCreatePlayerId, generateRoomId } from '@/shared/data/identity.js'
import { MAX_SIZE } from '../data/constants.js'

const router = useRouter()

const RULES = [
    '公開討論在 Discord 語音，夜晚行動、投票都在這個網頁上。',
    '天黑後請關閉麥克風；出局的人請保持安靜，不要透露任何資訊。',
    '不可出示身份牌或截圖給別人。',
    '人數 6～12 人才能開始，角色依人數自動配置。',
]

// 依房間系統統一規範：入口只做輸入驗證 + 路由跳轉，不碰 DB / Socket
function createRoom(nickname) {
    getOrCreatePlayerId()
    router.push({ name: 'werewolf-room', query: { id: generateRoomId(), nickname, create: '1', max: MAX_SIZE } })
}

function joinRoom(code, nickname) {
    router.push({ name: 'werewolf-room', query: { id: code, nickname } })
}
</script>

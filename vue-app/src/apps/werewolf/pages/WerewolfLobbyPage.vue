<template>
    <RoomEntry title="月夜村莊" eyebrow="6 / 9 / 12 人・系統當法官"
        tagline="天黑請閉眼——狼人藏在村民之中。白天找出他們，夜晚活下去。"
        create-note="建立的人是房主，可以選板子人數與計時設定。不需要另外找人主持，伺服器會擔任法官。"
        nickname-placeholder="和 Discord 相同的暱稱"
        capacity-label="板子（人數）" :capacity-options="capacityOptions" :default-capacity="9"
        rules-title="開始前請注意" :rules="RULES" :create="createRoom" :join="joinRoom" />
</template>

<script setup>
import { useRouter } from 'vue-router'
import RoomEntry from '@/shared/components/room/RoomEntry.vue'
import { getOrCreatePlayerId, generateRoomId } from '@/shared/data/identity.js'
import { BOARDS, BOARD_SIZES } from '../data/constants.js'

const router = useRouter()

const capacityOptions = BOARD_SIZES.map(n => ({ value: n, label: `${n} 人（${BOARDS[n].name}）` }))

const RULES = [
    '公開討論在 Discord 語音，夜晚行動、投票都在這個網頁上。',
    '天黑後請關閉麥克風；出局的人請保持安靜，不要透露任何資訊。',
    '不可出示身份牌或截圖給別人。',
    '人數必須剛好是 6、9 或 12 人才能開始。',
]

// 依房間系統統一規範：入口只做輸入驗證 + 路由跳轉，不碰 DB / Socket
function createRoom(nickname, size) {
    getOrCreatePlayerId()
    router.push({ name: 'werewolf-room', query: { id: generateRoomId(), nickname, create: '1', max: size } })
}

function joinRoom(code, nickname) {
    router.push({ name: 'werewolf-room', query: { id: code, nickname } })
}
</script>

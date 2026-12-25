<template>
    <RoomEntry title="劇本殺" eyebrow="多人推理"
        tagline="每個人拿到一本角色手冊，劇情分幕推進、一邊搜證一邊推理，最後指認兇手。流程由系統自動主持。"
        create-note="劇本在房間裡選，人數依劇本而定。"
        :rules="RULES" :create="createRoom" :join="joinRoom" :show-theme="false" />
</template>

<script setup>
import { useRouter } from 'vue-router'
import RoomEntry from '@/shared/components/room/RoomEntry.vue'
import { getOrCreatePlayerId, generateRoomId } from '@/shared/data/identity.js'
import { useSmTheme } from '../composables/useSmTheme.js'

const router = useRouter()
useSmTheme()

const RULES = [
    '每人隨機拿到一個角色，手冊是你的記憶，記憶可能有誤差。',
    '劇情分成好幾幕，每幕解鎖新的必說內容、開放新的搜證地點。',
    '說不說謊依劇本規則而定，但「本幕必說」一定要照實說。',
    '物證不會說謊。最後大家投票指認兇手，投中了，兇手以外的人都贏。',
]

// 依房間系統統一規範：入口只做輸入驗證 + 路由跳轉，不碰 DB / Socket
function createRoom(nickname) {
    getOrCreatePlayerId()
    router.push({ name: 'script-murder-room', query: { id: generateRoomId(), nickname, create: '1' } })
}

function joinRoom(code, nickname) {
    router.push({ name: 'script-murder-room', query: { id: code, nickname } })
}
</script>

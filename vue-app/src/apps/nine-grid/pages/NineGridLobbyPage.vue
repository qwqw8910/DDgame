<template>
    <div class="ng-yellow [--color-brand-ink:var(--color-ink)]">
        <RoomEntry :title="TITLE" :eyebrow="`${MIN_PLAYERS} ～ ${MAX_PLAYERS} 人`"
            tagline="一人畫中間，其他人只看得到一小塊，一起把整張圖接完。"
            create-note="圖片和題目進房間後再選。"
            :rules="RULES" :create="createRoom" :join="joinRoom" :show-theme="false" />
    </div>
</template>

<script setup>
import { useRouter } from 'vue-router'
import RoomEntry from '@/shared/components/room/RoomEntry.vue'
import { getOrCreatePlayerId, generateRoomId } from '@/shared/data/identity.js'
import { TITLE, MIN_PLAYERS, MAX_PLAYERS, RULES } from '../data/constants.js'
import { useNineGridTheme } from '../composables/useNineGridTheme.js'
import '../styles/nine-grid.css'

useNineGridTheme()
const router = useRouter()

// 依房間系統統一規範：入口只做輸入驗證 + 路由跳轉，不碰 DB / Socket
function createRoom(nickname) {
    getOrCreatePlayerId()
    router.push({ name: 'nine-grid-room', query: { id: generateRoomId(), nickname, create: '1' } })
}
function joinRoom(code, nickname) {
    router.push({ name: 'nine-grid-room', query: { id: code, nickname } })
}
</script>

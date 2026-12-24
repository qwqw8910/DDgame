<template>
    <header class="sticky-header app-header--room">
        <div class="header-inner header-inner--room">
            <div class="flex items-center gap-1 min-w-0 flex-1 sm:flex-none">
                <button class="header-back-btn" @click="emit('home')" title="返回首頁" aria-label="返回首頁">
                    ←<span class="hidden sm:inline"> 返回</span>
                </button>
                <span class="logo-sm cs-logo">默契字囊團</span>
            </div>
            <div class="header-info order-last w-full justify-center sm:order-none sm:w-auto">
                <span class="header-room-id cs-room-id">{{ roomState.roomId }}</span>
                <span class="cs-room-count">{{ roomState.players.length }}/{{ maxPlayers || '?' }} 人</span>
            </div>
            <div class="flex gap-1 sm:gap-1.5 items-center shrink-0">
                <RoomPlayerPanel :players="roomState.players" :my-id="roomState.myPlayerId"
                    :host-id="roomState.room?.host_player_id" :is-host="roomState.isHost"
                    @kick="(id, name) => emit('kick', id, name)"
                    @transfer-host="(id, name) => emit('transfer-host', id, name)" />
                <button class="header-icon-btn" title="玩法說明" aria-label="玩法說明" @click="emit('guide')">
                    <CsIcon name="help" />
                </button>
                <button class="header-icon-btn" :title="isDark ? '切換為淺色' : '切換為深色'" aria-label="切換主題"
                    @click="toggleTheme"><CsIcon :name="isDark ? 'moon' : 'sun'" /></button>
                <CsVolumePanel />
                <CsRoomMenu :is-host="roomState.isHost" :in-game="inGame" @copy-link="emit('copy-link')"
                    @restart="emit('restart')" @exit="emit('exit')" />
            </div>
        </div>
    </header>
</template>

<script setup>
// 默契字囊團 — 房間頁頂列：返回、房號、玩家名單、說明、主題、音量、選單
import RoomPlayerPanel from '@/shared/components/RoomPlayerPanel.vue'
import { useTheme } from '@/shared/composables/useTheme.js'
import CsIcon from './CsIcon.vue'
import CsRoomMenu from './CsRoomMenu.vue'
import CsVolumePanel from './CsVolumePanel.vue'

defineProps({
    roomState: { type: Object, required: true },
    maxPlayers: { type: Number, default: 0 },
    inGame: { type: Boolean, default: false },
})
const emit = defineEmits(['home', 'kick', 'transfer-host', 'guide', 'copy-link', 'restart', 'exit'])

const { isDark, toggleTheme } = useTheme()
</script>

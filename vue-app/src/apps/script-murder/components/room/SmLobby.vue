<template>
    <RoomLobby :room-id="room.roomId" :players="seated"
        :my-id="myId" :host-id="view.hostId" :is-host="room.isHost"
        :min-players="minHumans" :max-players="Math.max(1, seatsNeeded - botTotal)" :start-blocker="startBlocker"
        :players-count="playersCount"
        :can-join="room.isSpectator && room.spectatorCanJoin"
        settings-title="選擇劇本" :settings-note="room.isHost ? '點選卡片換劇本' : '由房主選擇'"
        @invite="emit('invite')" @start="game.start" @join="game.upgradeFromSpectator">
        <template #after-players>
            <SmGmSetting :is-host="room.isHost" :gm-id="view.gmId" :gm-name="gmName" @change="game.setHostGm" />
            <div v-if="view.lobbyBots?.length || (view.devBots && room.isHost)"
                class="rounded-tile border border-dashed border-hairline p-4">
                <div v-if="view.lobbyBots?.length" class="mb-3 flex flex-wrap gap-2">
                    <span v-for="b in view.lobbyBots" :key="b.id"
                        class="inline-flex items-center gap-1.5 rounded-inset bg-fill px-3 py-2 text-base text-ink">
                        <span class="rounded-full bg-raised px-1.5 text-xs text-ink-muted">電腦</span>{{ b.name }}
                    </span>
                </div>
                <template v-if="view.devBots && room.isHost">
                    <button type="button" :class="primaryBtn + ' w-full'" @click="soloStart">
                        單人試玩（電腦補滿，立刻開始）
                    </button>
                    <div class="mt-2 flex flex-wrap items-center gap-2">
                        <span class="text-base text-ink-muted">測試用電腦：</span>
                        <button type="button" :class="ghostBtn" :disabled="openSeats <= 0" @click="game.setBots(botTotal + 1)">+1 位</button>
                        <button type="button" :class="ghostBtn" :disabled="openSeats <= 0" @click="game.setBots('fill')">補滿</button>
                        <button type="button" :class="ghostBtn" :disabled="!botTotal" @click="game.setBots(0)">移除</button>
                    </div>
                    <p class="m-0 mt-2 text-sm leading-relaxed text-ink-faint">
                        電腦會自動搜證、自動投票，但不會說出必說。僅限測試環境，正式環境不會出現。
                    </p>
                </template>
            </div>
        </template>
        <template #settings>
            <SmScriptPicker :catalog="view.catalog" :selected-id="view.scriptId" :is-host="room.isHost"
                @select="game.selectScript" />
        </template>
    </RoomLobby>
</template>

<script setup>
// 大廳：玩家、主持人、選劇本、測試用電腦玩家
import { computed } from 'vue'
import RoomLobby from '@/shared/components/room/RoomLobby.vue'
import SmScriptPicker from './SmScriptPicker.vue'
import SmGmSetting from './SmGmSetting.vue'
import { primaryBtn, ghostBtn } from '../../data/ui.js'

const props = defineProps({
    view: { type: Object, required: true },
    room: { type: Object, required: true },  // useRoom 的 roomState
    game: { type: Object, required: true },  // useScriptMurder()：送出動作
    myId: { type: String, default: '' },
})
const emit = defineEmits(['invite'])

const seatsNeeded = computed(() => props.view?.catalog?.find(s => s.id === props.view.scriptId)?.players ?? 5)
// 佔座位的真人：主持人不算
const seated = computed(() => props.room.players.filter(p => p.id !== props.view.gmId))
const gmName = computed(() => props.room.players.find(p => p.id === props.view.gmId)?.nickname ?? '')
// 大廳的電腦玩家佔座位：真人只要補滿剩下的座位
const botTotal = computed(() => props.view?.lobbyBots?.length ?? 0)
const minHumans = computed(() => Math.max(1, seatsNeeded.value - botTotal.value))
const openSeats = computed(() => seatsNeeded.value - botTotal.value - seated.value.length)
const playersCount = computed(() => `${seated.value.length}${botTotal.value ? ` + 電腦 ${botTotal.value}` : ''} / ${seatsNeeded.value}`)
function soloStart() {
    props.game.setBots('fill')
    props.game.start()
}
const startBlocker = computed(() => {
    const n = seated.value.length
    if (n + botTotal.value > seatsNeeded.value) return `這本劇本是 ${seatsNeeded.value} 人本，多了 ${n + botTotal.value - seatsNeeded.value} 人，請移除電腦或有人改成觀戰`
    return ''
})
</script>

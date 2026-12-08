<!-- 接句模式：輪流接三個字（relay）→ 揭曉整段話＋投票（voting） -->
<template>
    <template v-if="phase === 'relay'">
        <SwRelayTurn :relay="relay" :names="names" :my-id="myId" :can-write="isParticipant"
            :participants="participants" :turn-seconds="turnSeconds" :online="online" :server-error="serverError" :now="now" @clear-error="emit('clear-error')" @submit="text => emit('submit', text)" />
        <div v-if="isHost" class="text-center">
            <button type="button" :class="secondaryBtn" @click="emit('finish')">提前結束</button>
        </div>
    </template>
    <SwRelayStory v-else :key="relay.total" :relay="relay" :names="names" :my-id="myId" :can-vote="isParticipant"
        :is-host="isHost" :now="now" @vote="(index, value) => emit('vote', index, value)" @end="emit('end')" />
</template>

<script setup>
import { useNow } from '../composables/useNow.js'
import { secondaryBtn } from '../data/ui.js'
import SwRelayTurn from './SwRelayTurn.vue'
import SwRelayStory from './SwRelayStory.vue'

defineProps({
    phase: { type: String, required: true },
    relay: { type: Object, required: true },
    names: { type: Object, required: true },
    myId: { type: String, default: null },
    participants: { type: Array, required: true },
    isParticipant: { type: Boolean, default: false },
    isHost: { type: Boolean, default: false },
    turnSeconds: { type: Number, required: true },
    online: { type: Object, default: () => ({}) },
    serverError: { type: String, default: '' },
})
const emit = defineEmits(['submit', 'vote', 'end', 'finish', 'clear-error'])
const now = useNow()
</script>

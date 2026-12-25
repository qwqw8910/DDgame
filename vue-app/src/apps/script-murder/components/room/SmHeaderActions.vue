<template>
    <!-- 頂列的遊戲按鈕。寬度夠時全部攤開；手機只留「我的推理」，其餘在 SmHeaderMenu -->
    <SmSoundPanel v-if="wide" :btn-class="btnClass" />
    <button v-if="canNote" type="button" :class="[btnClass, notes && 'bg-fill text-ink']"
        :aria-pressed="notes" aria-label="我的推理" title="我的推理" @click="notes = !notes">
        <RoomIcon name="pencil" />
    </button>
    <template v-if="wide">
        <button v-if="hasPrologue" type="button" :class="btnClass" aria-label="重看序章" title="重看序章" @click="emit('prologue')">
            <RoomIcon name="scroll" />
        </button>
        <button type="button" :class="btnClass" aria-label="規則說明" title="規則說明" @click="emit('guide')">
            <RoomIcon name="book" />
        </button>
    </template>
</template>

<script setup>
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import SmSoundPanel from './SmSoundPanel.vue'

defineProps({
    btnClass: { type: String, default: '' },
    wide: { type: Boolean, default: true },
    canNote: { type: Boolean, default: false },     // 有角色的玩家才有「我的推理」
    hasPrologue: { type: Boolean, default: false },
})
const emit = defineEmits(['guide', 'prologue'])
const notes = defineModel('notes', { type: Boolean })
</script>

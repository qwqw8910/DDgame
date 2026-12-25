<template>
    <!-- 這一局我贏了還是輸了：贏用綠底打勾、輸用灰底打叉。
         主色是血紅，留給兇手和主要按鈕，用在「你贏了」會看成輸了 -->
    <p class="mx-auto mt-4 mb-0 flex w-fit max-w-full items-center gap-2 rounded-full px-5 py-2 text-xl font-medium"
        :class="outcome.win ? 'bg-success/15 text-success-text' : 'bg-fill text-ink-muted'">
        <RoomIcon :name="outcome.win ? 'check' : 'close'" />{{ outcome.text }}
    </p>
</template>

<script setup>
import RoomIcon from '@/shared/components/room/RoomIcon.vue'

defineProps({
    outcome: { type: Object, required: true }, // useRevealOutcome 的 myOutcome：{ win, text }
})
</script>

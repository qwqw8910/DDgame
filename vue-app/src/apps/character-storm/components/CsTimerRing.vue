<template>
    <div class="cs-timer-badge">
        <div class="cs-timer" :class="stateClass" role="timer"
            :aria-label="running ? `剩餘 ${seconds} 秒` : '未計時'">
            <svg viewBox="0 0 80 80" aria-hidden="true">
                <circle class="cs-timer__track" cx="40" cy="40" r="34" />
                <circle class="cs-timer__bar" cx="40" cy="40" r="34" :stroke-dasharray="CIRC"
                    :stroke-dashoffset="dashOffset" />
            </svg>
            <span class="cs-timer__num">{{ running ? seconds : '--' }}<span v-if="running"
                    class="cs-timer__unit">s</span></span>
        </div>
    </div>
</template>

<script setup>
// 默契字囊團 — 右上倒數計時環；seconds 為空字串＝這個階段不計時
import { computed } from 'vue'
import { GAME_TIMER_SECONDS } from '../composables/csState.js'

const props = defineProps({ seconds: { type: [Number, String], default: '' } })

const CIRC = 2 * Math.PI * 34
const running = computed(() => props.seconds !== '')
const dashOffset = computed(() => (running.value
    ? CIRC * (1 - Math.min(Math.max(props.seconds / GAME_TIMER_SECONDS, 0), 1))
    : 0))
const stateClass = computed(() => {
    if (!running.value) return ''
    if (props.seconds <= 10) return 'cs-timer--danger'
    return props.seconds <= 30 ? 'cs-timer--warn' : ''
})
</script>

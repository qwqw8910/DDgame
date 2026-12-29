<template>
    <div class="cs-clash" aria-live="polite">
        <Transition name="cs-clash" mode="out-in">
            <p v-if="clash" :key="clash.symbol" class="cs-clash__pill" :style="{ '--tok': SYMBOL_COLORS[clash.symbol] }">
                <span class="cs-tile cs-tile--sm">{{ clash.char }}</span>
                <span v-if="clash.names.length > 1">{{ clash.names.join('、') }} 都想到了！</span>
                <span v-else>撞字了！</span>
            </p>
        </Transition>
    </div>
</template>

<script setup>
// 默契字囊團 — 揭曉時浮出的撞字喊話，一次一組
import { SYMBOL_COLORS } from '../data/playerLook.js'

defineProps({ clash: { type: Object, default: null } })   // { char, symbol, names }
</script>

<style scoped>
/* 固定在揭曉列上方：手機版揭曉列是貼底的，跟著內容排會被蓋住 */
.cs-clash {
    position: fixed;
    left: 0;
    right: 0;
    bottom: calc(76px + env(safe-area-inset-bottom, 0px));
    display: flex;
    justify-content: center;
    z-index: 40;
    pointer-events: none;
}
.cs-clash__pill {
    display: flex;
    align-items: center;
    gap: 10px;
    width: max-content;
    max-width: calc(100vw - 32px);
    margin: 0;
    padding: 10px 18px;
    border-radius: 99px;
    border: 2px solid var(--tok);
    background: var(--cs-panel);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
    color: var(--heading);
    font-size: 18px;
    font-weight: 900;
}
.cs-clash-enter-active { transition: opacity 0.2s, scale 0.3s cubic-bezier(0.34, 1.56, 0.64, 1); }
.cs-clash-leave-active { transition: opacity 0.15s; }
.cs-clash-enter-from { opacity: 0; scale: 0.6; }
.cs-clash-leave-to { opacity: 0; }
</style>

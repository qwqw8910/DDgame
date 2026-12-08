<template>
    <div class="fixed inset-0 z-[60] flex items-stretch justify-center bg-black/70 p-2 sm:p-6"
        role="dialog" aria-modal="true" aria-label="真相回放" @click.self="$emit('close')">
        <section class="game-card flex w-full max-w-3xl flex-col overflow-hidden !p-0">
            <div class="flex shrink-0 items-center justify-between border-b border-divider px-4 py-3">
                <h3 class="m-0 text-lg font-bold text-heading">🔍 真相回放</h3>
                <button ref="closeRef" type="button" class="header-icon-btn" aria-label="關閉真相回放" @click="$emit('close')">✕</button>
            </div>
            <div class="min-h-0 flex-1 overflow-y-auto px-4 py-3">
                <p class="m-0 mb-3 text-sm text-body">這是唯一能看見所有牌的時刻 —— 看看誰在說謊！</p>
                <ul v-if="result.reveals.length" class="m-0 mb-3 pl-5 text-sm text-label leading-relaxed">
                    <li v-for="r in result.reveals" :key="r.playerId">{{ revealText(r) }}</li>
                </ul>
                <p v-if="result.asideCards.length" class="m-0 mb-2 text-sm text-label">事前離開的角色：{{ cardNames(result.asideCards) }}</p>
                <p v-if="result.removedCards.length" class="m-0 mb-3 text-sm text-label">移出遊戲的角色：{{ cardNames(result.removedCards) }}</p>
                <LodgeReplay :replay="result.replay" />
            </div>
        </section>
    </div>
</template>

<script setup>
import { ref } from 'vue'
import LodgeReplay from './LodgeReplay.vue'
import { useModalA11y } from '../composables/useModalA11y.js'
import { useLodgeContext } from '../composables/useLodgeRoom.js'

const props = defineProps({ result: Object })
const emit = defineEmits(['close'])

const { revealText, cardNames } = useLodgeContext()

// Esc 關閉、焦點進入關閉鈕、關閉後焦點還給觸發按鈕
const closeRef = ref(null)
useModalA11y({ open: () => true, onClose: () => emit('close'), focusRef: closeRef })
</script>

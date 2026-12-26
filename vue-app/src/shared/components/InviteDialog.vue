<template>
    <!-- 焦點陷阱、Esc、點外面關閉由 reka-ui Dialog 處理；內容由 openInvite()（useInvite.js）決定 -->
    <DialogRoot :open="inviteState.open" @update:open="open => { if (!open) closeInvite() }">
        <DialogPortal>
            <DialogOverlay class="fixed inset-0 z-[300] bg-black/60 backdrop-blur-sm" />
            <DialogContent :data-theme="light ? 'light' : undefined"
                class="fixed top-1/2 left-1/2 z-[301] flex max-h-[calc(100dvh-32px)] w-[min(360px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col items-center overflow-y-auto rounded-tile bg-raised p-6 text-center font-text text-ink shadow-(--shadow-tile-hover) outline-none">
                <DialogTitle class="m-0 font-display text-xl font-normal text-ink">{{ inviteState.title }}</DialogTitle>
                <DialogDescription class="m-0 mt-1 text-base leading-relaxed text-ink-muted">
                    {{ qr ? '用手機相機掃描，或把連結傳給朋友' : '把連結傳給朋友，點開就能加入' }}
                </DialogDescription>

                <!-- 底色固定白、圖案固定黑：深色主題下反過來有些相機掃不到 -->
                <svg v-if="qr" role="img" aria-label="邀請連結的 QR Code" :viewBox="`0 0 ${qr.size} ${qr.size}`"
                    shape-rendering="crispEdges" class="mt-4 size-52 shrink-0 rounded-inset bg-white">
                    <path :d="qr.path" fill="#000" />
                </svg>

                <p class="m-0 mt-4 text-base text-ink-muted">{{ inviteState.codeLabel }}</p>
                <p class="m-0 font-mono text-[28px] leading-tight font-semibold tracking-[0.15em] text-ink select-all">{{ inviteState.code }}</p>

                <div class="mt-5 flex w-full flex-col gap-2">
                    <button v-if="canShare" type="button" :class="[btn, 'bg-brand text-on-brand']" @click="share">分享給朋友</button>
                    <button type="button" :class="[btn, canShare ? 'bg-fill text-ink' : 'bg-brand text-on-brand']" @click="copy">
                        {{ copyResult === 'ok' ? '已複製' : '複製連結' }}
                    </button>
                    <DialogClose :class="[btn, 'bg-transparent text-ink-muted']">關閉</DialogClose>
                </div>

                <p class="sr-only" role="status">{{ copyResult === 'ok' ? '連結已複製' : '' }}</p>
                <div v-if="copyResult === 'failed'" role="alert" class="mt-2 w-full text-base text-ink-muted">
                    無法自動複製，請長按選取這段連結：
                    <p class="m-0 mt-1 break-all text-ink select-all">{{ inviteState.link }}</p>
                </div>
            </DialogContent>
        </DialogPortal>
    </DialogRoot>
</template>

<script setup>
import { ref, shallowRef, watch, onUnmounted } from 'vue'
import {
    DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose,
} from 'reka-ui'
import { inviteState, closeInvite } from '@/shared/composables/useInvite.js'

defineProps({
    // 固定淺色畫面的 App（甜點守衛戰、分帳）用：視窗在頁面外層，不會跟著 App 自己的配色
    light: { type: Boolean, default: false },
})

const btn = 'inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-full border-0 px-5 text-lg font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'

// 系統分享只在手機、平板提供：電腦的分享視窗通常沒有聊天軟體，直接複製比較快
const canShare = typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches

const qr = shallowRef(null)      // { size, path }；產生前或失敗時是 null，仍可分享與複製
const copyResult = ref('')       // '' | 'ok' | 'failed'
let copyTimer = null

function setCopyResult(result) {
    clearTimeout(copyTimer)
    copyResult.value = result
    if (result === 'ok') copyTimer = setTimeout(() => { copyResult.value = '' }, 2000)
}

// QR Code 套件開視窗時才下載
async function drawQr(link) {
    try {
        const { encode } = await import('uqr')
        const { size, data } = encode(link, { ecc: 'M', border: 3 })
        const path = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ''))).join('')
        if (inviteState.value.link === link) qr.value = { size, path }
    } catch { /* 下載失敗（離線）就不顯示 */ }
}

watch(inviteState, ({ open, link }, before) => {
    if (!open) return
    setCopyResult('')
    if (before?.link !== link) qr.value = null
    if (!qr.value) drawQr(link)
}, { immediate: true })

async function share() {
    const { link, code, codeLabel } = inviteState.value
    try {
        await navigator.share({ text: `${codeLabel} ${code}`, url: link })
        closeInvite()
    } catch (err) {
        if (err?.name !== 'AbortError') copy() // 使用者自己取消就留在原畫面；其他失敗改用複製
    }
}

async function copy() {
    try {
        await navigator.clipboard.writeText(inviteState.value.link)
        setCopyResult('ok')
    } catch {
        setCopyResult('failed')
    }
}

// 換頁時關掉，否則下一頁又會跳出來
onUnmounted(() => { clearTimeout(copyTimer); closeInvite() })
</script>

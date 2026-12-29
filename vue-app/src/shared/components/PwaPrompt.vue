<script setup>
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { usePwaInstall } from '@/shared/composables/usePwaInstall.js'

const DISMISS_KEY = 'pwa-install-dismissed'

// A new version is applied silently while the player has not touched the page yet (however long the
// download takes), right after load, or as soon as they are on a route marked meta.autoUpdate (home /
// lobbies). Anywhere else it waits behind a banner, so a game being played is only reloaded when the
// player taps update.
const LOAD_WINDOW_MS = 5000
const CHECK_INTERVAL_MS = 30 * 60 * 1000
// The browser delays activation (up to minutes) while the old worker still has work in flight, e.g.
// images on the home page. Leaving the page releases it, so reload if nothing happens by then.
const STALL_MS = 3000
// Automatic updates may only do that once a minute, or a stuck worker would reload the page forever.
const STALL_RELOAD_KEY = 'pwa-stall-reload-at'
const STALL_RELOAD_GAP_MS = 60 * 1000
const loadedAt = Date.now()
const updateDismissed = ref(false)
const updating = ref(false)
const route = useRoute()
let requested = false // the player tapped update
let autoApply = null // { route, until }: an automatic update is only good for this page, for a moment
let activated = false
// Reloading an untouched page loses nothing: e.g. someone opening a room link after weeks away,
// whose download outlasts LOAD_WINDOW_MS. 'drop' and 'paste' cover files given without a tap.
const INPUT_EVENTS = ['pointerdown', 'keydown', 'wheel', 'drop', 'paste']
let touched = false
const markTouched = () => {
  touched = true
  for (const type of INPUT_EVENTS) window.removeEventListener(type, markTouched, true)
}
for (const type of INPUT_EVENTS) window.addEventListener(type, markTouched, { capture: true, passive: true })

const { needRefresh, updateServiceWorker } = useRegisterSW({
  onRegisteredSW(_url, registration) {
    if (!registration) return
    registration.update()
    // Long-lived tabs / installed PWAs never reload on their own, so poll and re-check on return.
    setInterval(() => registration.update(), CHECK_INTERVAL_MS)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') registration.update()
    })
  },
  onNeedRefresh() {
    if (!touched || Date.now() - loadedAt < LOAD_WINDOW_MS) applyUpdate()
  },
  // The new worker took control. Another tab may have triggered it, so don't reload a running game.
  onNeedReload: onActivated,
})

// Activation can come late; never reload a game the player has entered in the meantime.
function mayReload() {
  return requested || !touched || route.meta.autoUpdate || (autoApply?.route === route.name && Date.now() < autoApply.until)
}

function onActivated() {
  activated = true
  updating.value = false
  if (mayReload()) window.location.reload()
}

async function applyUpdate({ byPlayer = false } = {}) {
  if (updating.value) return
  updating.value = true
  if (byPlayer) requested = true
  else autoApply = { route: route.name, until: Date.now() + STALL_MS + 500 }
  setTimeout(() => {
    updating.value = false
    if (requested || (mayReload() && canStallReload())) window.location.reload()
  }, STALL_MS)
  const registration = await navigator.serviceWorker.getRegistration()
  const waiting = registration?.waiting
  // Already activated (e.g. by another tab): there is no waiting worker left to message.
  if (activated || !waiting) return onActivated()
  // Don't rely on onNeedReload alone: a page that no worker controls (first visit, hard reload)
  // never gets "controllerchange", so watch the worker itself.
  waiting.addEventListener('statechange', () => {
    if (waiting.state === 'activated') onActivated()
    else if (waiting.state === 'redundant') updating.value = false // replaced by an even newer version
  })
  updateServiceWorker()
}

function canStallReload() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(STALL_RELOAD_KEY)) < STALL_RELOAD_GAP_MS) return false
    sessionStorage.setItem(STALL_RELOAD_KEY, String(Date.now()))
    return true
  } catch { return false }
}

watch([needRefresh, () => route.name], () => {
  if (needRefresh.value && route.meta.autoUpdate) applyUpdate()
})

const { installEvent, canInstall, install } = usePwaInstall()
const installDismissed = ref(readDismissed())

function readDismissed() {
  try { return localStorage.getItem(DISMISS_KEY) === '1' } catch { return false }
}

// Dismissing only hides this banner; the portal header install button stays available.
function dismissInstall() {
  installDismissed.value = true
  try { localStorage.setItem(DISMISS_KEY, '1') } catch { /* storage unavailable */ }
}
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 bottom-0 z-[9999] flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
    <div v-if="needRefresh && !updateDismissed" role="dialog"
      class="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl border border-border-glow bg-card-solid px-4 py-3 text-sm text-heading shadow-lg">
      <span class="flex-1">有新版本可用</span>
      <button type="button" class="rounded-lg bg-neon-rose px-3 py-1.5 font-medium text-white hover:bg-neon-rose-hover disabled:cursor-default disabled:opacity-60"
        :disabled="updating" @click="applyUpdate({ byPlayer: true })">{{ updating ? '更新中…' : '更新' }}</button>
      <button type="button" class="text-body hover:text-heading" aria-label="稍後再說" @click="updateDismissed = true">✕</button>
    </div>
    <div v-if="!installDismissed && canInstall" role="dialog"
      class="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl border border-border-glow bg-card-solid px-4 py-3 text-sm text-heading shadow-lg">
      <template v-if="installEvent">
        <span class="flex-1">安裝到主畫面，像 App 一樣使用</span>
        <button type="button" class="rounded-lg bg-neon-rose px-3 py-1.5 font-medium text-white hover:bg-neon-rose-hover"
          @click="install">安裝</button>
      </template>
      <span v-else class="flex-1">點 Safari 的「分享」→「加入主畫面」即可安裝</span>
      <button type="button" class="text-body hover:text-heading" aria-label="不再提示" @click="dismissInstall">✕</button>
    </div>
  </div>
</template>

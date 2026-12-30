<!-- 房主挑照片：只有目前在房裡的玩家上傳的，新的在前。標題連點 5 下進入站長管理 -->
<template>
    <NgDialog v-model:open="open" :title="admin ? '圖片管理' : '挑圖片'" :note="admin ? '' : `已選 ${chosen.length} 張，這場要 ${Math.max(MIN_PLAYERS, playerCount)} 張`" @title-tap="tap">
        <template v-if="!admin" #actions>
            <button type="button" class="ng-btn" :class="photos.stale && 'border-brand! text-brand-ink!'" :disabled="photos.status === 'loading'" @click="$emit('load')"><NgIcon name="refresh" class="size-5!" />{{ photos.stale ? '有新圖片' : '重新整理' }}</button>
        </template>

        <AdminPhotos v-if="admin" />
        <template v-else>
            <p v-if="photos.status === 'error'" role="alert" class="m-0 py-10 text-center text-base font-bold">圖片功能暫時不能用，先用文字題目玩吧。</p>
            <p v-else-if="photos.status === 'ready' && !photos.items.length" class="m-0 py-10 text-center text-base">房裡還沒有人上傳圖片。<br>在大廳的「上傳繪畫圖片」就能上傳。</p>
            <ul v-else class="m-0 grid list-none grid-cols-3 gap-2.5 p-0 sm:grid-cols-4">
                <li v-for="p in photos.items" :key="p.id"><PhotoTile :photo="p" :selected="chosen.includes(p.id)" :disabled="!chosen.includes(p.id) && chosen.length >= MAX_PLAYERS" @click="toggle(p.id)" /></li>
            </ul>
            <p v-if="photos.status === 'loading'" class="m-0 py-6 text-center"><span class="spinner" role="status" aria-label="載入中"></span></p>
            <button v-else-if="photos.more" type="button" class="ng-btn mt-4 w-full" @click="$emit('load', photos.items.at(-1).at)">載入更舊的</button>
        </template>

        <template v-if="!admin" #footer>
            <button type="button" class="ng-btn flex-1" :disabled="!chosen.length" @click="save([])">全部取消</button>
            <button type="button" class="ng-btn-primary flex-1" @click="open = false">選好了</button>
        </template>
    </NgDialog>
</template>

<script setup>
import { ref, watch } from 'vue'
import AdminPhotos from './AdminPhotos.vue'
import NgDialog from '../NgDialog.vue'
import NgIcon from '../NgIcon.vue'
import PhotoTile from './PhotoTile.vue'
import { MIN_PLAYERS, MAX_PLAYERS } from '../../data/constants.js'

const props = defineProps({
    photos: { type: Object, required: true },
    selected: { type: Array, required: true },
    playerCount: { type: Number, required: true },
})
const emit = defineEmits(['load', 'select'])
const open = defineModel('open', { type: Boolean, required: true })

// 點了馬上有反應，不等伺服器回傳
const chosen = ref([])
function save(ids) {
    chosen.value = ids
    emit('select', ids)
}
const toggle = id => save(chosen.value.includes(id) ? chosen.value.filter(x => x !== id) : [...chosen.value, id])

// ── 站長管理的隱藏入口 ──
const TAPS = 5
const TAP_GAP_MS = 600
const admin = ref(false)
let taps = 0, lastTap = 0
function tap() {
    const now = Date.now()
    taps = now - lastTap < TAP_GAP_MS ? taps + 1 : 1
    lastTap = now
    if (taps >= TAPS) admin.value = true
}

watch(open, (yes) => {
    if (!yes) return
    chosen.value = [...props.selected]
    admin.value = false
    taps = 0
    emit('load')
})
</script>

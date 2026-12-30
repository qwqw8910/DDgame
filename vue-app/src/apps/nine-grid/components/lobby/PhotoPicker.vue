<!-- 房主挑照片：房裡的人上傳的，或伺服器上所有人上傳的與內建名畫；兩頁可以混著挑，新的在前。標題連點 5 下進入站長管理 -->
<template>
    <NgDialog v-model:open="open" :title="admin ? '圖片管理' : '挑圖片'" :note="admin ? '' : `已選 ${chosen.length} 張，這場要 ${Math.max(MIN_PLAYERS, playerCount)} 張`" @title-tap="tap">
        <template v-if="!admin" #actions>
            <button type="button" class="ng-btn" :class="fresh && 'border-brand! text-brand-ink!'" :disabled="photos.status === 'loading'" @click="$emit('load', scope)"><NgIcon name="refresh" class="size-5!" />{{ fresh ? '有新圖片' : '重新整理' }}</button>
        </template>

        <AdminPhotos v-if="admin" />
        <template v-else>
            <div class="ng-seg mb-4" role="group" aria-label="從哪裡挑">
                <button v-for="s in SCOPES" :key="s.id" type="button" :aria-pressed="scope === s.id" @click="scope !== s.id && show(s.id)">{{ s.name }}</button>
            </div>
            <template v-if="scope === 'server'">
                <h4 class="mt-0 mb-2 text-base font-bold">內建名畫</h4>
                <ul class="-mx-4 mt-0 mb-4 flex list-none gap-2.5 overflow-x-auto px-4 py-1">
                    <li v-for="p in PAINTINGS" :key="p.id" class="w-28 flex-none"><PhotoTile :photo="p" v-bind="tile(p.id)" @click="toggle(p.id)" /></li>
                </ul>
                <h4 class="mt-0 mb-2 text-base font-bold">大家上傳的</h4>
            </template>
            <p v-if="photos.status === 'error'" role="alert" class="m-0 py-10 text-center text-base font-bold">圖片功能暫時不能用，先用內建名畫玩吧。</p>
            <p v-else-if="photos.status === 'ready' && !photos.items.length" class="m-0 py-10 text-center text-base">{{ scope === 'server' ? '伺服器上還沒有圖片。' : '房裡還沒有人上傳圖片。' }}<br>在大廳的「上傳繪畫圖片」就能上傳。</p>
            <ul v-else class="m-0 grid list-none grid-cols-3 gap-2.5 p-0 sm:grid-cols-4">
                <li v-for="p in photos.items" :key="p.id"><PhotoTile :photo="p" v-bind="tile(p.id)" @click="toggle(p.id)" /></li>
            </ul>
            <p v-if="photos.status === 'loading'" class="m-0 py-6 text-center"><span class="spinner" role="status" aria-label="載入中"></span></p>
            <button v-else-if="photos.more" type="button" class="ng-btn mt-4 w-full" @click="$emit('load', scope, photos.items.at(-1).at)">載入更舊的</button>
        </template>

        <template v-if="!admin" #footer>
            <button type="button" class="ng-btn flex-1" :disabled="!chosen.length" @click="save([])">全部取消</button>
            <button type="button" class="ng-btn-primary flex-1" @click="open = false">選好了</button>
        </template>
    </NgDialog>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import AdminPhotos from './AdminPhotos.vue'
import NgDialog from '../NgDialog.vue'
import NgIcon from '../NgIcon.vue'
import PhotoTile from './PhotoTile.vue'
import { MIN_PLAYERS, MAX_PLAYERS, SAMPLES, sampleSrc } from '../../data/constants.js'

const props = defineProps({
    photos: { type: Object, required: true },
    selected: { type: Array, required: true },
    playerCount: { type: Number, required: true },
})
const emit = defineEmits(['load', 'select'])
const open = defineModel('open', { type: Boolean, required: true })

const SCOPES = [{ id: 'room', name: '房間內上傳' }, { id: 'server', name: '伺服器圖庫' }]
const PAINTINGS = SAMPLES.map(s => ({ id: s.id, title: s.title, thumb: sampleSrc(s.id) }))
const scope = ref('room')
const fresh = computed(() => scope.value === 'room' && props.photos.stale)
function show(id) {
    scope.value = id
    emit('load', id)
}

// 點了馬上有反應，不等伺服器回傳
const chosen = ref([])
function save(ids) {
    chosen.value = ids
    emit('select', ids)
}
const toggle = id => save(chosen.value.includes(id) ? chosen.value.filter(x => x !== id) : [...chosen.value, id])

const tile = id => ({ selected: chosen.value.includes(id), disabled: !chosen.value.includes(id) && chosen.value.length >= MAX_PLAYERS })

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
    show(scope.value)
})
</script>

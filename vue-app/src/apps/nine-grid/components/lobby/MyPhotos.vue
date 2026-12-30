<!-- 我的照片：上傳、裁切、刪除 -->
<template>
    <section class="rounded-tile bg-raised p-5 shadow-(--shadow-tile)" aria-labelledby="ng-my-photos">
        <h3 id="ng-my-photos" class="m-0 flex items-baseline justify-between gap-2 font-display text-xl font-normal text-ink">
            上傳繪畫圖片<span v-if="status === 'ready'" class="text-base text-ink-muted tabular-nums">{{ items.length }} / {{ PHOTO_LIMITS.perOwner }}</span>
        </h3>
        <p class="mt-1 mb-0 text-base leading-relaxed text-ink-muted">選想讓大家畫的圖片，會變成這間房的題目。<strong>上傳後是公開的：</strong>其他房間的人也看得到、也能拿來出題，請不要上傳私人照片。主角的臉或特徵放在正中央最好畫。沒有圖片也能玩。</p>

        <ul v-if="status !== 'error'" class="m-0 mt-4 grid list-none grid-cols-4 gap-2 p-0 sm:grid-cols-6">
            <li>
                <button type="button" class="flex aspect-square w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-dashed border-brand bg-brand-soft p-0 text-base font-bold text-brand-ink disabled:cursor-default disabled:opacity-40 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand"
                    :disabled="status !== 'ready' || room <= 0" @click="input.click()"><NgIcon name="plus" />上傳</button>
            </li>
            <li v-for="n in uploading" :key="`up-${n}`" class="grid aspect-square place-items-center rounded-xl bg-fill" role="status" aria-label="上傳中"><span class="spinner size-6!"></span></li>
            <li v-for="p in shown" :key="p.id" class="relative">
                <img :src="p.thumb" alt="我上傳的圖片" loading="lazy" class="block aspect-square w-full rounded-xl bg-fill object-cover" />
                <button type="button" class="absolute -top-1.5 -right-1.5 grid size-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 focus-visible:outline-3 focus-visible:outline-brand" aria-label="刪除這張圖片" @click="askRemove(p.id)">
                    <span class="grid size-7 place-items-center rounded-full bg-(--ng-bench) text-white"><NgIcon name="close" class="size-4!" /></span>
                </button>
            </li>
        </ul>
        <button v-if="items.length > shown.length || expanded" type="button" class="ng-btn mt-3" :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? '收起' : `看全部 ${items.length} 張` }}</button>
        <p v-if="error" role="alert" class="mt-3 mb-0 text-base font-bold text-danger-ink">{{ error }}</p>
        <button v-if="status === 'error'" type="button" class="ng-btn mt-3" @click="refresh">再試一次</button>

        <input ref="input" type="file" accept="image/*" multiple class="hidden" @change="pick" />
        <PhotoCrop v-if="queue.length" :key="picked - queue.length" :file="queue[0]" :step="picked - queue.length + 1" :total="picked" @done="upload" @skip="skip" />
    </section>
</template>

<script setup>
import { ref, computed } from 'vue'
import NgIcon from '../NgIcon.vue'
import PhotoCrop from './PhotoCrop.vue'
import { useMyPhotos } from '../../composables/useMyPhotos.js'
import { useConfirm } from '@/shared/composables/useConfirm.js'
import { PHOTO_LIMITS } from '../../data/constants.js'

const { items, status, error, queue, picked, uploading, room, refresh, choose, skip, upload, remove } = useMyPhotos()
const confirm = useConfirm()

const COLLAPSED = 7 // 加上「上傳」剛好兩排
const input = ref(null)
const expanded = ref(false)
const shown = computed(() => (expanded.value ? items.value : items.value.slice(0, COLLAPSED)))

function pick(e) {
    const files = [...e.target.files]
    e.target.value = '' // 同一張也能再選一次
    if (files.length) choose(files)
}
async function askRemove(id) {
    if (await confirm({ title: '刪除這張圖片？', message: '刪掉就找不回來了。', confirmText: '刪除', danger: true })) remove(id)
}
</script>

<template>
    <!-- 大廳的新模式入口：不用暱稱、不用開房間 -->
    <section class="flex flex-col gap-4 rounded-(--gt-radius-lg) border-2 border-(--gt-ink) bg-(--gt-surface) p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-5">
        <div class="flex items-end gap-1" aria-hidden="true">
            <img v-for="k in ['souffle', 'mintking', 'galaxy']" :key="k" :src="towerImage(k)" alt="" class="size-14 object-contain sm:size-16" />
        </div>
        <div class="min-w-0 flex-1">
            <h2 class="m-0 font-sans text-2xl font-bold text-(--gt-ink)">新模式：擺盤</h2>
            <p class="mt-1 mb-0 leading-relaxed text-(--gt-muted)">三盤甜點挑一盤拖到桌上，蓋迷宮、合成變身。一個人就能玩，一局約 6～11 分鐘。</p>
        </div>
        <RouterLink :to="{ name: 'gem-td-plates' }" class="gt-btn gt-btn--lamp text-center no-underline sm:min-w-36">馬上玩</RouterLink>
    </section>
</template>

<script setup>
import { towerImage } from '../../data/gems.js'
</script>

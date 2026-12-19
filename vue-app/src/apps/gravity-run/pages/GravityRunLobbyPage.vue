<template>
    <!-- 重力跑者入口：單人（選角色、最高分）、同機 2～4 人、連線房間（即將推出）、玩法 -->
    <div class="h-dvh overflow-x-hidden overflow-y-auto bg-canvas font-text text-ink">
        <div class="mx-auto max-w-xl px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(48px,env(safe-area-inset-bottom))] sm:px-8">
            <div class="flex items-center justify-between gap-2">
                <RouterLink to="/" class="gr-btn-icon" aria-label="回到首頁" title="回到首頁">
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-5"><path d="M15 5l-7 7 7 7" /></svg>
                </RouterLink>
                <button type="button" class="gr-btn-icon" :aria-label="isDark ? '切換為淺色模式' : '切換為深色模式'"
                    :title="isDark ? '切換為淺色模式' : '切換為深色模式'" @click="toggleTheme">
                    <svg v-if="isDark" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" class="size-5"><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></svg>
                    <svg v-else aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-5"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>
                </button>
            </div>

            <header class="pt-8 pb-8 sm:pt-12 sm:pb-10">
                <p class="m-0 text-base font-medium text-brand-ink">單人 · 同機 2～4 人</p>
                <h1 class="mt-2 mb-0 font-display text-[clamp(40px,9vw,64px)] leading-[1.1] font-normal tracking-[0.01em] text-ink">重力跑者</h1>
                <p class="mt-4 mb-0 text-lg leading-relaxed text-ink-muted">點一下就翻轉重力，在地板與天花板之間閃過尖刺和缺口，能跑多遠就跑多遠。</p>
            </header>

            <!-- 單人 -->
            <section class="rounded-tile bg-raised p-5 shadow-(--shadow-tile) sm:p-6" aria-labelledby="gr-solo-title">
                <div class="flex items-baseline justify-between gap-3">
                    <h2 id="gr-solo-title" class="m-0 text-xl font-semibold">單人無盡</h2>
                    <p class="m-0 text-base text-ink-muted">最高 <span class="font-semibold text-ink tabular-nums">{{ best }}</span> m</p>
                </div>
                <p class="mt-1 mb-4 text-base text-ink-muted">越跑越快，被左邊的紅線追上就結束。</p>
                <CharacterPicker v-model="pick" who="單人" />
                <RouterLink :to="{ name: 'gravity-run-solo' }" class="gr-btn-primary mt-5">開始跑</RouterLink>
            </section>

            <!-- 同機多人 -->
            <section class="mt-4 rounded-tile bg-raised p-5 shadow-(--shadow-tile) sm:p-6" aria-labelledby="gr-local-title">
                <h2 id="gr-local-title" class="m-0 text-xl font-semibold">同機多人</h2>
                <p class="mt-1 mb-4 text-base text-ink-muted">一支手機橫放，每人按自己那一塊。落後出畫面就淘汰，最後活著的人得 1 分。</p>
                <div class="grid grid-cols-3 gap-2">
                    <RouterLink v-for="n in [2, 3, 4]" :key="n" :to="{ name: 'gravity-run-local', query: { n } }"
                        class="flex h-12 items-center justify-center rounded-full bg-fill text-lg text-ink no-underline transition-[background-color,scale] duration-150 ease-soft hover:bg-hairline active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                        {{ n }} 人
                    </RouterLink>
                </div>
            </section>

            <!-- 連線（M2 才做） -->
            <section class="mt-4 rounded-tile bg-raised p-5 opacity-70 shadow-(--shadow-tile) sm:p-6" aria-labelledby="gr-online-title">
                <div class="flex items-center justify-between gap-3">
                    <h2 id="gr-online-title" class="m-0 text-xl font-semibold">連線房間</h2>
                    <span class="rounded-full bg-fill px-3 py-1 text-sm text-ink-muted">即將推出</span>
                </div>
                <p class="mt-1 mb-0 text-base text-ink-muted">2～6 人各用自己的手機跑同一張圖，比誰活得久。</p>
            </section>

            <section class="mt-10" aria-labelledby="gr-rules-title">
                <h2 id="gr-rules-title" class="m-0 text-xl font-semibold">怎麼玩</h2>
                <ul class="mt-3 mb-0 flex list-disc flex-col gap-2 pl-5 text-base leading-relaxed text-ink-muted">
                    <li v-for="r in RULES" :key="r">{{ r }}</li>
                </ul>
            </section>
        </div>
    </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import CharacterPicker from '../components/CharacterPicker.vue'
import { useTheme } from '@/shared/composables/useTheme.js'
import { LOCAL, loadCharacter, saveCharacter, loadBest } from '../data/constants.js'

const { isDark, toggleTheme } = useTheme()
const best = loadBest()
const pick = ref(loadCharacter())
watch(pick, v => saveCharacter(v))

const RULES = [
    '角色會自己往右跑。點畫面任意位置（或按空白鍵）就翻轉重力，在地板和天花板之間切換；空中也能翻。',
    '碰到尖刺、掉出地板或天花板的缺口就出局。撞到牆不會死，但會停下來，被後面追上一樣出局。',
    '單人越跑越快，分數是跑了幾公尺；最高分存在這支手機上。',
    `同機多人：手機橫放，畫面切成 2～4 塊，每人點自己那塊。鏡頭跟著跑最前面的人，落後出畫面就淘汰；先拿到目標分數（預設 ${LOCAL.defaultTargetScore} 分，可選 ${LOCAL.targetScoreOptions.join('／')} 分）的人獲勝。`,
    '角色只是外觀，判定大小全部一樣。',
]

</script>

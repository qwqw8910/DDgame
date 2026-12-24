<template>
    <!-- 讀手冊前的故事前導：共同背景整篇顯示，最後揭曉自己的角色，再翻開手冊 -->
    <Teleport to="body">
        <Transition name="sm-prologue">
            <div v-if="open" class="sm-on-dark fixed inset-0 z-50 flex flex-col overflow-hidden bg-black text-white"
                role="dialog" aria-modal="true" aria-labelledby="sm-prologue-title" @keydown.esc="finish">
                <img v-if="cover" :src="cover" alt=""
                    class="sm-prologue-cover pointer-events-none absolute inset-0 size-full object-cover opacity-30" />
                <!-- 遮罩要均勻壓暗：中段原本只有 40%，壓在封面亮處（窗戶、檯燈）的段落會比上下段落糊 -->
                <div class="pointer-events-none absolute inset-0 bg-linear-to-b from-black/75 via-black/70 to-black/90" />

                <div class="relative z-10 flex items-center justify-between gap-3 px-5 pt-[max(1rem,env(safe-area-inset-top))]">
                    <span class="text-sm tracking-[0.3em] text-white">序章</span>
                    <button type="button" class="min-h-10 cursor-pointer rounded-full border-0 bg-white/10 px-4 text-sm text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
                        @click="finish">跳過</button>
                </div>

                <div class="relative z-10 mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col overflow-y-auto px-6 pb-6">
                    <h2 id="sm-prologue-title" class="sm-prologue-line m-0 mt-8 mb-8 text-center font-display text-3xl font-normal tracking-widest">
                        {{ title }}
                    </h2>
                    <p v-for="(text, i) in paragraphs" :key="i" class="sm-prologue-line sm-story m-0 mb-5 text-lg leading-loose text-white"
                        :style="{ animationDelay: `${200 + i * 120}ms` }">
                        <SmText :text="text" />
                    </p>

                    <div v-if="script?.victim?.portrait" :style="{ animationDelay: `${150 + paragraphs.length * 120}ms` }" class="sm-prologue-line mt-2 mb-4 flex items-center gap-4 rounded-tile border border-white/15 bg-black/60 p-4">
                        <SmPortrait shape="card" victim :size="4" class="grayscale" />
                        <div class="min-w-0">
                            <p class="m-0 mb-1 text-sm tracking-widest text-white/80">死者</p>
                            <p class="m-0 font-display text-xl"><SmText :text="script.victim.name" :nick="false" /></p>
                        </div>
                    </div>

                    <div v-if="role" :style="{ animationDelay: `${200 + paragraphs.length * 120}ms` }" class="sm-prologue-line mt-4 rounded-tile border border-white/25 bg-black/75 p-5 text-center backdrop-blur-sm">
                        <SmPortrait shape="card" :role-id="role.id" :size="7" class="mx-auto mb-4" />
                        <p class="m-0 mb-1 text-sm tracking-widest text-white">在這個故事裡，你是</p>
                        <p class="m-0 font-display text-2xl"><SmText :text="role.name" :nick="false" /></p>
                        <p v-if="role.title" class="m-0 mt-1 text-base text-white">{{ role.title }}</p>
                    </div>
                </div>

                <div class="relative z-10 flex flex-col items-center gap-2 px-6 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                    <button type="button" :class="primaryBtn + ' w-full max-w-xs'" @click="finish">
                        {{ role ? '翻開我的手冊' : '開始' }}
                    </button>
                </div>
            </div>
        </Transition>
    </Teleport>
</template>

<script setup>
import { computed } from 'vue'
import SmText from '../common/SmText.vue'
import SmPortrait from '../common/SmPortrait.vue'
import { assetUrl } from '../../data/constants.js'
import { primaryBtn } from '../../data/ui.js'

const props = defineProps({
    script: { type: Object, default: null }, // view.script（公開劇本資料）
    roleId: { type: String, default: '' },  // 自己的角色（觀戰者沒有）
})
const open = defineModel({ type: Boolean })
const emit = defineEmits(['done'])

const title = computed(() => props.script?.title ?? '')
const cover = computed(() => (props.script?.cover ? assetUrl(props.script.id, props.script.cover) : ''))
const paragraphs = computed(() => props.script?.prologue ?? [])
const role = computed(() => props.script?.roles?.find(r => r.id === props.roleId) ?? null)

function finish() {
    open.value = false
    emit('done')
}
</script>

<style scoped>
/* 序章是深底大段閱讀：扮演者暱稱不另外調淡，全部同樣清楚 */
.sm-prologue-line :deep(.opacity-70) { opacity: 1; }
/* 字加一圈淡陰影，背景圖再亮的地方字邊也不會糊進去 */
.sm-prologue-line { text-shadow: 0 1px 3px rgb(0 0 0 / 0.9), 0 0 12px rgb(0 0 0 / 0.6); }
.sm-prologue-line { animation: sm-prologue-in 900ms ease-out both; }
.sm-prologue-cover { animation: sm-prologue-drift 30s ease-in-out infinite alternate; }

@keyframes sm-prologue-in {
    from { opacity: 0; transform: translateY(12px); filter: blur(4px); }
    to { opacity: 1; transform: none; filter: none; }
}
@keyframes sm-prologue-drift {
    from { transform: scale(1.05); }
    to { transform: scale(1.15) translateY(-2%); }
}

.sm-prologue-enter-active, .sm-prologue-leave-active { transition: opacity 600ms ease; }
.sm-prologue-enter-from, .sm-prologue-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
    .sm-prologue-line, .sm-prologue-cover { animation: none; }
}
</style>

<template>
    <!--
      物證內文：依文件種類（clue.kind）換版型，讓玩家一眼看出「這是什麼東西」。
        object    物品／現場（預設）：紙張內文
        report    鑑定報告：抬頭＋雙線＋表格感
        phone     手機紀錄：深色螢幕、一列一筆通話／簡訊，簡訊內容用對話泡泡
        log       紀錄表（借閱、簽到）：抬頭＋格線表格
        note      手寫筆記：橫線紙＋手寫字
        photo     照片：相框＋背面手寫字
        statement 證詞（不是物證）：引號區塊，另外標「證詞」
        map       平面圖：內文＋圖
        memory    想起來的記憶（不是物證，只發給本人）：text 用換行分段
      內容欄位：text（說明）、head（抬頭；手機是螢幕上的日期）、rows（紀錄列 { t, type?, text, quote? }）、hand（手寫字）、image
    -->
    <div :class="['sm-ev', `sm-ev--${kind}`]">
        <!-- 報告 -->
        <template v-if="kind === 'report'">
            <p v-if="clue.head" class="sm-ev-letterhead m-0 mt-2">{{ clue.head }}</p>
            <p class="sm-paper-body m-0 mt-2 text-base leading-relaxed"><SmText :text="clue.text" /></p>
            <p class="sm-paper-tag m-0 mt-3 text-right text-xs text-(--sm-paper-muted)">鑑定人簽章 ＿＿＿＿＿</p>
        </template>

        <!-- 手機 -->
        <template v-else-if="kind === 'phone'">
            <p class="sm-paper-body m-0 mt-2 text-base leading-relaxed"><SmText :text="clue.text" /></p>
            <div v-if="rows.length" class="sm-ev-phone sm-on-dark mt-3">
                <div class="sm-ev-phone-bar" aria-hidden="true"><span>{{ clue.head }}</span><span>●●●</span></div>
                <ul class="m-0 flex list-none flex-col gap-2 p-0">
                    <li v-for="(r, i) in rows" :key="i" class="flex flex-col gap-1.5">
                        <div class="flex items-start gap-2.5">
                            <span :class="['sm-ev-phone-ico', r.type === 'missed' && 'is-missed']" aria-hidden="true">{{ PHONE_ICON[r.type] ?? '•' }}</span>
                            <span class="min-w-0 flex-1 text-base leading-snug"><SmText :text="r.text" /></span>
                            <span class="shrink-0 font-text text-sm tabular-nums opacity-60">{{ r.t }}</span>
                        </div>
                        <p v-if="r.quote" class="sm-ev-bubble m-0 ml-8 text-base leading-relaxed"><SmText :text="r.quote" /></p>
                    </li>
                </ul>
            </div>
        </template>

        <!-- 紀錄表 -->
        <template v-else-if="kind === 'log'">
            <p v-if="clue.head" class="sm-ev-letterhead m-0 mt-2">{{ clue.head }}</p>
            <table v-if="rows.length" class="sm-ev-table mt-2 w-full">
                <tbody>
                    <tr v-for="(r, i) in rows" :key="i">
                        <td class="sm-paper-tag w-16 whitespace-nowrap tabular-nums">{{ r.t }}</td>
                        <td><SmText :text="r.text" /></td>
                    </tr>
                    <tr aria-hidden="true"><td>&nbsp;</td><td></td></tr>
                </tbody>
            </table>
            <p class="sm-paper-body m-0 mt-2 text-base leading-relaxed"><SmText :text="clue.text" /></p>
        </template>

        <!-- 照片 -->
        <template v-else-if="kind === 'photo'">
            <figure class="sm-ev-photo m-0 mt-2">
                <img v-if="clue.image" :src="assetUrl(scriptId, clue.image)" alt="" loading="lazy" class="block w-full" />
                <!-- 沒有圖檔時：舊照片質感的剪影（三個戴學士帽的人） -->
                <svg v-else class="sm-ev-photo-blank block w-full" viewBox="0 0 160 90" aria-hidden="true">
                    <g fill="#3B2C1E" fill-opacity="0.78">
                        <g v-for="(x, i) in [48, 80, 112]" :key="i" :transform="`translate(${x} ${i === 1 ? 30 : 34})`">
                            <circle r="8.5" cy="6" />
                            <path d="M-20 56 C-19 32 -12 22 0 21 C12 22 19 32 20 56Z" />
                            <path d="M-12 -2.5 L0 -8 L12 -2.5 L0 3Z" />
                            <path d="M10 -2 v7" stroke="#3B2C1E" stroke-width="1" />
                        </g>
                    </g>
                    <ellipse cx="152" cy="80" rx="7" ry="4" fill="#7A1E16" fill-opacity="0.45" />
                </svg>
                <figcaption class="sm-paper-body mt-2 text-base leading-relaxed"><SmText :text="clue.text" /></figcaption>
            </figure>
        </template>

        <!-- 證詞 -->
        <template v-else-if="kind === 'statement'">
            <blockquote class="sm-ev-quote sm-paper-body m-0 mt-2 text-base leading-relaxed"><SmText :text="clue.text" /></blockquote>
            <p class="m-0 mt-2 text-sm text-(--sm-paper-muted)">這是口頭證詞，不是物證：說話的人可能記錯，也可能說謊。</p>
        </template>

        <!-- 想起來的記憶 -->
        <template v-else-if="kind === 'memory'">
            <!-- 放最前面用紅字：讀內容之前就要知道這張不必公開 -->
            <p class="m-0 mt-2 text-base font-semibold text-(--sm-mark)">這是想起來的記憶，不是物證：可以不說，也可以說謊。</p>
            <div class="sm-ev-memory mt-3 flex flex-col gap-3">
                <p v-for="(line, i) in memoryLines" :key="i" class="sm-paper-body m-0 text-base leading-relaxed"><SmText :text="line" /></p>
            </div>
        </template>

        <!-- 物品、筆記、平面圖 -->
        <template v-else>
            <img v-if="clue.image" :src="assetUrl(scriptId, clue.image)" alt="" loading="lazy"
                class="mt-3 block w-full rounded-sm shadow-[0_0_0_1px_var(--sm-paper-edge),0_2px_6px_rgb(0_0_0/0.2)]" />
            <p class="sm-paper-body m-0 mt-2 text-base leading-relaxed"><SmText :text="clue.text" /></p>
        </template>

        <!-- 手寫字（筆記本、照片背面） -->
        <p v-if="clue.hand && kind === 'photo'" class="sm-paper-tag m-0 mt-4 text-xs text-(--sm-paper-muted)">照片背面</p>
        <p v-if="clue.hand" :class="['sm-hand m-0', kind === 'photo' ? 'mt-1' : 'mt-3', kind === 'note' && 'sm-hand--lined']"><SmText :text="clue.hand" :nick="false" /></p>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import SmText from '../common/SmText.vue'
import { assetUrl } from '../../data/constants.js'

const props = defineProps({
    clue: { type: Object, required: true },
    scriptId: { type: String, required: true },
})

const PHONE_ICON = { call: '↙', missed: '✕', sms: '✉' }
const kind = computed(() => props.clue.kind ?? 'object')
const rows = computed(() => props.clue.rows ?? [])
const memoryLines = computed(() => String(props.clue.text ?? '').split('\n').filter(Boolean))
</script>

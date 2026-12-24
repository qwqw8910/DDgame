<template>
    <div class="flex flex-col gap-3">
        <table class="w-full table-fixed border-collapse">
            <caption class="sr-only">嫌疑人的動機、時機、手段。點格子切換：存疑、有、排除、清空</caption>
            <colgroup><col /><col v-for="c in BOARD_COLUMNS" :key="c.id" class="w-[3.75rem]" /></colgroup>
            <thead>
                <tr>
                    <th scope="col"><span class="sr-only">嫌疑人</span></th>
                    <th v-for="c in BOARD_COLUMNS" :key="c.id" scope="col" class="pb-1 text-sm font-medium text-ink-muted">{{ c.label }}</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="r in suspects" :key="r.id" class="border-t border-hairline">
                    <th scope="row" class="py-1 pr-1 text-left font-normal">
                        <button type="button" :aria-expanded="r.id === openId" :aria-controls="detailId"
                            :class="['flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-inset border-0 px-1.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-brand', r.id === openId ? 'bg-fill' : 'bg-transparent hover:bg-fill']"
                            @click="openId = openId === r.id ? '' : r.id">
                            <SmPortrait :role-id="r.id" :size="2" />
                            <span class="min-w-0">
                                <span class="block truncate text-base"><SmText :text="r.name" :nick="false" /><span v-if="r.id === view.me?.roleId" class="text-sm text-ink-muted">（你）</span></span>
                                <span v-if="pinned(r.id).length" class="block text-xs text-ink-muted">{{ pinned(r.id).length }} 張線索</span>
                            </span>
                        </button>
                    </th>
                    <td v-for="c in BOARD_COLUMNS" :key="c.id" class="p-0.5">
                        <button type="button" :aria-label="`${r.name}的${c.label}：${board.markOf(r.id, c.id).label}`"
                            :class="['grid h-11 w-full cursor-pointer place-items-center rounded-inset border-0 bg-fill text-lg transition-colors duration-150 hover:bg-hairline focus-visible:outline-2 focus-visible:outline-brand', MARK_CLASS[board.markOf(r.id, c.id).id]]"
                            @click="board.cycle(r.id, c.id)">{{ board.markOf(r.id, c.id).symbol }}</button>
                    </td>
                </tr>
            </tbody>
        </table>
        <p class="m-0 text-sm text-ink-faint">點格子切換：？存疑、✓ 有、✗ 排除</p>

        <!-- 選中的嫌疑人：釘住的線索、一句話 -->
        <section :id="detailId" :aria-label="current ? `${current.name}的線索與筆記` : undefined">
            <p v-if="!current" class="m-0 rounded-inset bg-fill px-3 py-2 text-base text-ink-muted">點名字，可以釘線索、寫下你的想法。</p>
            <div v-else class="flex flex-col gap-2 rounded-inset bg-fill p-3">
                <h3 class="m-0 text-lg font-medium"><SmText :text="current.name" :nick="false" /></h3>
                <ul v-if="pinned(current.id).length" class="m-0 flex list-none flex-col gap-1.5 p-0">
                    <li v-for="c in pinned(current.id)" :key="c.id">
                        <div class="flex items-center gap-1 rounded-inset bg-raised pl-1">
                            <button type="button" :aria-expanded="openClue === c.id"
                                class="min-h-11 min-w-0 flex-1 cursor-pointer border-0 bg-transparent px-2 text-left text-base text-ink focus-visible:outline-2 focus-visible:outline-brand"
                                @click="openClue = openClue === c.id ? '' : c.id">{{ c.title }}</button>
                            <button type="button" :aria-label="`取下「${c.title}」`"
                                class="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
                                @click="board.togglePin(current.id, c.id)"><RoomIcon name="close" /></button>
                        </div>
                        <SmClueCard v-if="openClue === c.id" class="mt-1.5" :clue="c" :script-id="view.script.id" :my-id="myId" :names="view.names ?? {}" :pinnable="false" />
                    </li>
                </ul>
                <SmPinMenu v-if="readable.length" :label="`釘給${current.name}的線索`" @toggle="id => board.togglePin(current.id, id)"
                    :items="readable.map(c => ({ id: c.id, label: c.title, checked: board.isPinned(current.id, c.id) }))">
                    <button type="button" :class="smallBtn + ' self-start bg-raised text-ink hover:bg-hairline'">＋ 釘線索</button>
                </SmPinMenu>
                <p v-else class="m-0 text-sm text-ink-muted">你還沒有看得到內容的線索。</p>
                <textarea :value="board.noteOf(current.id)" rows="2" :aria-label="`對${current.name}的想法`" placeholder="他說了什麼、哪裡對不上……"
                    class="w-full resize-y rounded-inset border border-hairline bg-raised p-2.5 font-text text-base leading-relaxed text-ink outline-none placeholder:text-ink-faint focus-visible:outline-2 focus-visible:outline-brand"
                    @input="e => board.setNote(current.id, e.target.value)" />
            </div>
        </section>
    </div>
</template>

<script setup>
import { computed, inject, ref, useId, watch } from 'vue'
import SmText from '../common/SmText.vue'
import SmPortrait from '../common/SmPortrait.vue'
import SmClueCard from '../clues/SmClueCard.vue'
import SmPinMenu from './SmPinMenu.vue'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import { SM_BOARD, BOARD_COLUMNS } from '../../composables/useSmBoard.js'
import { smallBtn } from '../../data/ui.js'
import { suspectsOf } from '../../data/view.js'

const props = defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
})
const board = inject(SM_BOARD).value
const detailId = useId()

const MARK_CLASS = { '': 'text-ink-faint', maybe: 'text-ink', yes: 'font-bold text-brand-ink', no: 'text-ink-muted' }

const suspects = computed(() => suspectsOf(props.view))
// 一開始不預選任何人，免得看起來像在暗示
const openId = ref('')
const openClue = ref('')
const current = computed(() => suspects.value.find(r => r.id === openId.value) ?? null)
watch(openId, () => { openClue.value = '' })

// 只能釘自己看得到內容的線索
const readable = computed(() => (props.view.clues ?? []).filter(c => c.text))
const pinned = roleId => board.pinsOf(roleId).map(id => readable.value.find(c => c.id === id)).filter(Boolean)
</script>

<!-- 全部修完：總頒獎視窗＋所有成品 -->
<template>
    <div class="min-h-0 flex-1 overflow-y-auto p-4">
        <div class="mx-auto flex max-w-3xl flex-col gap-4">
            <PartyAwards :awards="awards" :name-of="id => view.names[id] ?? '玩家'" title="修圖大獎" @card="$emit('card')" />
            <ul class="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2">
                <li v-for="(topic, i) in pictures.topics.value" :key="i" class="rounded-3xl bg-raised p-3">
                    <SmallPicture :image="i" :pictures="pictures" :ready="ready(i)" />
                    <div class="mt-2 flex items-center gap-3">
                        <img v-if="topic.type === 'photo'" :src="topic.src" alt="原圖" class="size-14 flex-none rounded-xl object-cover" />
                        <p class="m-0 min-w-0 flex-1 text-lg leading-snug font-bold">{{ topic.type === 'photo' ? `${topic.owner || '玩家'}傳的圖片` : topic.word }}</p>
                    </div>
                    <p v-if="i === view.imageIndex && view.titles.length" class="mt-2 mb-0 text-base leading-relaxed">大家取的名字：{{ view.titles.map(t => `《${t.text}》`).join('、') }}</p>
                </li>
            </ul>
            <div class="flex flex-wrap items-center justify-center gap-2 pb-2">
                <button v-if="isHost" type="button" class="ng-btn-primary" @click="$emit('restart')">回大廳再玩一場</button>
                <p v-else class="m-0 text-base font-bold">等房主回大廳…</p>
                <SwitchGameButton class="ng-btn min-h-13!" />
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import PartyAwards from '@/shared/components/PartyAwards.vue'
import SwitchGameButton from '@/shared/components/room/SwitchGameButton.vue'
import SmallPicture from './SmallPicture.vue'
import { AWARDS } from '../../data/constants.js'

const props = defineProps({
    view: { type: Object, required: true },
    pictures: { type: Object, required: true },
    isHost: { type: Boolean, default: false },
})
defineEmits(['restart', 'card'])

const awards = computed(() => (props.view.awards ?? []).map(a => ({ ...AWARDS.find(b => b.id === a.id), playerIds: a.playerIds, desc: `${a.votes} 票` })))
// 筆跡都到齊了才畫（中途進來的人要等補拿）
const ready = i => !props.pictures.missing(i, Object.keys(props.view.allAuthors?.[i] ?? {})).length
</script>

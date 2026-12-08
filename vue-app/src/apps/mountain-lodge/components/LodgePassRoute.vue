<template>
    <!-- 傳牌路線：誰把牌傳給了誰（公開資訊；牌的內容與留了哪張不公開，結算才由回放揭露） -->
    <ol v-if="passLog.length" class="m-0 flex list-none flex-wrap gap-1 p-0 text-xs text-body" aria-label="傳牌路線">
        <li v-for="l in passLog" :key="l.step" class="rounded-full border border-border bg-subtle px-2 py-0.5">
            <span class="text-label">{{ l.step }}.</span> {{ nameOf(l.from) }} → {{ l.to === LODGE_ROOM_ID ? '客房' : nameOf(l.to) }}
        </li>
    </ol>
</template>

<script setup>
import { LODGE_ROOM_ID } from '../data/constants.js'
import { useLodgeContext } from '../composables/useLodgeRoom.js'

const { passLog, nameOf } = useLodgeContext()
</script>

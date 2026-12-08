<!-- 接龍／終局的線索詞：一個詞一顆膠囊，旁邊標誰寫的；沒有詞時退回題目 -->
<template>
    <ul v-if="chips.length" class="m-0 flex list-none flex-wrap justify-center gap-2 p-0">
        <li v-for="w in chips" :key="w.key" class="rounded-inset bg-fill px-3 py-1.5 shadow-[inset_0_0_0_1px_var(--color-hairline)]">
            <b class="font-display text-2xl font-normal text-ink">{{ w.word }}</b>
            <span class="ml-1.5 text-base text-ink-faint">{{ w.authors }}</span>
        </li>
    </ul>
    <p v-else-if="fallbackPrompt" class="m-0 font-display text-3xl text-ink">{{ fallbackPrompt }}</p>
    <p v-if="clueNote" class="m-0 mt-2 text-base text-ink-faint">{{ clueNote }}</p>
</template>

<script setup>
defineProps({
    chips: { type: Array, required: true },
    fallbackPrompt: { type: String, default: null },
    clueNote: { type: String, default: '' },
})
</script>

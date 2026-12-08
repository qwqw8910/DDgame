<template>
    <button v-if="!showNotes" type="button"
        class="fixed bottom-4 right-4 z-50 flex items-center gap-1.5 rounded-full border border-border-glow bg-card-solid px-4 py-2.5 text-heading shadow-lg active:scale-95"
        aria-label="開啟備忘錄" @click="showNotes = true">
        📝 備忘<span v-if="notes" class="inline-block h-2 w-2 rounded-full bg-neon-cyan" aria-hidden="true"></span>
    </button>
    <section v-else class="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md flex-col gap-2 rounded-2xl border border-border-glow bg-card-solid p-3 shadow-2xl animate-slide-up"
        aria-label="我的備忘錄">
        <div class="flex items-center justify-between">
            <label for="lodge-notes" class="text-sm font-semibold text-label">📝 我的備忘（只有你看得到）</label>
            <button type="button" class="header-icon-btn" aria-label="收起備忘錄" @click="showNotes = false">✕</button>
        </div>
        <textarea id="lodge-notes" v-model="notes" rows="6" class="game-input resize-y"
            placeholder="記下誰說他看到什麼、誰傳給誰…"></textarea>
    </section>
</template>

<script setup>
const showNotes = defineModel('open', { type: Boolean })
const notes = defineModel('notes', { type: String })
</script>

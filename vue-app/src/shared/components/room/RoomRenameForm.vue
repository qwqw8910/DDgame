<template>
    <!-- 玩家列表裡改自己的名字：取代自己那一列。Enter 儲存、Esc 取消；錯誤顯示在欄位下方 -->
    <form class="w-full py-1" novalidate aria-label="改名" @submit.prevent="submit" @keydown.esc.stop="onEsc">
        <div class="flex items-center gap-1">
            <input ref="inputRef" v-model="nickname" type="text" :maxlength="rename.maxLength" :readonly="saving"
                aria-label="新的暱稱" autocomplete="nickname" enterkeyhint="done"
                :aria-invalid="error ? 'true' : undefined" :aria-describedby="error ? 'rename-error' : undefined"
                class="h-11 min-w-0 flex-1 rounded-inset border-0 bg-fill px-3 text-base text-ink shadow-[inset_0_0_0_1px_var(--color-hairline)] outline-none placeholder:text-ink-faint focus-visible:shadow-[inset_0_0_0_2px_var(--color-brand)] aria-invalid:shadow-[inset_0_0_0_2px_var(--color-brand)]"
                :placeholder="`最多 ${rename.maxLength} 個字`" @input="error = ''" />
            <button type="submit" :disabled="saving || !rename.connected"
                class="h-11 shrink-0 cursor-pointer rounded-full border-0 bg-brand px-4 text-base font-medium text-on-brand transition-[opacity,scale] duration-150 ease-soft active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none">
                儲存
            </button>
            <button type="button" aria-label="取消改名" title="取消"
                class="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-ink-muted transition-[background-color] duration-150 hover:bg-fill focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                @click="emit('close')">
                <RoomIcon name="close" />
            </button>
        </div>
        <p v-if="error" id="rename-error" class="m-0 mt-1 px-3 text-base text-brand-ink" role="alert">{{ error }}</p>
    </form>
</template>

<script setup>
import { inject, nextTick, onMounted, ref } from 'vue'
import RoomIcon from './RoomIcon.vue'
import { RENAME } from '@/shared/composables/useRename.js'

const emit = defineEmits(['close'])

const rename = inject(RENAME)
const nickname = ref(rename.nickname)
const error = ref('')
const saving = ref(false)
const inputRef = ref(null)

onMounted(() => nextTick(() => inputRef.value?.select()))

async function submit() {
    if (saving.value) return
    saving.value = true
    error.value = await rename.rename(nickname.value)
    saving.value = false
    if (error.value) inputRef.value?.focus()
    else emit('close')
}

// 注音還在選字時，Esc 是取消選字，不是取消改名
function onEsc(e) {
    if (!e.isComposing) emit('close')
}
</script>

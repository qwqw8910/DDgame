<template>
    <!-- 釘選選單：可複選，勾了不會關（一張線索可以釘給好幾個人） -->
    <DropdownMenuRoot :modal="false">
        <DropdownMenuTrigger as-child><slot /></DropdownMenuTrigger>
        <DropdownMenuPortal>
            <DropdownMenuContent :aria-label="label" align="start" :side-offset="6" :collision-padding="12"
                class="z-[60] flex max-h-[min(20rem,var(--reka-dropdown-menu-content-available-height))] max-w-[min(20rem,calc(100vw-24px))] min-w-48 flex-col gap-1 overflow-y-auto rounded-tile bg-raised p-1.5 font-text shadow-[0_8px_30px_rgb(0_0_0/0.45)] ring-1 ring-hairline">
                <DropdownMenuCheckboxItem v-for="it in items" :key="it.id" :model-value="it.checked"
                    class="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-inset px-3 text-base text-ink outline-none data-[highlighted]:bg-fill"
                    @select.prevent="emit('toggle', it.id)">
                    <span class="grid size-5 shrink-0 place-items-center rounded border border-ink-faint text-brand-ink">
                        <RoomIcon v-if="it.checked" name="check" />
                    </span>
                    <span class="min-w-0">{{ it.label }}</span>
                </DropdownMenuCheckboxItem>
            </DropdownMenuContent>
        </DropdownMenuPortal>
    </DropdownMenuRoot>
</template>

<script setup>
import { DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent, DropdownMenuCheckboxItem } from 'reka-ui'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'

defineProps({
    label: { type: String, required: true },
    items: { type: Array, required: true }, // [{ id, label, checked }]
})
const emit = defineEmits(['toggle'])
</script>

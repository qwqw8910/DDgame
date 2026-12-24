<template>
    <!-- 人物表 -->
    <section :class="tile" :aria-labelledby="castId">
        <h3 :id="castId" :class="sectionTitle">人物</h3>
        <ul class="m-0 grid list-none grid-cols-2 gap-2 p-0 max-sm:grid-cols-1">
            <li v-for="s in view.seats" :key="s.playerId" class="flex items-center gap-2 rounded-inset bg-fill px-3 py-2">
                <span v-if="s.bot" class="shrink-0 rounded-full bg-raised px-1.5 text-xs text-ink-muted">電腦</span>
                <span v-else :class="['size-2.5 shrink-0 rounded-full', s.online ? 'bg-success' : 'bg-ink-faint']" :aria-label="s.online ? '在線' : '離線'" />
                <SmPortrait :role-id="s.roleId" :size="2.25" />
                <span class="min-w-0">
                    <span class="block text-base text-ink"><SmText :text="roleName(view, s.roleId)" /></span>
                    <span class="block truncate text-sm text-ink-muted">{{ findRole(view, s.roleId)?.title }}</span>
                </span>
            </li>
        </ul>
        <p v-if="view.gmId" class="m-0 mt-3 text-base text-ink-muted">主持人：{{ view.names?.[view.gmId] }}（不參加遊戲）</p>
    </section>
</template>

<script setup>
import { useId } from 'vue'
import SmText from '../common/SmText.vue'
import SmPortrait from '../common/SmPortrait.vue'
import { tile, sectionTitle } from '../../data/ui.js'
import { findRole, roleName } from '../../data/view.js'

defineProps({ view: { type: Object, required: true } })
const castId = useId()
</script>

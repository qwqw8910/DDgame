<template>
    <!-- 大家的秘密：一人一張，他的秘密＋那天晚上做了什麼（劇本 truth.secrets） -->
    <section :class="tile" :aria-labelledby="titleId">
        <h3 :id="titleId" :class="sectionTitle">大家的秘密</h3>
        <ul class="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2">
            <li v-for="s in view.reveal.truth.secrets" :key="s.role"
                :class="['rounded-inset p-4', isKiller(s.role) ? 'bg-brand-soft shadow-[inset_0_0_0_2px_var(--color-brand)]' : 'bg-fill']">
                <div class="flex items-center gap-3">
                    <SmPortrait :role-id="s.role" :size="3" />
                    <div class="min-w-0 flex-1">
                        <p :class="[storyText, 'm-0 text-xl']"><SmText :text="roleName(view, s.role)" /></p>
                        <p class="m-0 text-sm text-ink-muted">{{ findRole(view, s.role)?.title }}</p>
                    </div>
                    <span v-if="isKiller(s.role)" class="shrink-0 rounded-full bg-brand px-2.5 py-0.5 text-sm font-medium text-on-brand">兇手</span>
                </div>
                <template v-for="part in PARTS" :key="part.key">
                    <p class="m-0 mt-3 text-sm font-semibold text-ink-muted">{{ part.label }}</p>
                    <p :class="[storyText, 'm-0 mt-0.5 text-base']"><SmText :text="s[part.key]" :nick="false" /></p>
                </template>
            </li>
        </ul>
    </section>
</template>

<script setup>
import { useId } from 'vue'
import SmText from '../common/SmText.vue'
import SmPortrait from '../common/SmPortrait.vue'
import { tile, sectionTitle, storyText } from '../../data/ui.js'
import { findRole, roleName } from '../../data/view.js'

const props = defineProps({ view: { type: Object, required: true } })
const titleId = useId()
const PARTS = [{ key: 'secret', label: '秘密' }, { key: 'night', label: '那天晚上' }]
const isKiller = id => id === props.view.reveal.killerRoleId
</script>

<template>
    <div class="flex flex-col gap-3">
        <section :class="tile" :aria-labelledby="mineId">
            <h3 :id="mineId" :class="sectionTitle">我持有、還沒公開的線索</h3>
            <p v-if="!mine.length" class="m-0 text-base text-ink-muted">還沒有。</p>
            <div v-else class="flex flex-col gap-2">
                <SmClueCard v-for="c in mine" :key="c.id" :clue="c" :script-id="v.script.id" :my-id="myId" :names="v.names"
                    :can-search="canSearch" :points="v.me?.points ?? 0"
                    @deep="id => emit('deep', id)" @reveal="id => emit('reveal', id)" />
            </div>
        </section>

        <section :class="tile" :aria-labelledby="pubId">
            <h3 :id="pubId" :class="sectionTitle">桌上的公開線索（{{ shared.length }}）</h3>
            <p v-if="!shared.length" class="m-0 text-base text-ink-muted">還沒有公開的線索。</p>
            <div v-else class="flex flex-col gap-2">
                <SmClueCard v-for="c in shared" :key="c.id" :clue="c" :script-id="v.script.id" :my-id="myId" :names="v.names"
                    :can-search="canSearch" :points="v.me?.points ?? 0" @deep="id => emit('deep', id)" />
            </div>
        </section>

        <section v-if="takenByOthers.length" :class="tile" :aria-labelledby="takenId">
            <h3 :id="takenId" :class="sectionTitle">別人手上的線索</h3>
            <ul class="m-0 flex list-none flex-col gap-1 p-0">
                <li v-for="c in takenByOthers" :key="c.id" class="text-base text-ink-muted">
                    「{{ c.title }}」在 {{ v.names?.[c.owner] ?? '某人' }} 手上
                </li>
            </ul>
        </section>
    </div>
</template>

<script setup>
import { computed, useId } from 'vue'
import SmClueCard from './SmClueCard.vue'
import { tile, sectionTitle } from '../data/ui.js'

const props = defineProps({
    view: { type: Object, required: true },
    myId: { type: String, default: '' },
})
const emit = defineEmits(['deep', 'reveal'])

const mineId = useId(); const pubId = useId(); const takenId = useId()
const v = computed(() => props.view)
const clues = computed(() => v.value.clues ?? [])
const canSearch = computed(() => !!v.value.me && v.value.phase === 'act' && v.value.step === 'search')
// 新的在前
const mine = computed(() => clues.value.filter(c => c.text && !c.public && c.owner === props.myId).reverse())
const shared = computed(() => clues.value.filter(c => c.text && c.public).reverse())
const takenByOthers = computed(() => clues.value.filter(c => c.taken))
</script>

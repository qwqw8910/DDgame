// 月夜村莊 — 倒數（以伺服器時間校正）與入夜前緩衝。view / phase 是 computed。
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'

export function useWwClock({ view, phase }) {
    const now = ref(Date.now())
    let skew = 0
    let _tick = null
    watch(() => view.value?.serverNow, (sn) => { if (sn) skew = sn - Date.now() }, { immediate: true })
    // 入夜前的緩衝倒數（night.startsAt 之前）：所有人看到同樣的「請準備關麥」，期間不能行動
    const inPrelude = computed(() => phase.value === 'night' && !!view.value?.night?.startsAt && view.value.night.startsAt > now.value + skew)
    // 取整到秒：Vue 的 computed 值沒變就不通知，所以整頁只會每秒重繪一次（不是每 250ms）
    const remaining = computed(() => {
        const target = inPrelude.value ? view.value.night.startsAt : view.value?.endsAt
        return target ? Math.ceil((target - (now.value + skew)) / 1000) : 0
    })

    onMounted(() => { _tick = setInterval(() => { now.value = Date.now() }, 250) })
    onUnmounted(() => clearInterval(_tick))

    return { inPrelude, remaining }
}

// 劇本殺 — 結局短片的播放器：目前第幾個鏡頭、鏡頭內播到哪、暫停與跳段
//   所有演出都跟著 cue（出現到第幾句字幕）走，暫停時不會有東西自己往前跑
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { shotTiming } from '../data/film.js'

const MAX_FRAME_MS = 100 // 畫面卡住時一格最多前進多少，免得字幕被跳過

/**
 * @param {object[]} shots  劇本的 truth.film
 * @param {object} [opts]
 * @param {boolean} [opts.still] 減少動態效果：不自動播，每個鏡頭直接停在最後的樣子
 */
export function useFilmPlayer(shots, { still = false } = {}) {
    const idx = ref(0)
    const elapsed = ref(0)
    const playing = ref(false)
    const run = ref(0) // 每次進入鏡頭加一：重播同一個鏡頭時畫面也要重來

    const shot = computed(() => shots[idx.value])
    const timing = computed(() => shotTiming(shot.value))
    const cue = computed(() => timing.value.cues.filter(at => elapsed.value >= at).length)
    const isLast = computed(() => idx.value >= shots.length - 1)
    const ended = computed(() => isLast.value && elapsed.value >= timing.value.total)

    let raf = 0
    let last = 0
    function frame(now) {
        elapsed.value = Math.min(timing.value.total, elapsed.value + Math.min(MAX_FRAME_MS, now - last))
        last = now
        if (ended.value) { playing.value = false; return }
        if (elapsed.value >= timing.value.total) enter(idx.value + 1)
        raf = requestAnimationFrame(frame)
    }
    function enter(i) {
        idx.value = Math.max(0, Math.min(shots.length - 1, i))
        elapsed.value = still ? timing.value.total : 0
        run.value++
    }
    function play() {
        if (still || playing.value || ended.value) return
        playing.value = true
        last = performance.now()
        raf = requestAnimationFrame(frame)
    }
    function pause() {
        playing.value = false
        cancelAnimationFrame(raf)
    }
    // 手動跳段一律接著播：鏡頭開頭人物和字幕都還沒出現，停在那裡只會看到空畫面
    const go = (i) => { enter(i); play() }
    const replay = () => { enter(0); play() }

    // 切到別的分頁、手機鎖屏時停下來，回來再自己按播放
    const onHidden = () => { if (document.hidden) pause() }
    onMounted(() => {
        document.addEventListener('visibilitychange', onHidden)
        replay()
    })
    onUnmounted(() => {
        document.removeEventListener('visibilitychange', onHidden)
        pause()
    })

    return { idx, elapsed, playing, run, shot, timing, cue, isLast, ended, play, pause, go, replay }
}

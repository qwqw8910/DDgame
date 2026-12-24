// 全畫面特效：判定卡（鼓聲倒數 → 答對/答錯）、階段橫幅、彩帶與紅暈
import { ref, watch, onUnmounted } from 'vue'
import { PHASE_KICKER, phaseTitle, phaseCueKey } from '../data/phases.js'

const FLASH_GAP_MS = 250
const FLASH_PHASES = ['round1', 'round2', 'finished']

/**
 * @param {object} ctx
 * @param {object} ctx.game  useCharacterStorm()
 * @param {object} ctx.sfx   useCharacterStormSfx()
 * @param {(status: string) => string} ctx.describePhase  橫幅的說明文字
 */
export function useCsEffects({ game, sfx, describePhase }) {
    const { state, roomState } = game
    const { playSfx, haptic } = sfx

    // ── 判定卡 ────────────────────────────────────────────────────
    const resultCard = ref({ show: false, phase: 'countdown', countdownNum: 3, correct: false, answer: '', a: null, b: null, isFinal: false })
    const confettiKey = ref(0)
    const vignetteKey = ref(0)
    let resultCardTimer = null
    let fxTimer = null

    function showResultCard({ correct, answer, a, b, isFinal }) {
        // 鼓聲倒數（3→2→1 各 450ms）營造期待感 → 揭曉（答對 2s / 答錯 1.6s）→ 收起
        clearTimeout(resultCardTimer)
        resultCard.value = {
            show: true, phase: 'countdown', countdownNum: 3,
            correct, answer, a, b: b ?? null, isFinal: isFinal ?? false,
        }
        playSfx('drum')
        const tick = () => {
            if (resultCard.value.countdownNum > 1) {
                resultCard.value.countdownNum--
                playSfx('drum')
                resultCardTimer = setTimeout(tick, 450)
            } else {
                resultCard.value.phase = 'reveal'
                playResultFx(correct)
                resultCardTimer = setTimeout(() => { resultCard.value.show = false }, correct ? 2000 : 1600)
            }
        }
        resultCardTimer = setTimeout(tick, 450)
    }

    function playResultFx(correct) {
        clearTimeout(fxTimer)
        playSfx(correct ? 'correct' : 'wrong')
        haptic(correct ? [30, 40, 60] : [80, 50, 80])
        const key = correct ? confettiKey : vignetteKey
        key.value = Date.now()
        fxTimer = setTimeout(() => { key.value = 0 }, correct ? 3600 : 1000)
    }
    game.onGuessResult(showResultCard)

    // ── 階段橫幅 ──────────────────────────────────────────────────
    const phaseFlash = ref({ show: false, title: '', desc: '', kicker: '', variant: '' })
    let flashTimer = null
    let flashRaf = 0
    let pendingFlash = null

    function showPhaseFlash(status) {
        clearTimeout(flashTimer)
        cancelAnimationFrame(flashRaf)
        // 等階段切換的重新渲染／聚焦先畫完（兩個 frame），橫幅動畫才開始，避免第一幀就卡住
        flashRaf = requestAnimationFrame(() => {
            flashRaf = requestAnimationFrame(() => {
                phaseFlash.value = {
                    show: true, title: phaseTitle(status), desc: describePhase(status),
                    kicker: PHASE_KICKER[status], variant: status,
                }
                flashTimer = setTimeout(() => { phaseFlash.value.show = false }, 1700)
            })
        })
    }

    watch(() => state.status, (status, prev) => {
        if (!prev || prev === status) return
        triggerPhaseCue(status)
        if (!FLASH_PHASES.includes(status)) return
        // 判定卡還在畫面上時，橫幅先排隊，避免兩個動畫疊在一起
        if (resultCard.value.show) pendingFlash = status
        else showPhaseFlash(status)
    })
    // 判定卡收起後，補播排隊中的橫幅（若已不在該階段就略過）
    watch(() => resultCard.value.show, (shown) => {
        if (shown || !pendingFlash) return
        const status = pendingFlash
        pendingFlash = null
        setTimeout(() => { if (state.status === status) showPhaseFlash(status) }, FLASH_GAP_MS)
    })

    // 所有階段切換都會發出事件，音效管理器可監聽 character-storm:phase-cue
    function triggerPhaseCue(status) {
        const cue = phaseCueKey(status)
        if (!cue) return
        window.dispatchEvent(new CustomEvent('character-storm:phase-cue', {
            detail: { cue, status, roomId: roomState.roomId, at: Date.now() },
        }))
    }

    onUnmounted(() => {
        cancelAnimationFrame(flashRaf)
        clearTimeout(flashTimer)
        clearTimeout(resultCardTimer)
        clearTimeout(fxTimer)
        pendingFlash = null
    })

    return { resultCard, confettiKey, vignetteKey, phaseFlash }
}

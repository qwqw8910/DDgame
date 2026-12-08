// ================================================================
//  月夜村莊 — 階段提示：環境音、音效、日夜眼皮轉場、階段橫幅、輪到我時的畫面閃爍與瀏覽器通知
//  夜晚每一步的音效與轉場對所有人一致（只依階段觸發），不會洩漏誰有能力。
//  參數都是 computed / getter；回傳給模板用的 lidKey、lidText、banner、edgeFlash。
// ================================================================
import { ref, watch, onBeforeUnmount, onUnmounted } from 'vue'

export function useWwPhaseCues({ phase, view, me, myId, iWon, isNight, remaining, inPrelude, canVote, isSpeaker, sound, notify }) {
  const { play, setAmbient, stopAll } = sound
  const lidKey = ref(0)
  const lidText = ref('')
  const edgeFlash = ref(false)
  const banner = ref(null)
  let _bannerKey = 0
  let _flashTimer = null

  // 階段 → 環境音與音效
  watch(phase, (p, old) => {
    setAmbient(p === 'dealing' || p === 'night' ? 'night' : p === 'lobby' || p === 'finished' ? null : 'day')
    if (p === 'dealing') play('flip')
    else if (p === 'night') play('night')
    else if (p === 'dawn') play('dawn')
    else if (p === 'vote' && old !== 'vote') play('vote')
    else if (p === 'exile') play('exile')
    else if (p === 'finished') play(!me.value || iWon.value ? 'win' : 'lose')
  }, { immediate: true })

  // 日夜交替：眼皮轉場（開局發牌、結算、回大廳不播）
  watch(isNight, (n) => {
    if (phase.value === 'lobby' || phase.value === 'dealing' || phase.value === 'finished') return
    lidText.value = n ? '天黑請閉眼' : '天亮了'
    lidKey.value += 1
  })

  // 階段橫幅：天黑 / 天亮 / 投票（剛進房或重連不播）。有眼皮轉場時等眼睛睜開再浮現
  watch(phase, (p, old) => {
    if (p === 'lobby' || p === 'finished') { banner.value = null; return }
    if (!old || old === 'lobby') return
    const round = view.value?.round
    const next = p === 'night' ? { icon: '🌙', text: `第 ${round} 夜`, delay: old === 'dealing' ? 0 : 1400 }
      : p === 'dawn' ? { icon: '☀️', text: `第 ${round} 天`, delay: 1400 }
        : p === 'vote' ? { icon: '🗳️', text: '開始投票', delay: 0 }
          : null
    banner.value = next && { ...next, key: ++_bannerKey }
  })

  // 倒數最後 5 秒：滴答聲（所有人同步，不分角色）
  watch(remaining, (n) => {
    if (inPrelude.value) { if (n >= 1) play('count'); return } // 入夜緩衝：3-2-1 短音
    if (n >= 1 && n <= 5 && view.value?.endsAt && phase.value !== 'lobby' && phase.value !== 'finished') play('tick')
  })

  // 輪流發言換人 = 「過麥」：全員聽到交棒音；輪到我時畫面邊緣閃一下，並（選配）跳出瀏覽器通知
  function flashEdge() {
    edgeFlash.value = true
    clearTimeout(_flashTimer)
    _flashTimer = setTimeout(() => { edgeFlash.value = false }, 2400)
  }
  watch(() => ((phase.value === 'speak' || phase.value === 'pk') && view.value?.speak ? `${phase.value}|${view.value.speak.idx}` : ''), (k, old) => {
    if (!k) return
    const sameStage = !!old && old.split('|')[0] === k.split('|')[0]
    if (sameStage) play('pass')
    if (isSpeaker(myId.value)) {
      setTimeout(() => play(me.value?.mission ? 'prank' : 'turn'), sameStage ? 260 : 0)
      flashEdge()
      notify('輪到你發言了', '回到月夜村莊，開口說話吧')
    }
  })

  // 其他「輪到我」的時刻：只在分頁不在前景時才會真的跳通知
  watch(phase, (p) => {
    if (p === 'vote' && canVote.value) notify('開始投票了', '回到月夜村莊投票')
    else if (p === 'lastwords' && view.value?.actorId === myId.value) notify('輪到你留遺言', '回到月夜村莊')
    else if (p === 'hunter' && view.value?.actorId === myId.value) notify('輪到你開槍', '回到月夜村莊決定')
  })

  // 有人被獵人帶走
  watch(() => (view.value?.seats ?? []).filter(s => s.cause === 'shot').length, (n, old) => { if (n > (old ?? 0)) play('shot') })

  onBeforeUnmount(stopAll)
  onUnmounted(() => clearTimeout(_flashTimer))

  return { lidKey, lidText, banner, edgeFlash }
}

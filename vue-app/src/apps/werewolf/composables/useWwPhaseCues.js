// ================================================================
//  月夜村莊 — 階段提示：環境音、音效、日夜眼皮轉場、階段橫幅、輪到我時的畫面閃爍與瀏覽器通知
//  夜晚每一步的音效與轉場對所有人一致（只依階段觸發），不會洩漏誰有能力。
//  每個橫幅同時由「法官語音」念出（voice，選配；全員念同一句，不含私密資訊）。
//  參數都是 computed / getter；回傳給模板用的 lidKey、lidText、banner、edgeFlash。
// ================================================================
import { ref, watch, onBeforeUnmount, onUnmounted } from 'vue'
import { NIGHT_STEPS } from '../data/constants.js'

export function useWwPhaseCues({ phase, view, me, myId, iWon, isNight, remaining, inPrelude, canVote, isSpeaker, sound, notify, voice }) {
  const { play, setAmbient, stopAll } = sound
  const lidKey = ref(0)
  const lidText = ref('')
  const edgeFlash = ref(false)
  const banner = ref(null)
  let _bannerKey = 0
  let _flashTimer = null
  let _sayTimer = null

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
  // 每個階段一開始都有大字說明「現在是什麼狀況」（全員同一句，不含私密資訊）
  const seatName = (id) => { const s = (view.value?.seats ?? []).find(x => x.id === id); return s ? `${s.seatNo} 號 ${s.nickname}` : '' }
  function showBanner(next) {
    banner.value = next && { dur: 3600, delay: 0, ...next, key: ++_bannerKey }
    // 法官語音：和橫幅同時出現（有眼皮轉場就等眼睛睜開）。say 欄位是要念的台詞，沒有就念大字
    clearTimeout(_sayTimer)
    if (!next || !voice) return
    const line = (next.say ?? next.text).replace(/・/g, '，')
    _sayTimer = setTimeout(() => voice.say(line), next.delay ?? 0)
  }
  watch(phase, (p, old) => {
    if (p === 'lobby' || p === 'finished') { showBanner(null); return }
    if (!old || old === 'lobby') {
      // 開局發牌要提示；剛進房或重連不播
      if (p === 'dealing' && old === 'lobby') showBanner({ icon: '🃏', text: '發牌', sub: '請看你的身分牌，確認後按「我知道了」' })
      return
    }
    const v = view.value
    const round = v?.round
    const lid = old === 'dealing' ? 0 : 1400 // 有眼皮轉場時等眼睛睜開
    const names = (ids) => (ids ?? []).map(seatName).filter(Boolean).join('、')
    const deaths = names(v?.dawn?.deaths?.map(d => d.id))
    const exiled = v?.lastVote?.exiledId ? seatName(v.lastVote.exiledId) : ''
    showBanner({
      dealing: { icon: '🃏', text: '發牌', sub: '請看你的身分牌，確認後按「我知道了」' },
      night: { icon: '🌙', text: `第 ${round} 夜・天黑請閉眼`, sub: '請關閉麥克風，依序喚醒各角色，等天亮', delay: lid },
      dawn: { icon: '☀️', text: `第 ${round} 天・天亮了`, sub: '請大家睜眼，主持人公布昨夜結果', delay: 1400, say: `天亮了，${deaths ? `昨晚 ${deaths} 出局` : '昨晚是平安夜'}` },
      lastwords: { icon: '🕯️', text: '遺言時間', sub: `${seatName(v?.actorId)} 正在留遺言，其他人請安靜聆聽`, say: `請 ${seatName(v?.actorId)} 留遺言` },
      hunter: { icon: '🔫', text: '獵人開槍', sub: `${seatName(v?.actorId)} 決定要不要帶走一個人`, say: '獵人請決定要不要開槍' },
      speak: { icon: '🎤', text: '輪流發言', sub: '依座位順序發言，輪到你時會有提示，沒輪到請關麥', say: '請依座位順序發言' },
      pk: { icon: '⚔️', text: 'PK 發言', sub: '平票的人再發言一次，之後重新投票', say: `平票，請 ${names(v?.lastVote?.pkIds) || '平票的人'} 再發言一次` },
      vote: { icon: '🗳️', text: '開始投票', sub: '點座位投給你認為是狼人的人，時間到會自動結算', say: '請開始投票' },
      exile: { icon: '🚪', text: '放逐結果', sub: '看看誰被大家投出去了', say: exiled ? `${exiled} 被放逐` : (v?.lastVote?.tie ? '平票，沒有人被放逐' : '沒有人被放逐') },
    }[p] ?? null)
  })

  // 夜晚每個回合（守衛 / 狼人 / 女巫 / 預言家）開始時，大字說明現在輪到誰（不論你有沒有該角色，大家看到一樣的）
  // 法官語音照實體桌遊的念法：同一夜換角色時先請上一位閉眼，再請下一位睜眼
  watch(() => (phase.value === 'night' && !inPrelude.value && view.value?.night?.step ? `${view.value.round}|${view.value.night.step}` : ''), (k, old) => {
    if (!k) return
    const info = NIGHT_STEPS[view.value.night.step]
    if (!info) return
    play(`step_${view.value.night.step}`) // 回合開場音：全員同步、與行動無關
    const [oldRound, oldStep] = (old ?? '').split('|')
    const prev = oldRound === k.split('|')[0] ? NIGHT_STEPS[oldStep] : null
    showBanner({ icon: '🌙', text: `${info.name}請睜眼`, sub: `${info.name}${info.doing}，其他人請繼續閉眼、保持安靜`, dur: 3000, say: `${prev ? `${prev.name}請閉眼，` : ''}${info.name}請睜眼` })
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

  onBeforeUnmount(() => { stopAll(); voice?.stop() })
  onUnmounted(() => { clearTimeout(_flashTimer); clearTimeout(_sayTimer) })

  return { lidKey, lidText, banner, edgeFlash }
}

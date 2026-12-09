// ================================================================
//  甜點守衛戰 — 快捷鍵處理（按鍵表見 useGemTdKeys.js 的 KEY_HELP）
//  每個按鍵只在對應按鈕看得到、按得下去時才動作，條件跟 GemPanel 一致。
//  純搬移自 GemTdRoomPage；新增：暫停中只有 P（繼續）有效。
//  重複購買由 useGemTd 的 pending 擋掉（同一個動作回覆前不能再送）。
// ================================================================
import { nextSpeed } from '../data/gems.js'

const DIGITS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3, Numpad5: 4 }

/**
 * @param {object} ctx  頁面狀態與動作（refs 保持 ref，這裡用 .value 讀）
 */
export function useGemHotkeys(ctx) {
  const {
    view, catalog, myId, mine, isSolo, isCoop, isWide, isLg, isPhone, builderMode, relayCodexLeft, inGame,
    selection, layout, isHost, myJob, boardRef, guide, actions,
  } = ctx
  const { selectedId, swapFrom, combinePick, clearSelection, onSelectSlot, onTower, cancelCombinePick } = selection
  // layout：頁面的版面開關 { relayTab, relayPanelTab, phoneTab, showRecipes, playersOpen }（都是 ref）
  const { relayTab, relayPanelTab, phoneTab, showRecipes, playersOpen, menuOpen } = layout

  function freshRows() {
    const me = view.value?.me
    return (me?.fresh ?? []).map(f => ({ ...f, tower: me.towers.find(t => t.id === f.id) })).filter(f => f.tower)
  }

  function handleKey(code, e) {
    const v = view.value
    if (v.paused && code !== 'KeyP') return false // 暫停中：除了 P（繼續）全部無效
    const me = v.me
    const cat = catalog()
    const building = v.phase === 'build' && mine.value && me && !me.out
    const selected = v.towers.find(t => t.id === selectedId.value)

    if (code in DIGITS) {
      if (!building) return false
      const i = DIGITS[code]
      if (me.pending.length) {
        // 五格位置固定（放下的格子留著顯示「已放」），按鍵對應格子位置
        const g = me.pending.find(p => p.slot === i)
        if (g) onSelectSlot(g.slot)
        return true
      }
      if (me.choosing) {
        const f = freshRows()[i]
        if (f) onTower(f.tower)
        return true
      }
      return false
    }

    switch (code) {
    case 'KeyK':
    case 'KeyM': {
      if (!building || !me.choosing) return false
      const f = freshRows().find(r => r.id === selectedId.value)
      if (!f) return false
      if (code === 'KeyK') actions.keep(f.id)
      else if (f.mergeGain) actions.merge(f.id)
      else return false
      clearSelection()
      return true
    }
    case 'KeyR':
      if (!building || !me.resolved || me.ready) return false
      actions.ready()
      return true
    case 'KeyZ':
      if (!building || !me.canUndo) return false
      actions.undo()
      clearSelection()
      return true
    case 'KeyU': {
      if (!building) return false
      const cost = cat.qualityCosts[me.quality - 1]
      if (cost && me.gold >= cost) actions.upgradeQuality()
      return true
    }
    case 'KeyD':
      if (!building || !me.canReroll) return false
      if (me.gold >= me.rerollCost) actions.reroll()
      return true
    case 'KeyS':
      if (swapFrom.value) { swapFrom.value = null; return true }
      if (!building || !selected || selected.kind === 'stone' || selected.fresh || (selected.owner && selected.owner !== myId.value)) return false
      if (me.gold >= cat.swapCost) swapFrom.value = selected.id
      return true
    case 'Delete':
    case 'Backspace':
      if (!building || selected?.kind !== 'stone' || swapFrom.value || (!builderMode.value && selected.owner && selected.owner !== myId.value)) return false
      if (builderMode.value) actions.demolishTower(selected.id)
      else actions.removeStone(selected.id)
      clearSelection()
      return true
    case 'KeyB':
      if (relayCodexLeft.value) return false // 合成表一直開在左欄
      if (inGame.value && relayPanelTab.value) { relayTab.value = relayPanelTab.value === 'codex' ? 'build' : 'codex'; return true }
      if (!inGame.value || isWide.value) return false
      if (isPhone.value) phoneTab.value = phoneTab.value === 'recipes' ? 'place' : 'recipes'
      else showRecipes.value = !showRecipes.value
      return true
    case 'KeyC': // 合作迷宮：鏡頭回到我的建造者；Shift＋C 切換持續跟隨
      if (!builderMode.value || v.relay) return false
      boardRef.value?.focusMine?.(e.shiftKey)
      return true
    case 'KeyV': {
      const ids = v.playerIds ?? []
      if (ids.length < 2 || isCoop.value) return false
      actions.watch(ids[(ids.indexOf(v.watching) + 1) % ids.length])
      return true
    }
    case 'KeyF':
      // 環形接力：F 是整圈視角（倍速用標題列的按鈕）
      if (v.relay) { boardRef.value?.fit?.(); return true }
      if (!isHost.value) return false
      actions.setSpeed(nextSpeed(v.speed))
      return true
    case 'KeyQ':
    case 'KeyW': {
      if (v.phase !== 'wave' || v.relay || !mine.value || me?.out) return false
      actions.castSkill(code === 'KeyQ' ? 'freeze' : 'stun')
      return true
    }
    case 'KeyP':
      if (!isSolo.value || (v.phase !== 'build' && v.phase !== 'wave')) return false
      actions.setPaused(!v.paused)
      return true
    case 'Tab': {
      // 環形接力（電腦版）：開關左側的玩家列；窄螢幕沒有抽屜，維持依序切換區域
      if (!v.relay) return false
      if (isLg.value) { playersOpen.value = !playersOpen.value; return true }
      const ids = v.playerIds ?? []
      if (ids.length < 2) return false
      actions.watch(ids[(ids.indexOf(v.watching) + (e.shiftKey ? ids.length - 1 : 1)) % ids.length])
      return true
    }
    case 'KeyH':
      guide.open()
      return true
    case 'Escape':
      if (menuOpen.value) { menuOpen.value = false; return true }
      if (playersOpen.value) { playersOpen.value = false; return true }
      if (showRecipes.value) { showRecipes.value = false; return true }
      if (combinePick.value) { cancelCombinePick(); return true }
      if (myJob.value) { actions.cancelMyJob(); return true }
      if (swapFrom.value || selectedId.value !== null) { clearSelection(); return true }
      return false
    default:
      return false
    }
  }

  return { handleKey }
}

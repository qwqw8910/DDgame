// ================================================================
//  擺盤模式 — 一局的主迴圈與流程（開局、暫停、選卡、結算）
//  規則在 server/gem-td/plates（@gt-plates），固定 1/60 秒一步；這裡負責推進時間，
//  再把狀態抄成 view 給介面用。S 本身不做成響應式：每秒改幾千次，介面只需要幾個數字。
// ================================================================
import { reactive, ref, shallowRef, onUnmounted } from 'vue'
import * as G from '@gt-plates/index.mjs'
import { createFx } from '../components/plates/platesFx.js'
import { createBoard } from '../components/plates/platesBoard.js'
import { loadSave, writeSave, todayKey, dailySeed } from '../data/plates.js'
import { usePlatesSfx } from './usePlatesSfx.js'
import { usePlatesFeel } from './usePlatesFeel.js'

const STEP = 1 / 60
const DRAG_SLOWDOWN = 0.35 // 拖著盤子時放慢，不用手忙腳亂

export function usePlatesGame() {
  const save = reactive(loadSave()), persist = () => writeSave(save)
  const fx = createFx(), sfx = usePlatesSfx()
  const feel = usePlatesFeel({ fx, sfx, save, persist })
  const dialog = ref('start') // null | start | offer | pause | result；有彈窗時遊戲停住
  const today = ref(todayKey())
  const result = shallowRef(null), offer = shallowRef([])
  const plates = shallowRef([]), cards = shallowRef([]) // cards：[食譜卡 id, 張數]
  const deal = ref(0) // 每發一次盤子加一，讓盤子重播進場動畫
  const geo = reactive({ cell: 48, strip: 0, left: 0, tall: true })
  const view = reactive({
    map: save.map, lives: G.LIVES, wave: 0, endless: false, toWave: 1, coins: 0, score: 0, combo: 0, speed: 1,
    rerollCost: G.rerollCost(0), canPlace: true, skillPct: 0, skillLeft: G.SKILL_NEED, skillFull: false, skillReady: false,
  })
  let S = null, board = null, stage = null, observer = null
  let offerWaiting = false // 升級了，等手上的盤子放下再跳出選卡
  let running = false, daily = false, now = 0, last = 0, acc = 0, raf = 0, resultTimer = 0
  let held = () => null, picked = () => null // 由 usePlatesInput 接上：手上的盤子、點選中的塔
  let onStop = () => {} // 遊戲停住時放下手上的盤子

  // ── 開局 ───────────────────────────────────────────────
  function newGame(options) {
    S = G.create({ map: save.map, wide: stage.clientWidth > stage.clientHeight, ...options }) // 桌面方向：開局時依畫面決定
    board.setMap(S.map)
    resize()
    view.map = S.map.id
    refreshPlates()
    refreshCards()
    sync()
  }
  function begin(isDaily) {
    clearTimeout(resultTimer)
    offerWaiting = false
    today.value = todayKey()
    daily = isDaily
    feel.resetFeel()
    // 今日挑戰：固定中桌，盤子與卡池大家都一樣
    newGame(isDaily
      ? { seed: dailySeed(today.value), map: G.DEFAULT_MAP, unlocked: G.UNLOCKS.length, fair: true }
      : { seed: Math.floor(Math.random() * 2 ** 31), unlocked: save.unlocked })
    deal.value++
    resume()
  }
  function chooseMap(id) { save.map = id; persist(); newGame({ seed: 1 }) }
  function resize() { if (S && stage) Object.assign(geo, board.fit(stage.clientWidth, stage.clientHeight)) }

  // ── 流程 ───────────────────────────────────────────────
  function resume() { dialog.value = null; running = true; acc = 0 }
  function halt(name) { running = false; onStop(); dialog.value = name }
  function pause() { if (running) halt('pause') }
  function toTitle() { running = false; onStop(); feel.hideTip(); today.value = todayKey(); dialog.value = 'start' }
  function playOn() { if (G.goEndless(S)) resume() }
  function choose(id) {
    if (!G.takeCard(S, id)) return
    refreshCards(); refreshPlates(); sfx.play('coin'); resume()
  }
  function finish() {
    const { id } = S.map, best = save.bests[id] ?? 0
    running = false
    onStop()
    save.bests[id] = Math.max(best, S.score)
    if (daily) save.daily = { [today.value]: Math.max(save.daily[today.value] ?? 0, S.score) }
    let unlock = null
    if (!S.endless) { // 無盡是同一局的延續，不重複計算
      save.runs++
      unlock = G.UNLOCKS[save.unlocked] ?? null
      if (unlock) save.unlocked++
    }
    persist()
    const mvp = [...S.towers].sort((a, b) => b.dealt - a.dealt)[0]
    result.value = {
      win: S.over === 'win', endless: S.endless, wave: S.wave, score: S.score, record: S.score > best, best: save.bests[id],
      combo: S.bestCombo, merges: S.stats.merges, killer: S.stats.killer, unlock, daily,
      mvp: mvp ? (mvp.level === G.EVOLVED ? G.KINDS[mvp.kind].evoName : G.KINDS[mvp.kind].name) : '－',
    }
    resultTimer = setTimeout(() => { dialog.value = 'result' }, result.value.win ? 900 : 700)
  }

  // ── 玩家的動作（拖放在 usePlatesInput）─────────────────
  function reroll() { if (G.reroll(S)) { onStop(); refreshPlates(); deal.value++; sfx.play('coin') } else sfx.play('no') }
  function snack() { if (G.snack(S, 0)) { onStop(); sfx.play('coin') } }
  function skill() { if (!G.skill(S)) sfx.play('no') }
  function cycleSpeed() { view.speed = view.speed % 3 + 1 }

  // ── 把狀態抄給介面 ─────────────────────────────────────
  function refreshPlates() {
    plates.value = S.plates.map(p => ({ kind: p.kind, level: p.level, cells: p.cells, own: S.towers.some(t => t.kind === p.kind) }))
  }
  function refreshCards() { cards.value = Object.entries(S.cards) }
  function sync() {
    view.lives = S.lives; view.wave = S.wave; view.endless = S.endless; view.toWave = S.toWave
    view.coins = Math.floor(S.coins); view.score = S.score; view.combo = S.combo
    view.rerollCost = G.rerollCost(S.rerolls); view.canPlace = G.canPlace(S)
    view.skillPct = Math.floor((S.charge / G.SKILL_NEED) * 100)
    view.skillLeft = Math.ceil((G.SKILL_NEED - S.charge) * S.map.mobs)
    view.skillFull = S.charge >= G.SKILL_NEED
    view.skillReady = view.skillFull && S.mobs.length > 0
  }
  const REACT = {
    deal() { refreshPlates(); deal.value++ },
    wave() { refreshPlates(); deal.value++ },
    merge: refreshPlates, place: refreshPlates,
    offer() { offerWaiting = true },
    over: finish,
  }
  function openOffer() {
    offerWaiting = false
    offer.value = S.offer.map(describeCard)
    halt('offer')
  }
  // 選卡畫面要的資訊：第幾張、能不能讓場上的塔變身
  function describeCard(id) {
    const { kind } = G.CARDS[id], owned = S.cards[id] ?? 0, opens = !!kind && !owned
    return { id, nth: owned + 1, evolves: opens ? kind : null, now: opens && S.towers.some(t => t.kind === kind && t.level === G.MAX_LEVEL) }
  }

  function frame(t) {
    raf = requestAnimationFrame(frame)
    const real = Math.min(0.05, (t - last) / 1000)
    last = t; now += real
    const dt = fx.tick(real), hand = held()
    if (running) {
      acc += dt * view.speed * (hand && !hand.sticky && S.mobs.length ? DRAG_SLOWDOWN : 1)
      while (acc >= STEP) { acc -= STEP; G.step(S, STEP); if (S.offer || S.over) { acc = 0; break } }
    }
    for (const e of S.events.splice(0)) { feel.feel(S, e, now); REACT[e.e]?.(e) }
    if (offerWaiting && !dialog.value && (!held() || held().sticky)) openOffer()
    if (hand && hand.x > -9) hand.res = G.check(S, hand.plate, hand.x, hand.y)
    sync()
    board.draw(S, now, held(), hand ? null : picked())
  }
  /** 頁面掛載後呼叫；input = usePlatesInput 提供的 { held, picked, drop } */
  function mount(canvasEl, stageEl, input) {
    stage = stageEl
    board = createBoard(canvasEl, fx)
    held = input.held; picked = input.picked; onStop = input.drop
    newGame({ seed: 1 })
    observer = new ResizeObserver(resize)
    observer.observe(stage)
    last = performance.now()
    raf = requestAnimationFrame(frame)
    document.addEventListener('visibilitychange', onVisibility)
    // 開發模式才有：自動化測試讀狀態用（production build 會整段移除）
    if (import.meta.env.DEV) globalThis.__gtPlates = { G, board, get S() { return S }, setSpeed: (v) => { view.speed = v } }
  }
  function onVisibility() { if (document.hidden) pause() }
  onUnmounted(() => {
    cancelAnimationFrame(raf)
    clearTimeout(resultTimer)
    observer?.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
  })

  return {
    save, view, geo, plates, cards, deal, dialog, offer, result, today, sfx, feel, persist,
    state: () => S, board: () => board, isRunning: () => running, refreshPlates,
    mount, begin, chooseMap, resume, pause, toTitle, playOn, choose, reroll, snack, skill, cycleSpeed,
  }
}

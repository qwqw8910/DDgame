// ================================================================
//  重力跑者 — 物理（定點整數 AABB）
//
//  所有位置、速度都是整數（1 像素 = config.fp 子單位），只用 + - * 與 Math.floor，
//  不碰浮點累積誤差，也不用 sin/cos/pow/exp。每名角色各自一份狀態、互不碰撞，
//  只共用同一條賽道；所以同機多人與連線競速的物理結果完全相同。
// ================================================================
import { SOLID, isSpike } from './level.mjs'

// stepChar 回傳的事件位元（給音效／畫面用，不影響模擬）
export const EV_FLIP = 1
export const EV_LAND = 2
export const EV_DIE = 4
export const EV_BLOCKED = 8

// 死因
export const DEATH_NONE = 0
export const DEATH_SPIKE = 1
export const DEATH_FALL = 2
export const DEATH_CAUGHT = 3

/** 把 config 換成物理常數（只算一次） */
export function physicsParams(config) {
  const p = config.physics
  return {
    tileFp: config.tile * config.fp,
    rows: config.rows,
    size: p.hitbox,
    gravity: p.gravity,
    maxFall: p.maxFall,
    flipKick: p.flipKick,
    cooldown: p.flipCooldownTicks,
    spikeInset: p.spikeInset,
    oobMargin: p.outOfBoundsMargin,
    startX: p.startX,
  }
}

/** 角色初始狀態：onCeiling = 從天花板起跑（重力向上） */
export function makeChar(P, onCeiling = false, x = P.startX) {
  const floorY = (P.rows - 1) * P.tileFp - P.size
  const ceilY = P.tileFp
  return {
    x,
    y: onCeiling ? ceilY : floorY,
    vy: 0,
    g: onCeiling ? -1 : 1, // 重力方向：1 = 向下（地板）、-1 = 向上（天花板）
    cd: 0, // 翻轉冷卻剩餘 tick
    grounded: 1,
    alive: 1,
    deathTick: -1,
    death: DEATH_NONE,
    flips: 0,
    blockedTicks: 0,
  }
}

function hitsSolid(level, x, y, s, T) {
  const tx0 = Math.floor(x / T)
  const tx1 = Math.floor((x + s - 1) / T)
  const ty0 = Math.floor(y / T)
  const ty1 = Math.floor((y + s - 1) / T)
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (level.tileAt(tx, ty) === SOLID) return true
    }
  }
  return false
}

// 尖刺判定框比格子內縮 spikeInset，擦邊不算
function hitsSpike(level, x, y, s, T, inset) {
  const tx0 = Math.floor(x / T)
  const tx1 = Math.floor((x + s - 1) / T)
  const ty0 = Math.floor(y / T)
  const ty1 = Math.floor((y + s - 1) / T)
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (!isSpike(level.tileAt(tx, ty))) continue
      const l = tx * T + inset
      const r = (tx + 1) * T - inset
      const t = ty * T + inset
      const b = (ty + 1) * T - inset
      if (x < r && x + s > l && y < b && y + s > t) return true
    }
  }
  return false
}

/**
 * 推進一名角色一個 tick（就地修改 c）。
 * 順序：冷卻 → 翻轉 → 重力 → 水平移動（撞牆就停住，會被追擊線追上）→ 垂直移動（落地/撞頭）→ 尖刺 → 出界。
 * @returns {number} 事件位元
 */
export function stepChar(c, flip, level, P, tick) {
  if (!c.alive) return 0
  const T = P.tileFp
  const s = P.size
  let ev = 0

  if (c.cd > 0) c.cd--
  if (flip && c.cd === 0) {
    c.g = -c.g
    c.vy = c.g * P.flipKick
    c.cd = P.cooldown
    c.grounded = 0
    c.flips++
    ev |= EV_FLIP
  }

  c.vy += c.g * P.gravity
  if (c.vy > P.maxFall) c.vy = P.maxFall
  else if (c.vy < -P.maxFall) c.vy = -P.maxFall

  // 水平：撞到實心就貼齊牆面停下（不死，但會落後被追上）
  let nx = c.x + level.speedAtX(c.x)
  if (hitsSolid(level, nx, c.y, s, T)) {
    nx = Math.floor((nx + s - 1) / T) * T - s
    if (nx < c.x || hitsSolid(level, nx, c.y, s, T)) nx = c.x
    c.blockedTicks++
    ev |= EV_BLOCKED
  }
  c.x = nx

  // 垂直：朝重力方向撞到 = 落地；反方向撞到 = 撞頭
  const wasGrounded = c.grounded
  let ny = c.y + c.vy
  c.grounded = 0
  if (hitsSolid(level, c.x, ny, s, T)) {
    if (c.vy > 0) ny = Math.floor((ny + s - 1) / T) * T - s
    else ny = (Math.floor(ny / T) + 1) * T
    if (hitsSolid(level, c.x, ny, s, T)) ny = c.y
    if ((c.vy > 0 ? 1 : -1) === c.g) c.grounded = 1
    c.vy = 0
  }
  c.y = ny
  if (c.grounded && !wasGrounded) ev |= EV_LAND

  if (hitsSpike(level, c.x, c.y, s, T, P.spikeInset)) return ev | kill(c, DEATH_SPIKE, tick)
  const bottom = P.rows * T
  if (c.y > bottom + P.oobMargin || c.y + s < -P.oobMargin) return ev | kill(c, DEATH_FALL, tick)
  return ev
}

export function kill(c, cause, tick) {
  if (!c.alive) return 0
  c.alive = 0
  c.death = cause
  c.deathTick = tick
  c.vy = 0
  return EV_DIE
}

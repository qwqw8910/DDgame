// 月夜村莊 3D — 座位排列與相機位置的純數學（不依賴 three.js，方便推算與測試）
// 座標：x 向右、z 朝向畫面下方（自己的座位在 +z）、y 向上。座位依座號順序繞橢圓排列。

export const STUMP_HEIGHT = 0.5
export const MAX_YAW = (100 * Math.PI) / 180   // 左右轉頭上限
export const PITCH_MIN = (-18 * Math.PI) / 180
export const PITCH_MAX = (12 * Math.PI) / 180

// 橢圓半徑：縱深長（自己在長軸端、rz > rx），這樣前方視野裡看得到所有人，而且人有前後深度。
// 若是把自己放在短軸端，兩側鄰座會被推到正側面、完全看不到。
export function radiiFor(n) {
    if (n <= 6) return { rx: 2.3, rz: 3.3 }
    if (n <= 9) return { rx: 3.0, rz: 4.4 }
    return { rx: 3.2, rz: 5.4 }
}

const norm = a => { let x = a % (Math.PI * 2); if (x > Math.PI) x -= Math.PI * 2; if (x <= -Math.PI) x += Math.PI * 2; return x }

// 橢圓弧長表：讓座位沿周長等距（用角度等分的話兩側會擠在一起）
function arcTable(rx, rz, steps = 720) {
    const th = [0]; const len = [0]
    let px = 0, pz = rz
    for (let k = 1; k <= steps; k++) {
        const t = (k / steps) * Math.PI * 2
        const x = rx * Math.sin(t), z = rz * Math.cos(t)
        len.push(len[k - 1] + Math.hypot(x - px, z - pz)); th.push(t)
        px = x; pz = z
    }
    return { th, len, total: len[steps] }
}
function thetaAt(tab, f) {
    const target = (((f % 1) + 1) % 1) * tab.total
    let lo = 0, hi = tab.len.length - 1
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (tab.len[mid] <= target) lo = mid; else hi = mid }
    const span = tab.len[hi] - tab.len[lo] || 1
    return tab.th[lo] + ((target - tab.len[lo]) / span) * (tab.th[hi] - tab.th[lo])
}

// 回傳 { rx, rz, seats:[{ index, x, z, yaw, ghost:{x,z,yaw} }] }
// myIndex：自己在 seats 陣列的 index（觀戰者 -1，以 0 號為基準）。自己固定在畫面下方，座號遞增往左。
export function computeLayout(n, myIndex = -1) {
    const { rx, rz } = radiiFor(n)
    const tab = arcTable(rx, rz)
    const base = myIndex >= 0 ? myIndex : 0
    const seats = []
    for (let i = 0; i < n; i++) {
        const t = thetaAt(tab, (i - base) / n)
        const x = -rx * Math.sin(t), z = rz * Math.cos(t)
        // 角色朝向圓心
        const yaw = Math.atan2(-x, -z)
        // 幽靈外圈（第四階段使用）：同一方向再往外推
        seats.push({ index: i, x, z, yaw, ghost: { x: x * 1.38, z: z * 1.38, yaw } })
    }
    return { rx, rz, seats }
}

// 視角有兩種預設（desk = 0..1 之間漸變）：
//  手機（desk = 0）：視點在自己座位的後上方（往後挪半個 rz、抬高、略往下看）。貼著座位時兩側鄰座落在正側面看不到，
//    而且所有人的頭都在同一個視線高度，標籤會排成一條線；往後上方拉開後，12 人時前方約 ±27° 內就有全部 11 位。
//  電腦（desk = 1）：真正的第一人稱，眼睛在自己座位上（STUMP_HEIGHT + 1.0），看不到自己；看不到的人靠座位條與畫面外箭頭。
export const FP_HEIGHT = 4.0
export const FP_BASE_PITCH = -0.3
export const DESK_EYE_Y = STUMP_HEIGHT + 1.0
export function cameraAnchor(layout, myIndex, desk = 0) {
    const s = layout.seats[myIndex >= 0 ? myIndex : 0]
    const len = Math.hypot(s.x, s.z) || 1
    const back = layout.rz * 0.5 * (1 - desk)
    return { x: s.x + (s.x / len) * back, z: s.z + (s.z / len) * back, yaw: s.yaw }
}
export function firstPersonPose(layout, myIndex, desk = 0) {
    const a = cameraAnchor(layout, myIndex, desk)
    return { x: a.x, y: FP_HEIGHT + (DESK_EYE_Y - FP_HEIGHT) * desk, z: a.z, baseYaw: a.yaw + Math.PI, basePitch: FP_BASE_PITCH * (1 - desk) }
}
// 注意：Three 的相機看向 -z，角色看向 +z，所以相機的 rotation.y = 角色朝向 + π。

// 相機垂直 FOV：水平視角約 66°。座位全部落在前方約 ±27° 內，視角太寬只會讓所有人縮在畫面中間、標籤互相擠
export function vfovFor(aspect, desk = 0) {
    const hfov = ((66 + 26 * desk) * Math.PI) / 180
    const v = 2 * Math.atan(Math.tan(hfov / 2) / Math.max(0.3, aspect))
    return Math.min(84, Math.max(40, (v * 180) / Math.PI))
}

// 看全場：從自己這側的後上方俯視，距離依畫面比例算到整個橢圓都收得進來
export function overviewPose(layout, aspect, azimuth = 0) {
    const vf = (vfovFor(aspect) * Math.PI) / 180
    const t = Math.tan(vf / 2)
    const elev = (58 * Math.PI) / 180
    const hx = layout.rx + 1.3
    const vy = layout.rz * Math.sin(elev) + 2.4
    const dist = Math.max(hx / (t * aspect), vy / t) * 1.06
    const cx = Math.sin(azimuth) * Math.cos(elev) * dist
    const cz = Math.cos(azimuth) * Math.cos(elev) * dist
    // targetZ 往後挪一點：整個橢圓在畫面上稍微往下，上緣留給「看全場」按鈕
    return { x: cx, y: Math.sin(elev) * dist + 0.2, z: cz, targetY: 0.35, targetZ: -0.5 }
}

// 從自己的視線方向到某個座位的轉角（弧度，左為正）；超出轉頭範圍代表要用看全場
export function bearingTo(layout, myIndex, targetIndex, desk = 0) {
    const me = cameraAnchor(layout, myIndex, desk)
    const t = layout.seats[targetIndex]
    // 相機朝向（yaw + π）；到目標的方向角（同一約定：forward = (-sin, -cos)）
    const dirYaw = Math.atan2(-(t.x - me.x), -(t.z - me.z))
    return norm(dirYaw - (me.yaw + Math.PI))
}

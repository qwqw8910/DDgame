// 月夜村莊 3D — 場景：夜晚森林、中央營火、橢圓排列的樹樁座位、第一人稱／看全場相機、日夜燈光
//
//  createScene(canvas, opts) → API（見檔尾）。這裡不碰 Vue；Vue 端只呼叫 API、接收 onLabels / onPick 回呼。
//  效能：不開即時陰影（腳下貼圖假陰影）、像素比上限、分頁隱藏停止繪製、畫面沒變化時降頻、dispose 釋放全部資源。
//  防洩密：這裡只畫「外部傳進來的公開狀態」，不知道任何角色身份；夜晚所有人姿勢一致由呼叫端保證。
import * as THREE from 'three'
import { createCharacterKit } from './character.js'
import {
    computeLayout, firstPersonPose, overviewPose, vfovFor, bearingTo,
    MAX_YAW, PITCH_MIN, PITCH_MAX, STUMP_HEIGHT,
} from './seats.js'

const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt))
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const ease = x => x * x * (3 - 2 * x)
const C = hex => new THREE.Color(hex)

// 日夜兩套燈光參數，用 nightMix（0 = 白天、1 = 夜晚）在中間漸變
const SKY = { night: C('#0a1020'), day: C('#9cc3e0') }
const FOG = { night: C('#0b1222'), day: C('#a9c9de') }
const GROUND = { night: C('#1d3126'), day: C('#5f8f4a') }
const HEMI_SKY = { night: C('#4a5b92'), day: C('#d6ebff') }
const HEMI_GROUND = { night: C('#1c2230'), day: C('#6d7a52') }
const DIR_COLOR = { night: C('#8aa2ff'), day: C('#fff2d2') }
const ORB_COLOR = { night: C('#e4ecff'), day: C('#fff0b8') }

function radialTexture(stops, size = 64) {
    const cv = document.createElement('canvas'); cv.width = cv.height = size
    const g = cv.getContext('2d')
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    for (const [o, col] of stops) grad.addColorStop(o, col)
    g.fillStyle = grad; g.fillRect(0, 0, size, size)
    const tex = new THREE.CanvasTexture(cv)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
}

// 固定亂數：每次進房樹林長得一樣
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 } }

export function createScene(canvas, opts = {}) {
    const reduced = !!opts.reducedMotion
    const coarse = !!opts.coarse            // 手機／觸控裝置：降像素比與更新率
    const maxDpr = coarse ? 1.5 : 2

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'low-power' })
    renderer.shadowMap.enabled = false      // 不開即時陰影，改用貼圖假陰影
    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(0x0b1222, 0.03)
    const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 120)
    scene.add(camera)                       // 第一人稱的雙手掛在相機底下，相機要在場景裡才會畫出來
    const kit = createCharacterKit()
    const shared = []                       // 要在 dispose 時釋放的共用資源

    const track = (obj) => { shared.push(obj); return obj }

    // ── 燈光 ────────────────────────────────────────────────
    const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1)
    const sun = new THREE.DirectionalLight(0xffffff, 1)
    sun.position.set(-4, 9, -5)
    const fireLight = new THREE.PointLight(0xff9a4d, 40, 0, 2)
    fireLight.position.set(0, 1.1, 0)
    scene.add(hemi, sun, fireLight)

    // ── 地面 ────────────────────────────────────────────────
    const groundMat = track(new THREE.MeshLambertMaterial({ color: GROUND.night }))
    const ground = new THREE.Mesh(track(new THREE.CircleGeometry(60, 48)), groundMat)
    ground.rotation.x = -Math.PI / 2
    scene.add(ground)
    const dirtMat = track(new THREE.MeshLambertMaterial({ color: '#4b3b2b' }))
    const dirt = new THREE.Mesh(track(new THREE.CircleGeometry(1, 48)), dirtMat)
    dirt.rotation.x = -Math.PI / 2; dirt.position.y = 0.01
    scene.add(dirt)

    // ── 天空：星星、月亮／太陽 ─────────────────────────────────
    const R = rng(7)
    const starPos = new Float32Array(150 * 3)
    for (let i = 0; i < 150; i++) {
        const a = R() * Math.PI * 2, e = 0.15 + R() * 1.2
        starPos.set([Math.cos(a) * Math.cos(e) * 55, Math.sin(e) * 55, Math.sin(a) * Math.cos(e) * 55], i * 3)
    }
    const starGeo = track(new THREE.BufferGeometry()); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3))
    const starMat = track(new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }))
    const stars = new THREE.Points(starGeo, starMat); scene.add(stars)
    const orbMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }))
    const orb = new THREE.Mesh(track(new THREE.SphereGeometry(2.2, 16, 12)), orbMat)
    orb.position.set(-22, 24, -40); scene.add(orb)

    // ── 樹林：InstancedMesh（一次畫完）─────────────────────────
    const TREES = 34
    const trunkMat = track(new THREE.MeshLambertMaterial({ color: '#4a3524' }))
    const leafMat = track(new THREE.MeshLambertMaterial({ color: '#1f4a35' }))
    const trunks = new THREE.InstancedMesh(track(new THREE.CylinderGeometry(0.18, 0.26, 1.4, 6)), trunkMat, TREES)
    const leaves1 = new THREE.InstancedMesh(track(new THREE.ConeGeometry(1.2, 2.2, 7)), leafMat, TREES)
    const leaves2 = new THREE.InstancedMesh(track(new THREE.ConeGeometry(0.9, 1.8, 7)), leafMat, TREES)
    scene.add(trunks, leaves1, leaves2)
    function placeTrees(rx, rz) {
        const r = rng(11), m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3()
        for (let i = 0; i < TREES; i++) {
            const a = (i / TREES) * Math.PI * 2 + (r() - 0.5) * 0.12
            const k = 1.55 + r() * 0.9
            const sc = 0.8 + r() * 0.9
            const x = Math.sin(a) * (rx + 2.2) * k, z = Math.cos(a) * (rz + 2.2) * k
            s.setScalar(sc)
            m.compose(p.set(x, 0.7 * sc, z), q, s); trunks.setMatrixAt(i, m)
            m.compose(p.set(x, 2.2 * sc, z), q, s); leaves1.setMatrixAt(i, m)
            m.compose(p.set(x, 3.3 * sc, z), q, s); leaves2.setMatrixAt(i, m)
        }
        for (const o of [trunks, leaves1, leaves2]) o.instanceMatrix.needsUpdate = true
    }

    // ── 營火 ────────────────────────────────────────────────
    const fire = new THREE.Group(); scene.add(fire)
    const logMat = track(new THREE.MeshLambertMaterial({ color: '#5a3b22' }))
    const logGeo = track(new THREE.CylinderGeometry(0.1, 0.1, 1.1, 8))
    for (let i = 0; i < 4; i++) {
        const l = new THREE.Mesh(logGeo, logMat)
        l.position.y = 0.14; l.rotation.z = Math.PI / 2 - 0.25; l.rotation.y = (i / 4) * Math.PI * 2 + 0.4
        l.position.x = Math.cos(l.rotation.y) * 0.0; fire.add(l)
    }
    const stoneMat = track(new THREE.MeshLambertMaterial({ color: '#6b6e75' }))
    const stoneGeo = track(new THREE.DodecahedronGeometry(0.2, 0))
    for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2
        const st = new THREE.Mesh(stoneGeo, stoneMat); st.position.set(Math.cos(a) * 0.78, 0.1, Math.sin(a) * 0.78); st.scale.set(1.1, 0.8, 1); fire.add(st)
    }
    const flames = [['#ff5a14', 0.3, 0.62], ['#ff9a1f', 0.22, 0.5], ['#ffe27a', 0.13, 0.36]].map(([col, r, h]) => {
        const m = track(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.92, fog: false }))
        const f = new THREE.Mesh(track(new THREE.ConeGeometry(r, h, 10)), m)
        f.position.y = 0.2 + h / 2; f.userData.h = h; fire.add(f); return f
    })
    const glowTex = track(radialTexture([[0, 'rgba(255,170,70,0.85)'], [0.45, 'rgba(255,120,30,0.28)'], [1, 'rgba(255,100,20,0)']], 96))
    const glowMat = track(new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
    const glow = new THREE.Mesh(track(new THREE.PlaneGeometry(1, 1)), glowMat)
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.03; scene.add(glow)
    const EMBERS = 22
    const emberPos = new Float32Array(EMBERS * 3), emberSeed = Array.from({ length: EMBERS }, (_, i) => ({ o: i / EMBERS, a: i * 2.4, s: 0.5 + ((i * 37) % 10) / 10 }))
    const emberGeo = track(new THREE.BufferGeometry()); emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3))
    const emberMat = track(new THREE.PointsMaterial({ color: 0xffb04a, size: 3, sizeAttenuation: false, transparent: true, opacity: 0.9, fog: false, depthWrite: false }))
    const embers = new THREE.Points(emberGeo, emberMat); embers.visible = !reduced; embers.frustumCulled = false; scene.add(embers)

    // ── 共用：假陰影、光圈、樹樁、墓碑 ──────────────────────────
    const blobTex = track(radialTexture([[0, 'rgba(0,0,0,0.55)'], [0.6, 'rgba(0,0,0,0.25)'], [1, 'rgba(0,0,0,0)']]))
    const blobGeo = track(new THREE.PlaneGeometry(1, 1))
    const stumpGeo = track(new THREE.CylinderGeometry(0.58, 0.68, STUMP_HEIGHT, 14))
    const stumpMat = track(new THREE.MeshLambertMaterial({ color: '#6a4a2e' }))
    const stumpTopMat = track(new THREE.MeshLambertMaterial({ color: '#b98a58' }))
    const stumpTopGeo = track(new THREE.CylinderGeometry(0.585, 0.585, 0.02, 14))
    const ringGeo = track(new THREE.RingGeometry(0.82, 0.98, 40))
    const graveMat = track(new THREE.MeshLambertMaterial({ color: '#9a9ea8' }))
    const graveBox = track(new THREE.BoxGeometry(0.5, 0.5, 0.14))
    const graveTop = track(new THREE.CylinderGeometry(0.25, 0.25, 0.14, 14))
    const hitGeo = track(new THREE.CylinderGeometry(0.62, 0.62, 1.9, 8))
    const hitMat = track(new THREE.MeshBasicMaterial({ visible: false }))
    const RING_SELECTABLE = C('#fb7185'), RING_SPEAK = C('#fbbf24')

    // ── 座位 ────────────────────────────────────────────────
    let layout = null, seats = [], seatMap = new Map(), myIndex = -1
    const seatRoot = new THREE.Group(); scene.add(seatRoot)

    function clearSeats() {
        for (const s of seats) { s.char?.dispose(); s.ringMat.dispose(); s.spkMat.dispose() }
        seatRoot.clear(); seats = []; seatMap = new Map()
    }

    function setLayout(ids, myId) {
        clearSeats()
        myIndex = myId ? ids.indexOf(myId) : -1
        layout = computeLayout(ids.length, myIndex)
        dirt.scale.set(layout.rx + 1.5, layout.rz + 1.5, 1)
        placeTrees(layout.rx, layout.rz)
        glow.scale.set(5.5, 5.5, 1)
        ids.forEach((id, i) => {
            const L = layout.seats[i]
            const g = new THREE.Group(); g.position.set(L.x, 0, L.z); seatRoot.add(g)
            const blob = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, fog: true }))
            blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; blob.scale.set(2.3, 2.3, 1); g.add(blob)
            const stump = new THREE.Mesh(stumpGeo, stumpMat); stump.position.y = STUMP_HEIGHT / 2; g.add(stump)
            const top = new THREE.Mesh(stumpTopGeo, stumpTopMat); top.position.y = STUMP_HEIGHT + 0.005; g.add(top)
            const ringMat = new THREE.MeshBasicMaterial({ color: RING_SELECTABLE, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false })
            const ring = new THREE.Mesh(ringGeo, ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.visible = false; g.add(ring)
            const spkMat = new THREE.MeshBasicMaterial({ color: RING_SPEAK, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, fog: false })
            const spk = new THREE.Mesh(ringGeo, spkMat); spk.rotation.x = -Math.PI / 2; spk.position.y = 0.05; spk.scale.setScalar(1.12); spk.visible = false; g.add(spk)
            // 墓碑（出局）；幽靈外圈在第四階段使用 layout.seats[i].ghost
            const grave = new THREE.Group(); grave.position.y = STUMP_HEIGHT; grave.visible = false
            const gb = new THREE.Mesh(graveBox, graveMat); gb.position.y = 0.25; grave.add(gb)
            const gt = new THREE.Mesh(graveTop, graveMat); gt.rotation.x = Math.PI / 2; gt.position.y = 0.5; grave.add(gt)
            grave.rotation.y = L.yaw; g.add(grave)
            const hit = new THREE.Mesh(hitGeo, hitMat); hit.position.y = 1; hit.userData.seatId = id; g.add(hit)
            const s = {
                id, index: i, group: g, ring, ringMat, spk, spkMat, grave, hit, char: null, key: '',
                pose: 'idle', dead: false, selectable: false, selected: false, speaking: false, isMe: i === myIndex,
                anchorY: STUMP_HEIGHT + 1.45, ghostAnchor: L.ghost, ghostOn: null, pointId: null,
            }
            seats.push(s); seatMap.set(id, s)
        })
        if (myIndex < 0 && cam.mode !== 'overview') { cam.mode = 'overview'; opts.onModeChange?.('overview') }
        applyCameraImmediately()
        markActive(1500)
    }

    // list: [{ id, look, pose, opacity, dead, ghost, point, cross, selectable, selected, speaking }]
    //   point：手指向哪個座位（開票、狼人提名、神職選人）；cross：雙手交叉；ghost：變成幽靈飄到外圈（座位留墓碑）
    function setSeats(list) {
        for (const d of list) {
            const s = seatMap.get(d.id); if (!s) continue
            const key = `${d.look?.animal}|${d.look?.color}`
            if (!s.char || s.key !== key) {
                s.char?.dispose()
                s.char = kit.create(d.look); s.char.setReducedMotion(reduced)
                s.char.root.position.y = STUMP_HEIGHT; s.char.root.rotation.y = layout.seats[s.index].yaw
                s.group.add(s.char.root); s.key = key
                s.ghostOn = null
            }
            if (s.isMe && d.look?.hex) hands.setColor(d.look.hex)
            s.pose = d.pose; s.dead = !!d.dead; s.pointId = d.point ?? null
            s.char.setPose(d.pose); s.char.setOpacity(d.opacity ?? 1)
            s.char.setCross(!!d.cross)
            s.char.setPointYaw(s.pointId ? yawToward(s, s.pointId, 2.6) : null)
            s.selectable = !!d.selectable; s.selected = !!d.selected; s.speaking = !!d.speaking
            s.grave.visible = s.dead
            const ghost = !!d.ghost
            if (s.ghostOn !== ghost) { // 座位 ↔ 外圈
                s.ghostOn = ghost
                const L0 = layout.seats[s.index]
                if (ghost) s.char.root.position.set(L0.ghost.x - L0.x, 1.0, L0.ghost.z - L0.z)
                else s.char.root.position.set(0, STUMP_HEIGHT, 0)
                s.char.setGhostTint(ghost)
            }
        }
        markActive(1500)
    }

    // 世界座標中，s 看向 targetId 時需要的相對轉角（相對於 s 面向圓心的方向）
    function yawToward(s, targetId, limit = 1.3) {
        const t = seatMap.get(targetId)
        if (!t || t === s) return 0
        const dx = t.group.position.x - s.group.position.x, dz = t.group.position.z - s.group.position.z
        let rel = Math.atan2(dx, dz) - layout.seats[s.index].yaw
        rel = Math.atan2(Math.sin(rel), Math.cos(rel))
        return clamp(rel, -limit, limit)
    }

    // 別人的視線（收到轉頭事件）：fromId 看向 targetId 的座位；null = 看營火（面向圓心）
    function setGaze(fromId, targetId) {
        const s = seatMap.get(fromId); if (!s?.char) return
        s.char.setHeadYaw(targetId ? yawToward(s, targetId) : 0)
        markActive(800)
    }
    function playEmote(fromId, name, targetId = null) {
        const s = seatMap.get(fromId); if (!s?.char) return
        s.char.playEmote(name, { yaw: targetId ? yawToward(s, targetId, 2.6) : null })
        if (s.isMe && cam.mix < 0.5) hands.play(name)   // 第一人稱看不到自己的角色，改在畫面下方伸出雙手
        markActive(2200)
    }

    // ── 第一人稱的雙手：自己做動作、丟東西、添柴時從畫面下方伸出來（別人看到的是你的角色）────
    const handMat = track(new THREE.MeshLambertMaterial({ color: '#E8873A', emissive: '#3a1c08' }))
    const hands = (() => {
        const mk = (side) => {
            const g = new THREE.Group(); g.position.set(side * 0.2, -0.33, -0.12); g.rotation.order = 'YXZ'
            const arm = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.045, 0.3, 4, 10)), handMat)
            arm.rotation.x = Math.PI / 2; arm.position.z = -0.2
            const fist = new THREE.Mesh(track(new THREE.SphereGeometry(0.075, 14, 10)), handMat)
            fist.position.z = -0.42
            g.add(arm, fist); g.visible = false; camera.add(g)
            return g
        }
        const L = mk(-1), R = mk(1)
        const REST = -1.05                       // 往下指、在畫面外
        let act = null
        const swing = (u) => u < 0.35 ? REST + 1.95 * ease(u / 0.35) : u < 0.55 ? 0.9 - 1.1 * ease((u - 0.35) / 0.2) : u < 0.7 ? -0.2 : -0.2 + (REST + 0.2) * ease((u - 0.7) / 0.3)
        return {
            play(name) { act = { name, t: 0, d: name === 'point' ? 2 : (name === 'throw' || name === 'fuel') ? 0.85 : 1.6 }; markActive(2200) },
            setColor(hex) { if (hex) { handMat.color.set(hex); handMat.emissive.set(hex).multiplyScalar(0.18) } },
            // 回傳是否還在動；nudge 是點頭／搖頭時相機的小幅晃動
            update(dt, nudge) {
                nudge.p = 0; nudge.y = 0
                if (!act) return false
                act.t += dt
                if (act.t >= act.d) { act = null; L.visible = R.visible = false; return false }
                const e = act.t, u = e / act.d, env = Math.sin(u * Math.PI), up = Math.min(1, env * 3.2)
                let tl = REST, tr = REST, yl = 0.12, yr = -0.12
                switch (act.name) {
                    case 'raise': tr = REST + 2.1 * up; yr = -0.12 + Math.sin(e * 9) * 0.16 * env; break
                    case 'point': tr = REST + 1.15 * up; yr = 0.1 * up; break
                    case 'slam': { const k = Math.abs(Math.sin(e * 7)); tl = tr = REST + (1.3 - 0.95 * k) * up; break }
                    case 'shrug': tl = tr = REST + 1.0 * up; yl = 0.12 + 0.6 * up; yr = -0.12 - 0.6 * up; break
                    case 'laugh': tl = tr = REST + 0.9 * up + Math.sin(e * 16) * 0.08 * up; break
                    case 'cheer': tl = tr = REST + 2.4 * up; break
                    case 'throw': tr = swing(u); break
                    case 'fuel': tl = tr = swing(u); yl = 0.05; yr = -0.05; break
                    case 'nod': nudge.p = Math.sin(e * 9) * 0.05 * env; break
                    case 'shake': nudge.y = Math.sin(e * 11) * 0.08 * env; break
                    default: break
                }
                L.rotation.set(tl, yl, 0); R.rotation.set(tr, yr, 0)
                L.visible = tl > REST + 0.05; R.visible = tr > REST + 0.05
                return true
            },
            dispose() { camera.remove(L, R) },
        }
    })()
    const nudge = { p: 0, y: 0 }

    // 丟東西：從寄件者的頭飛向目標的頭，命中後觸發反應（番茄汁、拖鞋頭歪、花）。減少動態時不飛，直接命中
    const projectiles = []
    const pGeo = { tomato: track(new THREE.SphereGeometry(0.13, 12, 10)), slipper: track(new THREE.SphereGeometry(1, 12, 8)), flower: track(new THREE.SphereGeometry(0.1, 10, 8)), log: track(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8)) }
    const pMat = { tomato: track(new THREE.MeshLambertMaterial({ color: '#d62828', emissive: '#4a0606' })), slipper: track(new THREE.MeshLambertMaterial({ color: '#4aa3df', emissive: '#10304a' })), flower: track(new THREE.MeshLambertMaterial({ color: '#ff8fb1', emissive: '#4a1a2a' })), log: track(new THREE.MeshLambertMaterial({ color: '#7a4f2c', emissive: '#2a1608' })) }
    function headPos(id, out) {
        const s = seatMap.get(id)
        if (!s) return null
        if (s.isMe && cam.mix < 0.5) return out.copy(camera.position).add(camera.getWorldDirection(_fwd).multiplyScalar(0.35)).add(_dn.set(0, -0.25, 0))
        const gx = s.ghostOn ? layout.seats[s.index].ghost.x : s.group.position.x
        const gz = s.ghostOn ? layout.seats[s.index].ghost.z : s.group.position.z
        return out.set(gx, s.ghostOn ? 1.9 : STUMP_HEIGHT + 1.0, gz)
    }
    const _fwd = new THREE.Vector3(), _dn = new THREE.Vector3()
    function hitSeat(id, item) {
        const s = seatMap.get(id); if (!s) return
        if (!(s.isMe && cam.mix < 0.5)) s.char?.hit(item)
        opts.onHit?.(id, item, s.isMe && cam.mix < 0.5)
        markActive(1500)
    }
    function throwItem(fromId, toId, item) {
        if (!layout || !seatMap.get(toId)) return
        const me = seatMap.get(fromId)
        if (me?.isMe && cam.mix < 0.5) hands.play('throw'); else me?.char?.playEmote('toss')
        if (reduced || !pGeo[item]) { hitSeat(toId, item); return }
        const from = new THREE.Vector3(), to = new THREE.Vector3()
        if (!headPos(fromId, from)) from.set(0, 2, 0)
        if (!headPos(toId, to)) return
        const mesh = new THREE.Mesh(pGeo[item], pMat[item])
        if (item === 'slipper') mesh.scale.set(0.2, 0.06, 0.11)
        scene.add(mesh)
        projectiles.push({ mesh, from, to, t: -0.3, dur: 0.7 + from.distanceTo(to) * 0.03, toId, item })   // t 從負數開始：等手臂甩出去再飛
        markActive(1500)
    }

    // 簡易物理：命中後的拖鞋、花會反彈、受重力掉下、在地上（或樹墩上）彈幾下停住，過一會兒縮小消失；
    // 丟進火堆的柴會躺在火上慢慢燒短。只是畫面效果，不影響遊戲；不另外引入物理引擎，省下載量
    const debris = []
    const GRAVITY = 9.8, MAX_DEBRIS = 12
    function addDebris(d) {
        if (debris.length >= MAX_DEBRIS) scene.remove(debris.shift().mesh)
        d.base = d.mesh.scale.clone(); d.rest = 0
        debris.push(d)
    }
    function floorAt(x, z, r) {
        for (const s of seats) {
            const p = s.group.position
            if ((x - p.x) ** 2 + (z - p.z) ** 2 < 0.62 * 0.62) return STUMP_HEIGHT + r
        }
        return r
    }
    function bounceOff(pr) {
        const dir = _fwd.copy(pr.to).sub(pr.from).setY(0).normalize()
        const side = (Math.random() - 0.5) * 1.6
        pr.mesh.position.copy(pr.to)
        addDebris({
            mesh: pr.mesh, r: pr.item === 'slipper' ? 0.04 : 0.08,
            vel: new THREE.Vector3(-dir.x * 1.5 - dir.z * side, 2.2 + Math.random() * 0.8, -dir.z * 1.5 + dir.x * side),
            spin: new THREE.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 16),
            life: 4,
        })
    }
    function burnLog(pr) {
        const m = pr.mesh
        m.position.set((Math.random() - 0.5) * 0.25, 0.32, (Math.random() - 0.5) * 0.25)
        m.rotation.set(Math.PI / 2, 0, Math.random() * Math.PI)   // 橫躺在火堆上
        addDebris({ mesh: m, burn: 8, life: 8 })
    }
    function updateDebris(dt) {
        for (let i = debris.length - 1; i >= 0; i--) {
            const d = debris[i], m = d.mesh
            if (d.burn) {
                // 燒短：長度縮成兩成、慢慢往下沉，時間和火焰回落一致
                d.life -= dt
                const k = Math.max(0, d.life / d.burn)
                m.scale.set(d.base.x * (0.5 + 0.5 * k), d.base.y * (0.2 + 0.8 * k), d.base.z * (0.5 + 0.5 * k))
                m.position.y = 0.2 + 0.12 * k
            } else if (d.rest === 0) {
                d.vel.y -= GRAVITY * dt
                m.position.addScaledVector(d.vel, dt)
                m.rotation.x += d.spin.x * dt; m.rotation.y += d.spin.y * dt; m.rotation.z += d.spin.z * dt
                const floor = floorAt(m.position.x, m.position.z, d.r)
                if (m.position.y < floor && d.vel.y < 0) {
                    m.position.y = floor
                    d.vel.y *= -0.35; d.vel.x *= 0.6; d.vel.z *= 0.6; d.spin.multiplyScalar(0.5)
                    if (Math.abs(d.vel.y) < 0.5) d.rest = 1   // 彈不起來了：停住
                }
            } else {
                d.life -= dt
                if (d.life < 0.4) m.scale.copy(d.base).multiplyScalar(Math.max(0, d.life / 0.4))
            }
            if (d.life <= 0) { scene.remove(m); debris.splice(i, 1) }
        }
        return debris.length > 0
    }

    // 添柴：先丟一根柴飛進營火，落下的瞬間火焰才竄高（約 8 秒漸漸回復），並炸出一陣火星
    const fuelState = { v: 0, show: 0 }
    const sparkN = 26, sparkPos = new Float32Array(sparkN * 3), sparkVel = new Float32Array(sparkN * 3)
    const sparkGeo = track(new THREE.BufferGeometry()); sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3))
    const sparkMat = track(new THREE.PointsMaterial({ color: 0xffd27a, size: 4, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }))
    const sparks = new THREE.Points(sparkGeo, sparkMat); sparks.visible = false; sparks.frustumCulled = false; scene.add(sparks)
    let sparkT = 0
    function igniteFuel() {
        fuelState.v = 1; sparkT = 1.1
        if (!reduced) {
            for (let i = 0; i < sparkN; i++) {
                const a = Math.random() * Math.PI * 2, r = 0.5 + Math.random() * 1.3
                sparkPos.set([0, 0.5, 0], i * 3)
                sparkVel.set([Math.cos(a) * r, 1.8 + Math.random() * 2.2, Math.sin(a) * r], i * 3)
            }
            sparks.visible = true
        }
        markActive(9000)
    }
    function fuel(fromId) {
        const me = fromId ? seatMap.get(fromId) : null
        if (me?.isMe && cam.mix < 0.5) hands.play('fuel'); else me?.char?.playEmote('toss')
        if (reduced || !layout) { igniteFuel(); return }
        const from = new THREE.Vector3(); if (!(fromId && headPos(fromId, from))) from.set(0, 2.2, 3)
        const mesh = new THREE.Mesh(pGeo.log, pMat.log); scene.add(mesh)
        projectiles.push({ mesh, from, to: new THREE.Vector3(0, 0.45, 0), t: -0.3, dur: 0.75 + from.distanceTo(_dn.set(0, 0.45, 0)) * 0.05, fire: true, lob: 1.1 })
        markActive(2500)
    }

    // 我現在看向哪個座位：畫面中心最近的座位 id；看向營火（或沒有人在中心附近）回傳 null。給轉頭同步用
    const _g = new THREE.Vector3(), _f2 = new THREE.Vector3()
    function getGaze() {
        if (!layout || myIndex < 0 || cam.mode !== 'first' || cam.mix > 0.05) return null
        _f2.set(0, 0, -1).applyQuaternion(camera.quaternion)
        const cp = camera.position
        const fireAng = _f2.angleTo(_g.set(-cp.x, 0.8 - cp.y, -cp.z))
        let best = null, bestAng = Infinity
        for (const s of seats) {
            if (s.isMe) continue
            const ang = _f2.angleTo(_g.set(s.group.position.x - cp.x, STUMP_HEIGHT + 1.0 - cp.y, s.group.position.z - cp.z))
            if (ang < bestAng) { bestAng = ang; best = s.id }
        }
        return best && bestAng < 0.2 && bestAng < fireAng ? best : null
    }

    // ── 日夜 ────────────────────────────────────────────────
    let nightTarget = 1, nightMix = 1
    function setNight(v) { nightTarget = v ? 1 : 0; markActive(2200) }
    function applyLighting() {
        const m = nightMix, mix = (o) => o.day.clone().lerp(o.night, m)
        scene.background = scene.background ?? new THREE.Color()
        scene.background.copy(mix(SKY)); scene.fog.color.copy(mix(FOG)); scene.fog.density = 0.02 + 0.016 * m
        groundMat.color.copy(mix(GROUND))
        hemi.color.copy(mix(HEMI_SKY)); hemi.groundColor.copy(mix(HEMI_GROUND)); hemi.intensity = 1.5 - 0.95 * m
        sun.color.copy(mix(DIR_COLOR)); sun.intensity = 2.2 - 1.5 * m
        orbMat.color.copy(mix(ORB_COLOR)); starMat.opacity = m * 0.9; stars.visible = m > 0.03
        leafMat.color.set('#2f6a45').lerp(C('#1b3f30'), m)
        stoneMat.color.copy(C('#8b8f96').lerp(C('#5b5e66'), m))
    }

    // ── 相機 ────────────────────────────────────────────────
    const cam = { mode: 'first', mix: 0, yaw: 0, yawT: 0, pitch: 0, pitchT: 0, azimuth: 0, desk: 0, deskT: 0 }
    // 預設視角：'desk' 電腦（真正第一人稱）／'mobile' 手機（座位後上方）；使用者手動切看全場時維持看全場
    function setProfile(p) { cam.deskT = p === 'desk' ? 1 : 0; markActive(1200) }
    const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _m = new THREE.Matrix4()
    const _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _tgt = new THREE.Vector3()
    function setMode(mode) {
        const next = myIndex < 0 ? 'overview' : mode
        if (cam.mode === next) return
        cam.mode = next
        markActive(1500)
        opts.onModeChange?.(next)
    }
    function applyCamera(dt) {
        if (!layout) return false
        const target = cam.mode === 'overview' ? 1 : 0
        const before = [cam.mix, cam.yaw, cam.pitch]
        cam.mix = dt === 0 ? target : damp(cam.mix, target, 5.5, dt)
        if (Math.abs(cam.mix - target) < 0.002) cam.mix = target
        cam.yaw = dt === 0 ? cam.yawT : damp(cam.yaw, cam.yawT, 16, dt)
        cam.pitch = dt === 0 ? cam.pitchT : damp(cam.pitch, cam.pitchT, 16, dt)
        const e = ease(cam.mix)
        cam.desk = dt === 0 ? cam.deskT : damp(cam.desk, cam.deskT, 6, dt)
        if (Math.abs(cam.desk - cam.deskT) < 0.002) cam.desk = cam.deskT
        const fp = firstPersonPose(layout, myIndex, cam.desk)
        const fov = vfovFor(camera.aspect, cam.desk) * (1 - e) + vfovFor(camera.aspect, 0) * e
        if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix() }
        const ov = overviewPose(layout, camera.aspect, cam.azimuth)
        _p1.set(fp.x, fp.y, fp.z); _p2.set(ov.x, ov.y, ov.z)
        camera.position.lerpVectors(_p1, _p2, e)
        const sway = reduced ? 0 : Math.sin(performance.now() / 2600) * 0.006
        _e.set(fp.basePitch + cam.pitch + nudge.p * (1 - e), fp.baseYaw + cam.yaw + sway + nudge.y * (1 - e), 0, 'YXZ'); _q1.setFromEuler(_e)
        _m.lookAt(_p2, _tgt.set(0, ov.targetY, ov.targetZ), _up); _q2.setFromRotationMatrix(_m)
        camera.quaternion.copy(_q1).slerp(_q2, e)
        camera.updateMatrixWorld(true)
        return before[0] !== cam.mix || Math.abs(before[1] - cam.yaw) > 1e-4 || Math.abs(before[2] - cam.pitch) > 1e-4
    }
    function applyCameraImmediately() { applyCamera(0) }

    function turnBy(dYaw, dPitch = 0) {
        if (cam.mode !== 'first') return
        cam.yawT = clamp(cam.yawT + dYaw, -MAX_YAW, MAX_YAW)
        cam.pitchT = clamp(cam.pitchT + dPitch, PITCH_MIN, PITCH_MAX)
        markActive(500)
    }
    // 轉向某個座位；超出轉頭範圍就改成看全場。回傳 true 表示有轉過去
    function turnTo(id) {
        const s = seatMap.get(id)
        if (!s || myIndex < 0) return false
        const b = bearingTo(layout, myIndex, s.index, cam.deskT)
        if (Math.abs(b) <= MAX_YAW) { setMode('first'); cam.yawT = b; cam.pitchT = 0; markActive(900); return true }
        setMode('overview'); return false
    }

    // ── 指標：拖曳轉頭、點擊選人 ──────────────────────────────
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
    let drag = null
    function onDown(e) {
        if (e.button !== undefined && e.button > 0) return
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false }
        try { canvas.setPointerCapture(e.pointerId) } catch { /* 略過 */ }
    }
    function onMove(e) {
        if (!drag || e.pointerId !== drag.id) return
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y
        drag.x = e.clientX; drag.y = e.clientY
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 7) drag.moved = true
        if (!drag.moved) return
        if (cam.mode === 'first') turnBy(dx * 0.0055, dy * 0.0032)
        else if (myIndex < 0) { cam.azimuth -= dx * 0.006; markActive(400) }
    }
    function onUp(e) {
        if (!drag || e.pointerId !== drag.id) return
        const d = drag; drag = null
        try { canvas.releasePointerCapture(e.pointerId) } catch { /* 略過 */ }
        if (d.moved || performance.now() - d.t > 600) return
        const r = canvas.getBoundingClientRect()
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
        ray.setFromCamera(ndc, camera)
        const hits = ray.intersectObjects(seats.filter(s => !(s.isMe && cam.mix < 0.5)).map(s => s.hit), false)
        if (hits[0]) opts.onPick?.(hits[0].object.userData.seatId)
    }
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)

    // ── 標籤座標（每次繪製後回報給 Vue）─────────────────────────
    const _v = new THREE.Vector3(), _c = new THREE.Vector3()
    let W = 1, H = 1
    function reportLabels() {
        if (!opts.onLabels || !layout) return
        const out = []
        for (const s of seats) {
            const standing = s.pose === 'speak' || s.pose === 'stand'
            s.anchorY = damp(s.anchorY, s.dead && !standing ? STUMP_HEIGHT + 0.95 : STUMP_HEIGHT + 1.5 + (standing ? 0.5 : 0), 10, 0.05)
            const gh = s.ghostOn ? layout.seats[s.index].ghost : null
            // 幽靈的標籤掛在外圈的幽靈上；那個位置在畫面外時，改掛在座位的墓碑上，確保每個號碼都看得到
            let x = 0, y = 0, behind = false, dist = 1, onscreen = false, side = 'right'
            for (const useGhost of gh ? [true, false] : [false]) {
                _v.set(useGhost ? gh.x : s.group.position.x, useGhost ? 2.3 : s.anchorY, useGhost ? gh.z : s.group.position.z)
                _c.copy(_v).applyMatrix4(camera.matrixWorldInverse)
                behind = _c.z > -0.05
                dist = Math.max(0.01, -_c.z)
                side = _c.x < 0 ? 'left' : 'right'
                _v.project(camera)
                x = (_v.x * 0.5 + 0.5) * W; y = (-_v.y * 0.5 + 0.5) * H
                onscreen = !behind && x > -20 && x < W + 20 && y > -20 && y < H + 20
                if (onscreen) break
            }
            out.push({ id: s.id, x, y, onscreen, behind, side, dist, hiddenSelf: s.isMe && cam.mix < 0.5 })
        }
        opts.onLabels(out)
    }

    // ── 繪製迴圈（降頻、分頁隱藏時停止）─────────────────────────
    let activeUntil = 0, lastT = 0, running = false, disposed = false
    const markActive = (ms = 600) => { activeUntil = Math.max(activeUntil, performance.now() + ms) }

    function tick(dt, time) {
        let moving = false
        const nBefore = nightMix
        nightMix = damp(nightMix, nightTarget, 1.4, dt)
        if (Math.abs(nightMix - nightTarget) < 0.003) nightMix = nightTarget
        if (nBefore !== nightMix) { applyLighting(); moving = true }

        // 營火閃爍（減少動態時固定）
        if (fuelState.v > 0) { fuelState.v = Math.max(0, fuelState.v - dt / 8); moving = true }
        fuelState.show = damp(fuelState.show, fuelState.v, fuelState.v > fuelState.show ? 9 : 4, dt)   // 竄高很快、回落慢
        if (Math.abs(fuelState.show - fuelState.v) < 0.003) fuelState.show = fuelState.v
        const fb = fuelState.show
        if (sparkT > 0) {
            sparkT -= dt; moving = true
            for (let i = 0; i < sparkN; i++) {
                sparkVel[i * 3 + 1] -= 5 * dt
                for (let k = 0; k < 3; k++) sparkPos[i * 3 + k] += sparkVel[i * 3 + k] * dt
            }
            sparkGeo.attributes.position.needsUpdate = true
            sparkMat.opacity = Math.max(0, Math.min(1, sparkT / 0.6))
            if (sparkT <= 0) sparks.visible = false
        }
        const f = reduced ? 1 : 0.88 + 0.1 * Math.sin(time * 13) + 0.07 * Math.sin(time * 21.3 + 1.7) + 0.05 * Math.sin(time * 5.1)
        fireLight.intensity = (14 + 30 * nightMix) * f * (1 + 1.2 * fb)
        flames.forEach((fl, i) => {
            const k = reduced ? 1 : f + 0.1 * Math.sin(time * (9 + i * 4) + i)
            fl.scale.set((1 + (k - 1) * 0.3) * (1 + 0.5 * fb), k * (1 + 0.9 * fb), (1 + (k - 1) * 0.3) * (1 + 0.5 * fb))
        })
        glow.material.opacity = 0.6 + 0.4 * nightMix
        glow.scale.setScalar(5.2 * (0.97 + 0.03 * f) * (1 + 0.35 * fb))
        if (!reduced) {
            for (let i = 0; i < EMBERS; i++) {
                const e = emberSeed[i], life = (time * 0.25 * e.s + e.o) % 1
                emberPos[i * 3] = Math.cos(e.a + time * 0.6) * 0.3 * (1 - life) + Math.sin(life * 6 + e.a) * 0.1
                emberPos[i * 3 + 1] = 0.5 + life * 2.4
                emberPos[i * 3 + 2] = Math.sin(e.a + time * 0.6) * 0.3 * (1 - life)
            }
            emberGeo.attributes.position.needsUpdate = true
        }

        for (const s of seats) {
            if (s.char) {
                if (s.char.update(dt, time)) moving = true
                s.char.root.visible = (!s.dead || s.ghostOn) && !(s.isMe && cam.mix < 0.5) // 第一人稱時不畫自己，免得擋住視線
                if (s.ghostOn) { s.char.root.position.y = 1.0 + (reduced ? 0 : Math.sin(time * 1.6 + s.index) * 0.12); if (!reduced) moving = true }
            }
            const showRing = s.selectable || s.selected
            s.ring.visible = showRing
            if (showRing) {
                const pulse = reduced || !s.selected ? 0 : 0.5 + 0.5 * Math.sin(time * 5)
                s.ringMat.opacity = s.selected ? 0.8 + 0.2 * pulse : 0.38
                s.ring.scale.setScalar(s.selected ? 1.08 + 0.05 * pulse : 1)
                if (s.selected && !reduced) moving = true
            }
            s.spk.visible = s.speaking
            if (s.speaking) { s.spkMat.opacity = reduced ? 0.85 : 0.65 + 0.3 * Math.sin(time * 4) }
            if (s.speaking && !reduced) moving = true
        }
        for (let i = projectiles.length - 1; i >= 0; i--) {
            const pr = projectiles[i]
            pr.t += dt
            moving = true
            pr.mesh.visible = pr.t >= 0                   // t < 0：手臂還在揮，東西先藏著
            const k = Math.min(1, Math.max(0, pr.t) / pr.dur)
            pr.mesh.position.lerpVectors(pr.from, pr.to, k)
            pr.mesh.position.y += Math.sin(k * Math.PI) * (pr.lob ?? (0.7 + pr.from.distanceTo(pr.to) * 0.08))
            pr.mesh.rotation.x += dt * 14; pr.mesh.rotation.z += dt * 9
            if (k >= 1) {
                projectiles.splice(i, 1)
                const hitMe = !pr.fire && seatMap.get(pr.toId)?.isMe && cam.mix < 0.5
                // 番茄砸爛了（角色身上有番茄汁）、砸到第一人稱的自己就直接消失；其餘交給物理
                if (pr.fire) burnLog(pr)
                else if (pr.item === 'tomato' || hitMe) scene.remove(pr.mesh)
                else bounceOff(pr)
                if (pr.fire) igniteFuel(); else hitSeat(pr.toId, pr.item)
            }
        }
        if (updateDebris(dt)) moving = true
        if (hands.update(dt, nudge)) moving = true
        if (applyCamera(dt)) moving = true
        if (moving) markActive(300)
        renderer.render(scene, camera)
        reportLabels()
    }

    function frame(ms) {
        if (disposed) return
        const t = ms / 1000
        const active = performance.now() < activeUntil
        const minInterval = active ? (coarse ? 1 / 30 : 1 / 60) : (reduced ? 1 : 1 / 12)
        if (lastT && t - lastT < minInterval - 0.002) return
        const dt = lastT ? Math.min(0.1, t - lastT) : 0.016
        lastT = t
        tick(dt, t)
    }
    function start() { if (running || disposed) return; running = true; lastT = 0; renderer.setAnimationLoop(frame) }
    function stop() { running = false; renderer.setAnimationLoop(null) }
    const onVis = () => { if (document.hidden) stop(); else { start(); markActive(800) } }
    document.addEventListener('visibilitychange', onVis)
    const onLost = (e) => { e.preventDefault(); stop(); opts.onContextLost?.() }
    const onRestored = () => { start(); markActive(1500); opts.onContextRestored?.() }
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)

    function resize(w, h) {
        W = Math.max(1, Math.floor(w)); H = Math.max(1, Math.floor(h))
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr))
        renderer.setSize(W, H, false)
        camera.aspect = W / H
        camera.updateProjectionMatrix()
        applyCameraImmediately()
        markActive(800)
        if (!disposed && running) { renderer.render(scene, camera); reportLabels() }
    }

    function dispose() {
        if (disposed) return
        disposed = true
        stop()
        document.removeEventListener('visibilitychange', onVis)
        canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove)
        canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp)
        canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onRestored)
        projectiles.forEach(pr => scene.remove(pr.mesh)); projectiles.length = 0
        debris.forEach(d => scene.remove(d.mesh)); debris.length = 0
        hands.dispose()
        clearSeats()
        kit.dispose()
        shared.forEach(o => o.dispose?.())
        scene.traverse((o) => { o.geometry?.dispose?.(); for (const m of [].concat(o.material ?? [])) { m.map?.dispose?.(); m.dispose?.() } })
        scene.clear()
        renderer.dispose()
        renderer.forceContextLoss()
    }

    applyLighting()
    applyCameraImmediately()
    start()

    return {
        setLayout, setSeats, setNight, setMode, setProfile, turnTo, turnBy, setGaze, playEmote, throwItem, fuel, getGaze, resize, dispose,
        get mode() { return cam.mode },
        info: () => renderer.info.render,
        renderer, scene, // 除錯用
    }
}

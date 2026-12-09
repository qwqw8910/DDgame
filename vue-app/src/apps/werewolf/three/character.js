// 月夜村莊 3D — 圓滾滾的小動物（全部用幾何體拼成，不用模型檔）
//
//  createCharacterKit()  → 共用幾何體的工廠；每個角色有自己的材質（才能各自半透明）
//  kit.create(look)      → look = { animal, hex }；角色 { root, setPose, setHeadYaw, playEmote, setOpacity, update, dispose, ... }
//
//  姿勢 pose：idle 待機｜sleep 低頭閉眼（夜晚）｜card 看身份牌（發牌）｜speak 站起拿火把｜
//            stand 站起（遺言／獵人，搭配半透明）｜cheer 歡呼｜slump 倒地
//  擴充點（第三、四階段）：setHeadYaw(rad) 轉頭、playEmote(name) 單次動作、root 可直接移到幽靈外圈。
//  防洩密：姿勢只由「公開階段」決定，夜晚所有人都是 sleep，不看身份也不看是否輪到行動。
import * as THREE from 'three'

const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt))
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

// 每個姿勢的目標值（lift 站起高度、pitch 低頭、eyes 睜眼程度、arms [x, z]、torch／card 顯示、tilt 側倒）
const POSES = {
    idle: { lift: 0, pitch: 0.02, eyes: 1, aL: [-0.3, -0.12], aR: [-0.3, 0.12], torch: 0, card: 0, tilt: 0 },
    sleep: { lift: 0, pitch: 0.62, eyes: 0, aL: [-0.55, -0.08], aR: [-0.55, 0.08], torch: 0, card: 0, tilt: 0 },
    card: { lift: 0, pitch: 0.32, eyes: 1, aL: [-1.3, -0.3], aR: [-1.3, 0.3], torch: 0, card: 1, tilt: 0 },
    speak: { lift: 1, pitch: -0.04, eyes: 1, aL: [-0.35, -0.5], aR: [-2.55, 0.18], torch: 1, card: 0, tilt: 0 },
    stand: { lift: 1, pitch: 0, eyes: 1, aL: [-0.2, -0.28], aR: [-0.2, 0.28], torch: 0, card: 0, tilt: 0 },
    cheer: { lift: 0.55, pitch: -0.1, eyes: 1, aL: [-2.9, -0.35], aR: [-2.9, 0.35], torch: 0, card: 0, tilt: 0 },
    slump: { lift: -0.12, pitch: 0.5, eyes: 0.15, aL: [-0.2, -0.3], aR: [-0.2, 0.3], torch: 0, card: 0, tilt: 1.15 },
}
export const POSE_NAMES = Object.keys(POSES)

const mixColor = (hex, to, k) => new THREE.Color(hex).lerp(new THREE.Color(to), k)

export function createCharacterKit() {
    // 共用幾何體（單位尺寸，用 mesh.scale 調整）
    const G = {
        sphere: new THREE.SphereGeometry(1, 20, 14),
        cone: new THREE.ConeGeometry(1, 1, 14),
        cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
        box: new THREE.BoxGeometry(1, 1, 1),
        torus: new THREE.TorusGeometry(0.5, 0.16, 8, 16, Math.PI * 1.5),
    }
    const alive = new Set()

    function create(look) {
        const animal = look?.animal ?? 'fox'
        const base = look?.hex ?? '#E8873A' // 顏色色碼由呼叫端帶入（three/ 不依賴外部檔案，才能乾淨地打成獨立分包）
        const mats = []
        const lambda = (c) => { const m = new THREE.MeshLambertMaterial({ color: c }); mats.push(m); return m }
        const basic = (c) => { const m = new THREE.MeshBasicMaterial({ color: c }); mats.push(m); return m }
        const mBody = lambda(base)
        const mBelly = lambda(mixColor(base, '#ffffff', 0.55))
        // 熊貓：白身體、顏色用在耳朵與四肢；其他動物的深色局部用身體色加深
        const mPatch = lambda(animal === 'panda' ? mixColor(base, '#000000', 0.55) : mixColor(base, '#000000', 0.35))
        const mWhite = lambda('#f6f1e8')
        const mInner = lambda('#f2a7b5')
        const mDark = basic('#1b1416')
        const mWood = lambda('#6b4a2b')
        const mFlame = basic('#ffb347')
        const mCard = lambda('#f4ead2')
        const mCardBack = lambda('#8a3b4d')
        if (animal === 'panda') mBody.color.set('#f4f4f0')

        const part = (geo, mat, [sx, sy, sz], [x, y, z], parent) => {
            const m = new THREE.Mesh(geo, mat)
            m.scale.set(sx, sy, sz); m.position.set(x, y, z)
            parent.add(m)
            return m
        }

        const root = new THREE.Group()
        const rig = new THREE.Group()
        root.add(rig)

        // 身體與腳
        part(G.sphere, mBody, [0.4, 0.42, 0.38], [0, 0.4, 0], rig)
        part(G.sphere, animal === 'panda' ? mWhite : mBelly, [0.27, 0.3, 0.2], [0, 0.36, 0.24], rig)
        const footMat = animal === 'panda' ? mPatch : mBody
        part(G.sphere, footMat, [0.11, 0.07, 0.14], [-0.17, 0.06, 0.28], rig)
        part(G.sphere, footMat, [0.11, 0.07, 0.14], [0.17, 0.06, 0.28], rig)

        // 尾巴
        const tail = new THREE.Group(); tail.position.set(0, 0.26, -0.36); rig.add(tail)
        if (animal === 'fox') {
            part(G.sphere, mBody, [0.16, 0.16, 0.3], [0, 0.04, -0.14], tail).rotation.x = -0.5
            part(G.sphere, mWhite, [0.13, 0.13, 0.13], [0, 0.17, -0.38], tail)
        } else if (animal === 'cat') {
            part(G.sphere, mBody, [0.07, 0.07, 0.34], [0, 0.12, -0.2], tail).rotation.x = -0.7
        } else if (animal === 'rabbit') {
            part(G.sphere, mWhite, [0.14, 0.14, 0.14], [0, 0.04, -0.06], tail)
        } else if (animal === 'shiba') {
            const c = part(G.torus, mBody, [0.55, 0.55, 0.55], [0, 0.18, -0.12], tail); c.rotation.y = Math.PI / 2
        } else {
            part(G.sphere, animal === 'panda' ? mPatch : mBody, [0.1, 0.1, 0.1], [0, 0.02, -0.06], tail)
        }

        // 頭
        const head = new THREE.Group(); head.position.set(0, 0.92, 0.02); rig.add(head)
        part(G.sphere, mBody, [0.37, 0.33, 0.35], [0, 0, 0], head)
        if (animal === 'panda') {
            // 黑眼圈
            part(G.sphere, mPatch, [0.095, 0.115, 0.05], [-0.15, 0.03, 0.3], head).rotation.z = 0.5
            part(G.sphere, mPatch, [0.095, 0.115, 0.05], [0.15, 0.03, 0.3], head).rotation.z = -0.5
        }
        const eyeY = 0.04, eyeZ = animal === 'panda' ? 0.33 : 0.31
        const eyes = [-1, 1].map(s => part(G.sphere, mDark, [0.05, 0.06, 0.04], [s * 0.15, eyeY, eyeZ], head))

        // 口鼻
        if (animal === 'fox' || animal === 'shiba') {
            part(G.sphere, animal === 'fox' ? mWhite : mBelly, [0.19, 0.13, 0.17], [0, -0.1, 0.27], head)
            part(G.sphere, mDark, [0.05, 0.04, 0.04], [0, -0.06, 0.42], head)
        } else if (animal === 'bear' || animal === 'panda') {
            part(G.sphere, animal === 'bear' ? mBelly : mWhite, [0.15, 0.11, 0.12], [0, -0.1, 0.29], head)
            part(G.sphere, mDark, [0.05, 0.04, 0.04], [0, -0.06, 0.39], head)
        } else {
            part(G.sphere, mInner, [0.045, 0.035, 0.03], [0, -0.04, 0.33], head)
            if (animal === 'cat') {
                part(G.sphere, mBelly, [0.12, 0.08, 0.1], [0, -0.11, 0.28], head)
            } else {
                part(G.sphere, mWhite, [0.1, 0.08, 0.08], [0, -0.1, 0.29], head)
            }
        }

        // 耳朵
        const ear = (geo, mat, sc, x, y, z, rz, rx = 0) => {
            const m = part(geo, mat, sc, [x, y, z], head); m.rotation.z = rz; m.rotation.x = rx; return m
        }
        if (animal === 'fox') {
            for (const s of [-1, 1]) { ear(G.cone, mBody, [0.13, 0.3, 0.1], s * 0.22, 0.34, -0.02, -s * 0.28); ear(G.cone, mPatch, [0.07, 0.2, 0.06], s * 0.22, 0.32, 0.03, -s * 0.28) }
        } else if (animal === 'cat') {
            for (const s of [-1, 1]) { ear(G.cone, mBody, [0.12, 0.22, 0.08], s * 0.21, 0.31, 0, -s * 0.22); ear(G.cone, mInner, [0.07, 0.14, 0.05], s * 0.21, 0.29, 0.03, -s * 0.22) }
        } else if (animal === 'shiba') {
            for (const s of [-1, 1]) { ear(G.cone, mBody, [0.12, 0.22, 0.09], s * 0.22, 0.3, -0.01, -s * 0.18); ear(G.cone, mBelly, [0.065, 0.14, 0.05], s * 0.22, 0.28, 0.03, -s * 0.18) }
        } else if (animal === 'bear') {
            for (const s of [-1, 1]) { ear(G.sphere, mBody, [0.1, 0.1, 0.07], s * 0.27, 0.25, -0.02, 0); ear(G.sphere, mBelly, [0.055, 0.055, 0.04], s * 0.27, 0.25, 0.03, 0) }
        } else if (animal === 'panda') {
            for (const s of [-1, 1]) ear(G.sphere, mPatch, [0.11, 0.11, 0.07], s * 0.27, 0.26, -0.02, 0)
        } else {
            for (const s of [-1, 1]) { ear(G.sphere, mBody, [0.075, 0.27, 0.06], s * 0.14, 0.5, -0.04, -s * 0.12, -0.12); ear(G.sphere, mInner, [0.04, 0.2, 0.03], s * 0.14, 0.5, -0.01, -s * 0.12, -0.12) }
        }

        // 手臂：肩膀為轉軸，手往下垂
        const arm = (side) => {
            const pivot = new THREE.Group(); pivot.position.set(side * 0.36, 0.58, 0.04); rig.add(pivot)
            part(G.sphere, animal === 'panda' ? mPatch : mBody, [0.085, 0.2, 0.085], [0, -0.17, 0], pivot)
            return pivot
        }
        const armL = arm(-1), armR = arm(1)

        // 發言火把（右手）
        const torch = new THREE.Group(); torch.position.set(0, -0.36, 0.02); armR.add(torch)
        part(G.cyl, mWood, [0.03, 0.34, 0.03], [0, 0.12, 0], torch)
        const flame = part(G.cone, mFlame, [0.09, 0.22, 0.09], [0, 0.4, 0], torch)
        torch.visible = false

        // 身份牌（發牌）：背面朝外，所有人看起來一樣
        const card = new THREE.Group(); card.position.set(0, 0.74, 0.46); card.rotation.x = -0.25; rig.add(card)
        part(G.box, mCardBack, [0.3, 0.4, 0.015], [0, 0, 0.012], card)
        part(G.box, mCard, [0.3, 0.4, 0.015], [0, 0, 0], card)
        card.visible = false

        // 被丟中的效果：番茄汁（留在臉上約 10 秒）、花（插在頭上一陣子）
        const mSplat = lambda('#c81e1e')
        const splat = new THREE.Group(); splat.visible = false; head.add(splat)
        part(G.sphere, mSplat, [0.2, 0.15, 0.03], [0.02, 0.0, 0.335], splat)
        part(G.sphere, mSplat, [0.07, 0.07, 0.03], [-0.17, -0.08, 0.31], splat).rotation.y = -0.4
        part(G.sphere, mSplat, [0.05, 0.09, 0.03], [0.2, 0.08, 0.3], splat).rotation.y = 0.5
        const mPetal = lambda('#ff8fb1'), mPetalCore = lambda('#ffd93d')
        const flower = new THREE.Group(); flower.position.set(-0.2, 0.32, 0.05); flower.visible = false; head.add(flower)
        for (let i = 0; i < 5; i++) {
            const a2 = (i / 5) * Math.PI * 2
            part(G.sphere, mPetal, [0.06, 0.06, 0.03], [Math.cos(a2) * 0.075, Math.sin(a2) * 0.075, 0], flower)
        }
        part(G.sphere, mPetalCore, [0.045, 0.045, 0.035], [0, 0, 0.01], flower)
        flower.rotation.x = -0.5

        // ── 動畫狀態 ────────────────────────────────────────────
        const cur = { lift: 0, pitch: 0, eyes: 1, aLx: -0.3, aLz: -0.12, aRx: -0.3, aRz: 0.12, card: 0, tilt: 0, yaw: 0, py: 0, roll: 0 }
        armR.rotation.order = 'YXZ' // 指人：先抬手臂再繞身體轉向
        let pose = 'idle'
        let headYaw = 0
        let pointYaw = null     // 手指向的方向（相對於角色正面的弧度），null = 不指
        let cross = false       // 雙手交叉（棄票、跳過）
        let opacity = 1
        let emote = null
        let fx = { splat: 0, flower: 0, wobble: 0 }
        let t0 = Math.random() * 10
        let reduced = false

        const api = {
            root, animal,
            get pose() { return pose },
            setReducedMotion(v) { reduced = !!v },
            setPose(p) { if (POSES[p]) pose = p },
            setHeadYaw(rad) { headYaw = clamp(rad, -1.3, 1.3) },        // 轉頭：看向某個座位（呼叫端算好相對角度）
            setPointYaw(rad) { pointYaw = rad == null ? null : clamp(rad, -2.6, 2.6) }, // 指向（開票、狼人提名、神職選人）
            setCross(v) { cross = !!v },
            // 單次動作：raise 舉手、point 指人（opts.yaw）、slam 拍桌、shrug 聳肩、laugh 笑、nod 點頭、shake 搖頭
            playEmote(name, opts = {}) { emote = { name, t: 0, yaw: opts.yaw ?? null } },
            // 被丟中：tomato 番茄汁留臉上 10 秒、slipper 頭歪一下、flower 頭上插朵花
            hit(item) {
                if (item === 'tomato') fx.splat = 10
                else if (item === 'flower') fx.flower = 8
                else if (item === 'slipper' && !reduced) fx.wobble = 0.9
            },
            setOpacity(o) {
                if (o === opacity) return
                opacity = o
                for (const m of mats) {
                    if (m.visible === false) continue
                    m.transparent = o < 1; m.opacity = o; m.depthWrite = o >= 1; m.needsUpdate = true
                }
            },
            // 幽靈：偏藍的發光色（配合半透明）
            setGhostTint(v) {
                for (const m of mats) if (m.emissive) m.emissive.set(v ? '#6f8cff' : '#000000')
            },
            // 回傳這一格是否還在動（用來決定要不要降頻）
            update(dt, time) {
                const P = POSES[pose]
                const k = 9
                cur.lift = damp(cur.lift, P.lift, 8, dt)
                cur.pitch = damp(cur.pitch, P.pitch, 6, dt)
                cur.eyes = damp(cur.eyes, P.eyes, 14, dt)
                const pointing = pointYaw !== null || emote?.name === 'point'
                const aL = cross ? [-1.05, 0.8] : P.aL
                const aR = cross ? [-1.05, -0.8] : pointing ? [-1.5, 0.02] : P.aR
                cur.aLx = damp(cur.aLx, aL[0], k, dt); cur.aLz = damp(cur.aLz, aL[1], k, dt)
                cur.aRx = damp(cur.aRx, aR[0], k, dt); cur.aRz = damp(cur.aRz, aR[1], k, dt)
                cur.card = damp(cur.card, P.card, 10, dt)
                cur.tilt = damp(cur.tilt, P.tilt, 5, dt)
                cur.yaw = damp(cur.yaw, headYaw, 8, dt)
                const pyTarget = emote?.name === 'point' && emote.yaw != null ? emote.yaw : (pointYaw ?? 0)
                cur.py = damp(cur.py, pyTarget, 9, dt)

                let bob = 0, ax = 0, hop = 0
                if (!reduced) {
                    bob = Math.sin((time + t0) * 1.7) * 0.012
                    if (pose === 'speak') ax = Math.sin(time * 5) * 0.12          // 揮火把
                    if (pose === 'cheer') hop = Math.abs(Math.sin(time * 6)) * 0.18
                }
                // 單次動作的疊加量
                let eRx = 0, eRz = 0, eLx = 0, eLz = 0, eHop = 0, ePitch = 0, eYaw = 0, eEyes = 1
                if (emote) {
                    emote.t += dt
                    const e = emote.t, d = emote.name === 'point' ? 2 : emote.name === 'toss' ? 0.85 : 1.6
                    if (e >= d) emote = null
                    else {
                        const env = Math.sin((e / d) * Math.PI)
                        const pulse = reduced ? 0 : 1
                        switch (emote.name) {
                            case 'raise': eRx = (-2.9 - aR[0]) * Math.min(1, env * 2.2); eRz = 0.1 * env; break
                            case 'slam': { const s = Math.abs(Math.sin(e * 7)) * pulse; eRx = -2.2 * s * env - 0.2; eLx = -2.2 * s * env - 0.2; eHop = s * 0.05; break }
                            case 'shrug': eRz = 0.8 * env; eLz = -0.8 * env; eRx = -0.4 * env; eLx = -0.4 * env; break
                            case 'laugh': ePitch = -0.32 * env; eHop = Math.abs(Math.sin(e * 14)) * 0.06 * env * pulse; eEyes = 1 - 0.7 * env; eRx = -0.5 * env; eLx = -0.5 * env; break
                            case 'nod': ePitch = Math.sin(e * 9) * 0.3 * env * pulse + 0.05 * env; break
                            case 'toss': eRx = (-2.7 - aR[0]) * Math.min(1, env * 2.4); eRz = 0.1 * env; break // 丟東西／添柴：右手舉過頭甩出去
                            case 'shake': eYaw = Math.sin(e * 11) * 0.45 * env * pulse; break
                            case 'cheer': eRx = -2.7 * env; eLx = -2.7 * env; eRz = 0.3 * env; eLz = -0.3 * env; eHop = Math.abs(Math.sin(e * 9)) * 0.14 * env; break
                            default: break // point：手臂由上面的 pointing 處理
                        }
                    }
                }
                // 被丟中的效果
                let roll = 0
                if (fx.splat > 0) { fx.splat -= dt; splat.visible = fx.splat > 0; mSplat.transparent = true; mSplat.opacity = Math.min(1, fx.splat / 1.5) }
                if (fx.flower > 0) { fx.flower -= dt; flower.visible = fx.flower > 0 } else flower.visible = false
                if (fx.wobble > 0) { fx.wobble -= dt; roll = Math.sin((0.9 - fx.wobble) * 22) * 0.35 * (fx.wobble / 0.9) }
                cur.roll = damp(cur.roll, roll, 30, dt)

                rig.position.y = cur.lift * 0.42 + bob + hop + eHop
                rig.scale.set(1, 1 + cur.lift * 0.14, 1)
                rig.rotation.z = cur.tilt
                head.rotation.x = cur.pitch + ePitch
                head.rotation.y = cur.yaw + eYaw
                head.rotation.z = cur.roll
                const open = clamp(cur.eyes * eEyes, 0.08, 1)
                eyes[0].scale.y = eyes[1].scale.y = 0.06 * open
                armL.rotation.set(cur.aLx + eLx, 0, cur.aLz + eLz)
                armR.rotation.set(cur.aRx + ax + eRx, cur.py, cur.aRz + eRz)
                card.visible = cur.card > 0.04
                card.scale.setScalar(Math.max(0.01, cur.card))
                torch.visible = P.torch > 0.5
                if (torch.visible) flame.scale.set(0.09, 0.22 * (reduced ? 1 : 0.85 + 0.25 * Math.sin(time * 14 + t0)), 0.09)

                // 還在動：姿勢沒到位、有單次動作、被丟中效果、或本來就在持續動的姿勢
                const settling = Math.abs(cur.lift - P.lift) + Math.abs(cur.pitch - P.pitch) + Math.abs(cur.eyes - P.eyes)
                    + Math.abs(cur.aRx - aR[0]) + Math.abs(cur.aLx - aL[0]) + Math.abs(cur.tilt - P.tilt) + Math.abs(cur.yaw - headYaw)
                    + Math.abs(cur.py - pyTarget) > 0.01
                return settling || !!emote || fx.wobble > 0 || (!reduced && (pose === 'speak' || pose === 'cheer'))
            },
            dispose() {
                mats.forEach(m => m.dispose())
                alive.delete(api)
                root.removeFromParent()
            },
        }
        alive.add(api)
        return api
    }

    return {
        create,
        dispose() { [...alive].forEach(c => c.dispose()); Object.values(G).forEach(g => g.dispose()) },
    }
}

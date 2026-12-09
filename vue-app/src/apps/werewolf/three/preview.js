// 月夜村莊 3D — 大廳的角色預覽（和房間裡用同一套 character.js），一隻角色坐在樹樁上慢慢轉
import * as THREE from 'three'
import { createCharacterKit } from './character.js'

export function createPreview(canvas, opts = {}) {
    const reduced = !!opts.reducedMotion
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30)
    camera.position.set(0, 1.55, 4.1); camera.lookAt(0, 1.0, 0)
    scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x4a4036, 1.6))
    const key = new THREE.DirectionalLight(0xfff0d8, 2.2); key.position.set(2.5, 4, 3.5); scene.add(key)
    const rim = new THREE.PointLight(0xff9a4d, 8, 0, 2); rim.position.set(-2.4, 1.2, -1); scene.add(rim)

    const stumpGeo = new THREE.CylinderGeometry(0.58, 0.68, 0.5, 16)
    const stumpMat = new THREE.MeshLambertMaterial({ color: '#6a4a2e' })
    const topMat = new THREE.MeshLambertMaterial({ color: '#b98a58' })
    const topGeo = new THREE.CylinderGeometry(0.585, 0.585, 0.02, 16)
    const stump = new THREE.Mesh(stumpGeo, stumpMat); stump.position.y = 0.25
    const top = new THREE.Mesh(topGeo, topMat); top.position.y = 0.505
    const stage = new THREE.Group(); stage.add(stump, top); scene.add(stage)

    const kit = createCharacterKit()
    let char = null, key_ = '', disposed = false, last = 0, timer = null

    function setLook(look) {
        const k = `${look?.animal}|${look?.color}`
        if (k === key_) return
        key_ = k
        char?.dispose()
        char = kit.create(look)
        char.setReducedMotion(reduced)
        char.root.position.y = 0.5
        stage.add(char.root)
        draw(0.016, performance.now() / 1000)
    }
    function resize(w, h) {
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(w, h, false)
        camera.aspect = w / h; camera.updateProjectionMatrix()
        draw(0.016, performance.now() / 1000)
    }
    function draw(dt, t) {
        if (disposed) return
        if (char) char.update(dt, t)
        renderer.render(scene, camera)
    }
    function frame(ms) {
        const t = ms / 1000
        if (t - last < 1 / 30) return
        const dt = Math.min(0.1, t - last || 0.016); last = t
        if (!reduced) stage.rotation.y = Math.sin(t * 0.7) * 0.7
        draw(dt, t)
    }
    function start() { if (!timer && !reduced) { timer = true; renderer.setAnimationLoop(frame) } }
    function stop() { timer = null; renderer.setAnimationLoop(null) }
    const onVis = () => { if (document.hidden) stop(); else start() }
    document.addEventListener('visibilitychange', onVis)
    stage.rotation.y = reduced ? -0.35 : 0
    start()

    return {
        setLook, resize,
        dispose() {
            if (disposed) return
            disposed = true; stop()
            document.removeEventListener('visibilitychange', onVis)
            char?.dispose(); kit.dispose()
            ;[stumpGeo, stumpMat, topMat, topGeo].forEach(o => o.dispose())
            renderer.dispose(); renderer.forceContextLoss()
        },
    }
}

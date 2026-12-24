// 劇本殺 — 音色表（合成引擎在 shared/composables/createSoundscape.js）
// 新的環境音：在 AMBIENTS 加一個 key，並把同樣的 key 加進 server/protocol/script-murder.json 的 ambients，
// 劇本的 script.json 就能用 "ambient" 指定。

export const SOUNDS = {
    // 翻線索：紙張抽出的沙沙聲（帶通掃頻）+ 落在桌上的輕拍
    paper: ({ burst }) => {
        burst({ dur: 0.22, vol: 0.22, attack: 0.03, filter: ['bandpass', 1800, 5200], q: 0.7 })
        burst({ t0: 0.05, dur: 0.16, vol: 0.12, attack: 0.02, filter: ['bandpass', 4200, 2600], q: 1.2 })
        burst({ t0: 0.2, dur: 0.07, vol: 0.18, filter: ['lowpass', 900] })
    },
    // 時鐘：滴、答交替（opts.tock 決定哪一聲），木質短促
    tick: ({ tone, burst }, { tock = false } = {}) => {
        const f = tock ? 1500 : 2000
        burst({ dur: 0.025, vol: 0.2, attack: 0.001, filter: ['bandpass', f * 1.6], q: 6 })
        tone({ freq: f, dur: 0.035, vol: 0.06, type: 'triangle', attack: 0.001 })
    },
    // 揭曉兇手：低沉的鼓擊 + 不和諧弦樂和弦長尾
    sting: ({ tone, burst }) => {
        burst({ dur: 0.9, vol: 0.5, attack: 0.005, filter: ['lowpass', 500, 60] })
        tone({ freq: [90, 38], dur: 1.2, vol: 0.55, attack: 0.005 })
        ;[146.8, 155.6, 220, 311.1].forEach((f, i) => tone({ freq: f, t0: 0.04, dur: 2.6 - i * 0.2, vol: 0.07, type: 'sawtooth', attack: 0.06 }))
        tone({ freq: 1244, t0: 0.05, dur: 1.8, vol: 0.03, type: 'sine', attack: 0.3 })
    },
    // 輪到你發言：兩聲柔和的鐘（上行五度），提醒但不刺耳
    turn: ({ tone }) => {
        tone({ freq: 659.3, dur: 0.9, vol: 0.12, type: 'sine', attack: 0.01 })
        tone({ freq: 987.8, t0: 0.16, dur: 1.1, vol: 0.1, type: 'sine', attack: 0.01 })
        tone({ freq: 1975.5, t0: 0.16, dur: 0.5, vol: 0.02, type: 'sine', attack: 0.01 })
    },
    // 開票：一張票落下的輕響
    ballot: ({ tone, burst }) => {
        burst({ dur: 0.06, vol: 0.16, filter: ['bandpass', 2400], q: 2 })
        tone({ freq: [520, 440], dur: 0.12, vol: 0.06, type: 'triangle', attack: 0.002 })
    },
    // 打開聲音時的確認音
    click: ({ tone }) => tone({ freq: [900, 600], dur: 0.06, vol: 0.12, type: 'triangle' }),
}

export const AMBIENTS = {
    // 辦公室：空調低頻（低通的噪音，緩慢起伏）+ 日光燈 120Hz 嗡聲 + 很淡的高頻送風聲
    office(c, out, { noiseBuffer }) {
        const src = c.createBufferSource()
        src.buffer = noiseBuffer()
        src.loop = true
        const lp = c.createBiquadFilter()
        lp.type = 'lowpass'
        lp.frequency.value = 260
        const lpGain = c.createGain()
        lpGain.gain.value = 0.32
        src.connect(lp).connect(lpGain).connect(out)

        const hp = c.createBiquadFilter()
        hp.type = 'bandpass'
        hp.frequency.value = 3000
        hp.Q.value = 0.5
        const hiss = c.createGain()
        hiss.gain.value = 0.012
        src.connect(hp).connect(hiss).connect(out)

        // 空調氣流慢慢起伏
        const lfo = c.createOscillator()
        const lfoGain = c.createGain()
        lfo.frequency.value = 0.07
        lfoGain.gain.value = 70
        lfo.connect(lfoGain).connect(lp.frequency)

        const hum = c.createOscillator()
        hum.frequency.value = 120
        const hum2 = c.createOscillator()
        hum2.frequency.value = 240
        const humGain = c.createGain()
        humGain.gain.value = 0.012
        const hum2Gain = c.createGain()
        hum2Gain.gain.value = 0.004
        hum.connect(humGain).connect(out)
        hum2.connect(hum2Gain).connect(out)

        return [src, lfo, hum, hum2]
    },
}

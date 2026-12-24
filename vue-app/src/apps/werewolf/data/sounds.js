// 月夜村莊 — 音色表（合成引擎在 shared/composables/createSoundscape.js）
// 注意：音效只能依「公開的階段／回合開始」觸發，絕不能依角色的行動（做了什麼、有沒有做）而不同，
// 否則會洩漏誰有能力。夜晚各回合的開場音（step_*）在回合開始時全員同步播放，與行動無關。

// 敲擊聲：一開始就是最大聲，濾波不加重
const HARD = { attack: 0, q: 1 }

export const SOUNDS = {
    // 翻牌 / 紙張
    flip: ({ tone, burst }) => { burst({ ...HARD, dur: 0.12, vol: 0.25, filter: ['highpass', 2500] }); tone({ freq: [500, 260], dur: 0.1, vol: 0.12, type: 'triangle' }) },
    // 點選座位
    select: ({ tone }) => tone({ freq: 660, dur: 0.07, vol: 0.12, type: 'triangle' }),
    // 倒數最後五秒
    tick: ({ tone }) => tone({ freq: 1200, dur: 0.05, vol: 0.14, type: 'square' }),
    // 入夜：低沉的狼嚎（滑音 + 顫音）
    night: ({ tone }) => {
        tone({ freq: [260, 520], dur: 0.7, vol: 0.22, type: 'sawtooth', attack: 0.25 })
        tone({ freq: [520, 300], t0: 0.7, dur: 1.1, vol: 0.2, type: 'sawtooth', attack: 0.05 })
        tone({ freq: [262, 150], t0: 0.7, dur: 1.1, vol: 0.1, type: 'sine', attack: 0.05 })
    },
    // 夜晚各回合開場音：只在回合「開始」時播，全員同步、與有沒有行動無關（不洩漏誰有能力、做了什麼）
    // 守衛：盾牌金屬撞擊 + 回響
    step_guard: ({ tone, burst }) => {
        burst({ ...HARD, dur: 0.09, vol: 0.35, filter: ['highpass', 3000] })
        tone({ freq: 392, dur: 0.9, vol: 0.2, type: 'square' })
        tone({ freq: 588, t0: 0.02, dur: 0.7, vol: 0.12, type: 'triangle' })
        tone({ freq: 784, t0: 0.02, dur: 0.5, vol: 0.08, type: 'sine' })
    },
    // 狼人：低吼 + 短嚎
    step_wolves: ({ tone, burst }) => {
        burst({ ...HARD, dur: 0.5, vol: 0.3, filter: ['lowpass', 260] })
        tone({ freq: [110, 80], dur: 0.5, vol: 0.28, type: 'sawtooth', attack: 0.08 })
        tone({ freq: [330, 620], t0: 0.45, dur: 0.5, vol: 0.2, type: 'sawtooth', attack: 0.15 })
        tone({ freq: [620, 360], t0: 0.95, dur: 0.8, vol: 0.18, type: 'sawtooth', attack: 0.03 })
    },
    // 女巫：藥水冒泡 + 閃光
    step_witch: ({ tone }) => {
        ;[0, 0.11, 0.2, 0.34, 0.44, 0.55].forEach((t0, i) => tone({ freq: [260 + i * 70, 520 + i * 110], t0, dur: 0.1, vol: 0.18, type: 'sine' }))
        ;[1319, 1760, 2093].forEach((f, i) => tone({ freq: f, t0: 0.65 + i * 0.07, dur: 0.5, vol: 0.09, type: 'triangle' }))
    },
    // 預言家：水晶球鈴音
    step_seer: ({ tone }) => {
        ;[1568, 2093, 2637].forEach((f, i) => tone({ freq: f, t0: i * 0.12, dur: 1.1, vol: 0.12, type: 'sine', attack: 0.02 }))
        tone({ freq: [2000, 3000], t0: 0.3, dur: 0.6, vol: 0.05, type: 'sine', attack: 0.2 })
    },
    // 天亮：清亮的上行鈴聲
    dawn: ({ tone }) => [784, 988, 1319].forEach((f, i) => tone({ freq: f, t0: i * 0.16, dur: 0.7, vol: 0.2, type: 'triangle' })),
    // 輪到我發言
    turn: ({ tone }) => { tone({ freq: 880, dur: 0.18, vol: 0.2, type: 'triangle' }); tone({ freq: 1175, t0: 0.12, dur: 0.3, vol: 0.2, type: 'triangle' }) },
    // 搗亂者任務：俏皮的兩聲
    prank: ({ tone }) => { tone({ freq: [500, 800], dur: 0.12, vol: 0.18, type: 'square' }); tone({ freq: [800, 500], t0: 0.14, dur: 0.18, vol: 0.18, type: 'square' }) },
    // 過麥：清脆的木魚 + 輕鈴（有人說完、換下一位）
    pass: ({ tone }) => { tone({ freq: [900, 520], dur: 0.09, vol: 0.28, type: 'triangle' }); tone({ freq: 1568, t0: 0.08, dur: 0.45, vol: 0.12, type: 'sine' }) },
    // 入夜前的 3-2-1 緩衝：短促低音（所有人同步）
    count: ({ tone }) => tone({ freq: 520, dur: 0.12, vol: 0.22, type: 'triangle' }),
    // 投票階段開始 / 投下票
    vote: ({ tone, burst }) => { tone({ freq: [160, 60], dur: 0.25, vol: 0.4 }); burst({ ...HARD, dur: 0.06, vol: 0.12, filter: ['lowpass', 800] }) },
    // 放逐：沉重的鐘
    exile: ({ tone }) => { tone({ freq: 110, dur: 1.4, vol: 0.35 }); tone({ freq: 165, dur: 1.2, vol: 0.18, type: 'triangle' }) },
    // 獵人開槍
    shot: ({ tone, burst }) => { burst({ ...HARD, dur: 0.4, vol: 0.5, filter: ['lowpass', 3000] }); tone({ freq: [220, 40], dur: 0.35, vol: 0.4 }) },
    // 勝利 / 失敗
    win: ({ tone }) => [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, t0: i * 0.14, dur: 0.6, vol: 0.2, type: 'triangle' })),
    lose: ({ tone }) => [392, 330, 262, 196].forEach((f, i) => tone({ freq: f, t0: i * 0.22, dur: 0.8, vol: 0.2, type: 'triangle' })),
}

// 風：低通濾過的噪音，緩慢起伏；另外隨機間隔播一小串 critter（蟲鳴／鳥鳴）
const wind = ({ cutoff, volume, sway, critter }) => (c, out, { noiseBuffer, tone }) => {
    const src = c.createBufferSource()
    const lp = c.createBiquadFilter()
    const g = c.createGain()
    src.buffer = noiseBuffer()
    src.loop = true
    lp.type = 'lowpass'
    lp.frequency.value = cutoff
    g.gain.value = volume
    src.connect(lp).connect(g).connect(out)

    const lfo = c.createOscillator()
    const lfoGain = c.createGain()
    lfo.frequency.value = 0.12
    lfoGain.gain.value = sway
    lfo.connect(lfoGain).connect(lp.frequency)

    let timer = null
    const loop = () => {
        try { critter(tone) } catch { /* 合成失敗不影響遊戲 */ }
        timer = setTimeout(loop, 1800 + Math.random() * 3500)
    }
    timer = setTimeout(loop, 800)

    return { sources: [src, lfo], stop: () => clearTimeout(timer) }
}

export const AMBIENTS = {
    // 夜：低沉的風 + 蟲鳴（一串快速的高頻短音）
    night: wind({
        cutoff: 380, volume: 0.28, sway: 120,
        critter: (tone) => {
            const n = 3 + Math.floor(Math.random() * 4)
            for (let i = 0; i < n; i++) tone({ freq: 4300 + Math.random() * 300, t0: i * 0.09, dur: 0.05, vol: 0.05 })
        },
    }),
    // 晝：微風 + 鳥鳴（兩三個上揚的短音）
    day: wind({
        cutoff: 700, volume: 0.14, sway: 200,
        critter: (tone) => {
            const base = 2200 + Math.random() * 900
            const n = 2 + Math.floor(Math.random() * 2)
            for (let i = 0; i < n; i++) tone({ freq: [base, base * 1.35], t0: i * 0.16, dur: 0.12, vol: 0.06 })
        },
    }),
}

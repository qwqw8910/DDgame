// 月夜村莊 — 音效／環境音：全 App 共用一份（音色與「音效不能洩漏誰有能力」的規則在 data/sounds.js）
import { createSoundscape } from '@/shared/composables/createSoundscape.js'
import { SOUNDS, AMBIENTS } from '../data/sounds.js'

const sound = createSoundscape({
    prefKey: 'ww-sound',
    sounds: SOUNDS,
    ambients: AMBIENTS,
    defaults: { ambientVol: 0.5 },
    confirmSound: 'select',
    // 音色是照沒有壓縮器調的；環境音跟著日夜立刻切換
    compress: false,
    fadeIn: 0,
    fadeOut: 0.5,
})

export const useWwSound = () => sound

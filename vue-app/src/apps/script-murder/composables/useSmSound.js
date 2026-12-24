// 劇本殺 — 音效／環境音：全 App 共用一份（音色在 data/sounds.js）
// 注意：音效只能依「自己看得到的事」或「全員同步的階段」觸發，不能因為別人翻了什麼而出聲，免得洩漏資訊。
import { createSoundscape } from '@/shared/composables/createSoundscape.js'
import { SOUNDS, AMBIENTS } from '../data/sounds.js'

const sound = createSoundscape({ prefKey: 'sm-sound', sounds: SOUNDS, ambients: AMBIENTS })

export const useSmSound = () => sound

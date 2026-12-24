import { watch } from 'vue'

// 換步驟（換局、換階段、換幕、換步驟）時呼叫 onChange(view)；剛拿到第一份視圖（進房、重新整理、重連）也算一次
// 劇情與必說裡換下一項不算，免得打斷正在看手冊的人
export function useSmStepChange(view, onChange) {
    const key = () => (view.value ? `${view.value.gameNo}|${view.value.phase}|${view.value.actIndex}|${view.value.step}` : null)
    watch(key, (k) => { if (k) onChange(view.value) }, { immediate: true })
}

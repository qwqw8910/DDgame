// 複製文字到剪貼簿；不支援或被拒時改用 window.prompt 讓使用者手動複製。回傳是否自動複製成功
export async function copyText(text, promptLabel = '複製這段話：') {
    try {
        await navigator.clipboard.writeText(text)
        return true
    } catch {
        window.prompt(promptLabel, text)
        return false
    }
}

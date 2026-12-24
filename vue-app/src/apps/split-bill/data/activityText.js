// 歷史紀錄的顯示文字
export function describeActivity(a, nameOf) {
    const who = nameOf(a.actor)
    const title = a.after?.title ?? a.before?.title ?? ''
    switch (a.action) {
        case 'expense.add': return `${who} 新增支出「${title}」`
        case 'expense.update': return `${who} 修改支出「${title}」`
        case 'expense.delete': return `${who} 刪除了一筆支出`
        case 'expense.restore': return `${who} 復原了一筆支出`
        case 'rate.set': return `${who} 將 ${a.after?.currency} 匯率改為 ${a.after?.rate}`
        case 'rate.refresh': return `${who} 將 ${a.after?.currency} 匯率重置為最新（${a.after?.rate}）`
        case 'room.base-currency': return `${who} 將結算幣別改為 ${a.after?.currency}`
        case 'room.rename': return `${who} 將帳本命名為「${a.after?.name ?? ''}」`
        case 'member.join': return `${who} 加入了帳本`
        case 'member.leave': return `${who} 離開了帳本`
        case 'member.kick': return `${who} 被移除`
        case 'member.add-virtual': return `${who} 新增了成員「${a.after?.name ?? ''}」`
        case 'member.remove-virtual': return `${who} 移除了成員「${a.after?.name ?? ''}」`
        default: return `${who}：${a.action}`
    }
}

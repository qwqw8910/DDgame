// 「依成員篩選」下拉選單的選項（支出、歷史紀錄共用）；'' = 所有成員
export const memberFilterOptions = members => [
  { value: '', label: '所有成員' },
  ...members.map(m => ({ value: m.id, label: m.name + (m.leftAt ? '（已離開）' : '') })),
]

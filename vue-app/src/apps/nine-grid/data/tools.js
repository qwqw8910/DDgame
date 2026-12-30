// 工具的順序就是快捷鍵：數字鍵 1、2、3、4
export const TOOLS = [
  { id: 'pen', name: '畫筆' }, { id: 'fill', name: '填色' }, { id: 'eraser', name: '橡皮擦' }, { id: 'pick', name: '吸色' },
]

// 顏色與粗細。存進步驟的是色碼與數字，之後增減都不影響舊資料
export const PALETTE = [
  { hex: '#17181c', name: '黑' }, { hex: '#7a8190', name: '灰' },
  { hex: '#8b5a2b', name: '咖啡' }, { hex: '#e63946', name: '紅' },
  { hex: '#ff8a1f', name: '橘' }, { hex: '#ffd23f', name: '黃' },
  { hex: '#2fa84f', name: '綠' }, { hex: '#1d6fe8', name: '藍' },
  { hex: '#ffffff', name: '白' }, { hex: '#c9ced8', name: '淺灰' },
  { hex: '#f2c9a1', name: '膚色' }, { hex: '#f59bb0', name: '粉紅' },
  { hex: '#c2255c', name: '桃紅' }, { hex: '#7b4bc4', name: '紫' },
  { hex: '#9bd770', name: '淺綠' }, { hex: '#7cc8f5', name: '天空藍' },
]

// 單位同座標：格子邊長 = 1024
export const WIDTHS = [
  { w: 7, name: '細' }, { w: 15, name: '中' }, { w: 32, name: '粗' }, { w: 72, name: '特粗' },
]

// 第一個畫面的交接：app 先掛在看不到的狀態下排版，字型到了才露出來並拿掉 index.html 的載入畫面。
// 否則會先用系統字型畫出來，字型套用時文字跳一下。
const FONT_WAIT_MS = 600 // 網路太慢就不等了，先顯示

export function mountThenReveal(app, router) {
  const root = document.getElementById('app')
  root.style.opacity = '0' // 不用 visibility:hidden，那會讓進頁面時的自動聚焦失效
  holdBootCover(router)
  app.mount(root)
  const timeout = new Promise((done) => setTimeout(done, FONT_WAIT_MS))
  Promise.race([fontsReady().catch(() => {}), timeout]).then(() => {
    root.style.opacity = ''
    document.getElementById('boot')?.remove()
  })
}

async function fontsReady() {
  // index.html 的字型樣式表用 media="print" 在背景下載，套用後才改成 all
  const sheet = document.querySelector('link[data-fonts]')
  if (sheet && sheet.media !== 'all') {
    await new Promise((done) => {
      sheet.addEventListener('load', done, { once: true })
      sheet.addEventListener('error', done, { once: true })
    })
  }
  void document.body.offsetHeight // 排版一次，瀏覽器才知道這一頁要抓哪些字型
  await document.fonts.ready
}

// 掛上 app 到露出來的這段時間，載入畫面維持現在的樣子
function holdBootCover(router) {
  const boot = document.getElementById('boot')
  if (!boot) return
  // 還看不到：就不讓它在等字型的途中淡入、又馬上被拿掉
  if (Number(getComputedStyle(boot).opacity) === 0) { boot.style.animation = 'none'; return }
  // 慢網路、已經看得到：第一頁的「連線中」直接顯示，不再延遲淡入；換到別的頁面就恢復
  const html = document.documentElement
  html.classList.add('boot-seen')
  const stop = router.afterEach((to, from) => {
    if (to.path === from.path) return
    html.classList.remove('boot-seen')
    stop()
  })
}

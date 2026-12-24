# DDgame

- 專案結構與規範：`docs/STRUCTURE.md`（新增 App、元件、共用工具前先看）
- 劇本殺：要改什麼、檔案在哪，先看 `docs/script-murder/code-map.md`；待辦與必守規則在 `docs/script-murder/next-steps.md`
- 一個檔案一個職責，盡量在 200 行以內。跨 App 會用到的放 `vue-app/src/shared/`
- 後端測試在 `server/` 執行：`npm run test:unit`；單一遊戲：`node --test tests/unit/<模組>/*.test.js`

'use strict';

// 九宮格失控修復 — 規則彙整（純函式）；分檔見 logic/
module.exports = {
  ...require('../lib/gameError'),
  ...require('./logic/phases'),
  ...require('./logic/notes'),
  ...require('./logic/view'),
  ...require('./logic/votes'),
};

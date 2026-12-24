'use strict';

// ================================================================
//  月夜村莊（狼人殺）— 純遊戲邏輯（不碰 socket / DB，方便單元測試）
//
//  規則來源：docs/werewolf-spec.md
//  由伺服器擔任「法官」：夜晚依固定順序喚醒角色、結算、計時、計票、判勝負。
//
//  狀態機（phase）：
//    lobby → dealing → night(多步驟) → dawn → [lastwords / hunter …] → speak → vote
//      → [pk → vote(第二輪)] → exile → [lastwords / hunter …] → night … → finished
//
//  所有「時間到」與「提早完成」都走同一個 advance()：呼叫端（index.js）只負責
//  依 game.endsAt 排程計時器，並在狀態變動後推送各玩家專屬的 buildView()。
//
//  暫定規則（集中於 logic/rules.js，可改）見 docs/werewolf-spec.md 4.6。
// ================================================================

//  實作分在 logic/ 底下；本檔只彙整對外 API。

const { GameError } = require('../lib/gameError');
const { shuffle } = require('../lib/shuffle');
const {
  MIN_PLAYERS, BOARD_SIZES, BOARDS, ROLES, PRANK_TEXT_MAX, NIGHT_ORDER, SPEAK_CHOICES, NIGHT_STEP_CHOICES, WIN_MODES,
  config, THROW_MODES, GHOST_CHAT_CAP,
} = require('./logic/rules');
const { seatOf, aliveSeats, holdersOf, currentStep, currentSpeakerId, voterIds } = require('./logic/seats');
const {
  isBotId, LOOK_ANIMALS, LOOK_COLORS, setLook, removeLook, normalizeSettings, createLobby, resetToLobby, setSettings,
  addBots, removeBots,
} = require('./logic/lobby');
const { prankVerdict } = require('./logic/prank');
const { winModeFor, startGame } = require('./logic/deal');
const { checkWin } = require('./logic/result');
const { nightStepsFor, beginNight, nightAct, nightGuess, wolfChat } = require('./logic/night');
const { confirmRole, setPrank, endLastWords, hunterShoot, endSpeech, castVote, playerLeft, advance } = require('./logic/flow');
const { isGhost, buildView } = require('./logic/view');

module.exports = {
  MIN_PLAYERS, BOARD_SIZES, BOARDS, ROLES, PRANK_TEXT_MAX, NIGHT_ORDER, SPEAK_CHOICES, NIGHT_STEP_CHOICES, WIN_MODES,
  config, GameError, shuffle, isBotId, THROW_MODES, GHOST_CHAT_CAP, isGhost,
  LOOK_ANIMALS, LOOK_COLORS, setLook, removeLook,
  normalizeSettings, createLobby, resetToLobby, setSettings, addBots, removeBots,
  seatOf, aliveSeats, holdersOf, currentStep, currentSpeakerId, voterIds, winModeFor, nightStepsFor,
  startGame, confirmRole, setPrank, beginNight, nightAct, nightGuess, prankVerdict, wolfChat, endLastWords, hunterShoot, endSpeech, castVote,
  checkWin, playerLeft, advance, buildView,
};

'use strict';

// 狼人殺遊戲邏輯：夜晚依序行動、預測、狼人頻道

const { GameError } = require('../../lib/gameError');
const { NIGHT_ORDER, WOLF_CHAT_MAX, WOLF_CHAT_CAP, config, ms } = require('./rules');
const { seatOf, roleOf, currentStep, targetAlive } = require('./seats');
const { resolveNight } = require('./dawn');

function nightStepsFor(board) {
  return NIGHT_ORDER.filter(n => (board[n.role] ?? 0) > 0);
}

// 每個步驟的固定時長；狼人步驟多給討論時間。步驟時長不看有沒有人持有該角色，全員一致
function nightStepMs(game, rng = Math.random, stepName = null) {
  const extra = stepName === 'wolves' ? config.wolfStepExtraSeconds : 0;
  return ms(game.settings.nightStepSeconds + extra) + Math.floor(rng() * config.nightJitterMs * config.timeScale);
}

// ── 夜晚 ────────────────────────────────────────────────────────
function beginNight(game, rng = Math.random, now = Date.now()) {
  game.round += 1;
  const steps = nightStepsFor(game.board);
  game.night = {
    steps,                    // [{ step, role }]
    idx: 0,
    marks: {},                // 狼人提名：wolfId → targetId
    guardTarget: null,
    wolfTarget: null,
    witchSave: false,
    witchPoison: null,
    seerTarget: null,
    picks: {},                // 幽靈夜視用：actorId → { step, act, target }（只在 buildView 給幽靈）
    acted: {},                // `${step}:${playerId}` → true（鎖定已行動）
    guesses: {},              // 夜間預測：playerId → 猜今晚出局的人（只存伺服器，不廣播）
    startsAt: now + ms(config.nightPreludeSeconds), // 緩衝倒數結束 = 第一步開始
  };
  game.phase = 'night';
  game.endsAt = game.night.startsAt + nightStepMs(game, rng, steps[0]?.step);
}

function assertNightActor(game, playerId, stepName) {
  if (game.phase !== 'night') throw new GameError('BAD_PHASE', '現在不是夜晚');
  const cur = currentStep(game);
  if (!cur || cur.step !== stepName) throw new GameError('BAD_STEP', '還沒輪到你，或你的行動時間已過');
  const s = seatOf(game, playerId);
  if (!s || !s.alive || s.role !== cur.role) throw new GameError('FORBIDDEN', '你現在不能行動');
  return s;
}

// payload：守衛 { target } / 狼人 { target }（可改、null = 取消提名）/ 預言家 { target }
//          女巫 { save:true } 或 { poison:id } 或 { skip:true }
function nightAct(game, playerId, payload = {}) {
  const cur = currentStep(game);
  const step = cur?.step;
  const night = game.night;
  if (step === 'wolves') {
    assertNightActor(game, playerId, 'wolves');
    const target = payload.target ?? null;
    if (target !== null) targetAlive(game, target);
    if (target === null) { delete night.marks[playerId]; delete night.picks[playerId]; }
    else { night.marks[playerId] = target; night.picks[playerId] = { step, act: 'kill', target }; }
    return;
  }

  const actor = assertNightActor(game, playerId, step);
  const lockKey = `${step}:${playerId}`;
  if (night.acted[lockKey]) throw new GameError('ALREADY_ACTED', '你這一晚已經行動過了');

  if (step === 'guard') {
    if (payload.skip) { night.acted[lockKey] = true; night.picks[playerId] = { step, act: 'skip', target: null }; return; }
    targetAlive(game, payload.target);
    if (payload.target === game.lastGuard) throw new GameError('GUARD_REPEAT', '不能連續兩晚守護同一個人');
    night.guardTarget = payload.target;
    night.picks[playerId] = { step, act: 'guard', target: payload.target };
  } else if (step === 'seer') {
    if (payload.skip) { night.acted[lockKey] = true; night.picks[playerId] = { step, act: 'skip', target: null }; return; }
    targetAlive(game, payload.target);
    if (payload.target === actor.id) throw new GameError('BAD_TARGET', '不能查驗自己');
    night.seerTarget = payload.target;
    night.picks[playerId] = { step, act: 'check', target: payload.target };
    const isWolf = roleOf(game, payload.target) === 'wolf';
    (game.seerLog[actor.id] ??= []).push({ round: game.round, targetId: payload.target, isWolf });
  } else if (step === 'witch') {
    if (payload.skip) { night.acted[lockKey] = true; night.picks[playerId] = { step, act: 'skip', target: null }; return; }
    if (payload.save && payload.poison) throw new GameError('ONE_POTION', '同一晚只能使用一瓶藥');
    if (payload.save) {
      if (!game.witch.antidote) throw new GameError('NO_POTION', '解藥已經用完了');
      if (!night.wolfTarget) throw new GameError('BAD_TARGET', '今晚沒有人被襲擊');
      if (night.wolfTarget === actor.id && game.round > config.witchSelfSaveRound) {
        throw new GameError('NO_SELF_SAVE', '只有第一晚可以自救');
      }
      night.witchSave = true;
      night.picks[playerId] = { step, act: 'save', target: night.wolfTarget };
    } else if (payload.poison) {
      if (!game.witch.poison) throw new GameError('NO_POTION', '毒藥已經用完了');
      targetAlive(game, payload.poison);
      if (payload.poison === actor.id) throw new GameError('BAD_TARGET', '不能毒自己');
      night.witchPoison = payload.poison;
      night.picks[playerId] = { step, act: 'poison', target: payload.poison };
    } else {
      throw new GameError('BAD_ACTION', '請選擇救人、下毒或跳過');
    }
  }
  night.acted[lockKey] = true;
}

function tallyWolfTarget(game, rng) {
  const counts = {};
  for (const [wolfId, t] of Object.entries(game.night.marks)) {
    const w = seatOf(game, wolfId);
    if (!w || !w.alive || !seatOf(game, t)?.alive) continue;
    counts[t] = (counts[t] ?? 0) + 1;
  }
  const entries = Object.entries(counts);
  if (!entries.length) return null;
  const top = Math.max(...entries.map(([, c]) => c));
  const tied = entries.filter(([, c]) => c === top).map(([id]) => id);
  return tied.length === 1 ? tied[0] : tied[Math.floor(rng() * tied.length)];
}

function endNightStep(game, rng, now) {
  const night = game.night;
  if (currentStep(game).step === 'wolves') night.wolfTarget = tallyWolfTarget(game, rng);
  night.idx += 1;
  if (night.idx < night.steps.length) {
    game.endsAt = now + nightStepMs(game, rng, night.steps[night.idx].step);
  } else {
    resolveNight(game, now);
  }
}

// ── 夜間預測小遊戲 ───────────────────────────────────────────────
// 所有人（含死者、沒有技能的人）都可以猜「今晚誰會出局」，純娛樂。
// target = null 表示取消。預測只存伺服器、只回給本人，不影響夜晚結算。
function nightGuess(game, playerId, target) {
  if (game.phase !== 'night') throw new GameError('BAD_PHASE', '只有夜晚能預測');
  const s = seatOf(game, playerId);
  if (!s || s.left) throw new GameError('FORBIDDEN', '你不在這一局');
  if (target === null || target === undefined) { delete game.night.guesses[playerId]; return; }
  targetAlive(game, target);
  game.night.guesses[playerId] = target;
}

// ── 狼人頻道 ────────────────────────────────────────────────────
function wolfChat(game, playerId, text, now = Date.now()) {
  if (!game.settings.wolfChat) throw new GameError('FORBIDDEN', '本局沒有開啟狼人頻道');
  if (game.phase !== 'night') throw new GameError('BAD_PHASE', '只有夜晚能使用狼人頻道');
  const s = seatOf(game, playerId);
  if (!s || s.role !== 'wolf') throw new GameError('FORBIDDEN', '你不是狼人');
  const t = String(text ?? '').trim().slice(0, WOLF_CHAT_MAX);
  if (!t) return null;
  const msg = { id: game.wolfChat.length + 1, round: game.round, from: playerId, text: t, at: now };
  game.wolfChat.push(msg);
  if (game.wolfChat.length > WOLF_CHAT_CAP) game.wolfChat.shift();
  return msg;
}

module.exports = {
  nightStepsFor, beginNight, nightAct, endNightStep, nightGuess, wolfChat,
};

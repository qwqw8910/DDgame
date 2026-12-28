'use strict';

// 劇本殺引擎 — 流程推進：步驟、換幕、計時、準備
//   advance()        跳過整個步驟（房主強制、全員準備）
//   nextBriefItem()  劇情與必說往下一項
//   tick()           計時到點

const P = require('../../protocol/script-murder.json');
const { GameError, scriptOf, isPlayer, currentAct, pointsMax, briefItem } = require('./state');
const { buildBrief, enterBriefItem, flushBriefClues } = require('./brief');
const { finish } = require('./vote');

// 搜證、階段投票要寫 true 才有；討論預設都有，寫 discuss: false 才跳過（例如只有自我介紹的序幕）
function stepsOf(act) {
  const has = { search: !!act.search, discuss: act.discuss !== false, poll: !!act.poll };
  return P.steps.filter(s => has[s] ?? true);
}

function stepDuration(act, step) {
  if (step === 'search') return act.searchSec ?? 300;
  if (step === 'discuss') return act.discussSec ?? 600;
  if (step === 'poll') return P.pollSec;
  return null;
}

function enterStep(game, step, now) {
  game.step = step;
  game.ready = {};
  const sec = stepDuration(currentAct(game), step);
  game.endsAt = sec ? now + sec * 1000 : null;
}

function enterAct(game, index, now) {
  const script = scriptOf(game);
  game.phase = 'act';
  game.actIndex = index;
  const act = script.acts[index];
  // 搜證點每幕重置
  for (const pid of Object.keys(game.roleOf)) {
    game.points[pid] = pointsMax(game, pid);
  }
  // 本幕直接私發的線索（公開的道具改在 brief 裡逐一公布）
  for (const c of script.clues) {
    if (c.act !== index || game.clues[c.id]) continue;
    if (c.privateTo) game.clues[c.id] = { owner: game.playerOf[c.privateTo] ?? null, public: false, act: index };
  }
  enterStep(game, 'brief', now);
  game.brief = buildBrief(game, act, index);
  if (game.brief.length) enterBriefItem(game, 0, now);
  else advance(game, now);
}

function nextBriefItem(game, now = Date.now()) {
  if (!briefItem(game)) throw new GameError('BAD_PHASE', '現在不是劇情與必說');
  const i = game.briefIdx + 1;
  if (i >= game.brief.length) return advance(game, now);
  enterBriefItem(game, i, now);
}

// 計時到點：brief 只往下一項，其他步驟整步往下
function tick(game, now = Date.now()) {
  return briefItem(game) ? nextBriefItem(game, now) : advance(game, now);
}

function enterVote(game, now) {
  game.phase = 'vote';
  game.step = null;
  game.ready = {};
  game.votes = {};
  game.endsAt = now + P.voteSec * 1000;
}

// 進到下一步（計時到、全員準備、房主強制）
function advance(game, now = Date.now()) {
  const script = scriptOf(game);
  if (game.phase === 'reading') return enterAct(game, 0, now);
  if (game.phase === 'act') {
    if (game.step === 'brief') flushBriefClues(game);
    const steps = stepsOf(currentAct(game));
    const i = steps.indexOf(game.step);
    if (i >= 0 && i < steps.length - 1) return enterStep(game, steps[i + 1], now);
    if (game.actIndex < script.acts.length - 1) return enterAct(game, game.actIndex + 1, now);
    return enterVote(game, now);
  }
  if (game.phase === 'vote') return finish(game);
  throw new GameError('BAD_PHASE', '現在不能進到下一步');
}

function extend(game, now = Date.now()) {
  if (game.phase !== 'act' || !['search', 'discuss'].includes(game.step) || !game.endsAt) {
    throw new GameError('BAD_PHASE', '現在不能延長時間');
  }
  game.endsAt = Math.max(game.endsAt, now) + P.extendSec * 1000;
}

function setReady(game, pid, ready, now = Date.now()) {
  if (!isPlayer(game, pid)) throw new GameError('NOT_PLAYER', '只有玩家可以這樣做');
  if (!['reading', 'act'].includes(game.phase)) throw new GameError('BAD_PHASE', '現在不用按準備');
  // 輪流發言：只有輪到的人按「我說完了」才算，按了直接換下一位
  const it = briefItem(game);
  if (it?.kind === 'speak') {
    if (pid !== it.playerId) throw new GameError('NOT_YOUR_TURN', '還沒輪到你發言');
    if (ready) nextBriefItem(game, now);
    return;
  }
  if (ready) game.ready[pid] = true;
  else delete game.ready[pid];
}

// 在線玩家都準備好了嗎？（沒有在線玩家時不算）
function allReady(game, onlineIds) {
  const online = onlineIds.filter(id => isPlayer(game, id));
  return online.length > 0 && online.every(id => game.ready[id]);
}

module.exports = { stepsOf, advance, tick, nextBriefItem, extend, setReady, allReady };

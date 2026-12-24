'use strict';

// ================================================================
//  劇本殺 — 每人視圖（隱藏資訊的唯一出口）
//
//  原則：劇本全文只在後端。這裡依「看的人是誰、現在第幾幕」裁切：
//    - 角色陣營、別人的手冊、還沒解鎖的必說、別人持有的線索內容、真相 → 不送
//    - 誰扮演哪個角色是公開的（劇本殺本來就知道誰演誰），只有陣營是秘密
// ================================================================

const E = require('./engine');
const S = require('./scripts');

// kind：文件種類（決定前端用哪種版型），head／rows／hand：版型用的結構化內容（見 docs/script-murder-spec.md 第 3 節）
function clueCard(c) {
  return {
    id: c.id, title: c.title, kind: c.kind ?? 'object', head: c.head ?? null, text: c.text,
    rows: c.rows ?? null, hand: c.hand ?? null, image: c.image ?? null, location: c.location ?? null, deepOf: c.deepOf ?? null,
  };
}

// 這張卡的深入調查狀態：none（沒有）／available（可查）／taken（被查走）／later（之後的幕才查得到）
function deepState(game, script, clueId) {
  const child = script.clues.find(c => c.deepOf === clueId);
  if (!child) return 'none';
  if (game.clues[child.id]) return 'taken';
  return child.act > game.actIndex ? 'later' : 'available';
}

function buildClues(game, script, viewerId, reveal) {
  const out = [];
  for (const c of script.clues) {
    const st = game.clues[c.id];
    if (st) {
      const visible = reveal || st.public || (viewerId && st.owner === viewerId);
      if (visible) {
        out.push({ ...clueCard(c), owner: st.owner, public: st.public, act: st.act, deep: deepState(game, script, c.id) });
      } else if (!c.privateTo) {
        // 別人持有：只知道標題、地點、誰拿走了
        out.push({ id: c.id, title: c.title, location: c.location ?? null, deepOf: c.deepOf ?? null, owner: st.owner, taken: true });
      }
    } else if (game.phase === 'act' && game.step === 'search' && E.isSearchable(game, c)) {
      // 還沒翻的卡只在搜證步驟列出（劇情與必說時先不擺出來）
      out.push({ id: c.id, title: c.title, location: c.location, available: true });
    }
  }
  return out;
}

function countBallots(ballots = {}) {
  const counts = {};
  for (const roleId of Object.values(ballots)) counts[roleId] = (counts[roleId] ?? 0) + 1;
  return counts;
}

function bookFor(role, game) {
  const b = role.book;
  const upTo = Math.max(1, game.actIndex);
  const mustSay = {};
  for (const [k, lines] of Object.entries(b.mustSay ?? {})) if (Number(k) <= upTo) mustSay[k] = lines;
  return {
    intro: b.intro, secret: b.secret ?? [], knowledge: b.knowledge ?? [], ability: b.ability ?? [], memory: b.memory ?? [],
    advice: b.advice ?? [], goal: [].concat(b.goal ?? []), dig: b.dig ?? [], mustSay, // goal 一律給陣列，一個元素一段
    hints: b.hints ?? {}, // 手冊各段註解覆寫（見前端 data/bookHints.js）
  };
}

/**
 * @param {object} game
 * @param {object} ctx
 * @param {string|null} ctx.viewerId   看的人（觀戰者傳 null）
 * @param {object} ctx.names           playerId → 暱稱
 * @param {string[]} ctx.onlineIds     在線的玩家 id
 * @param {string|null} ctx.hostId
 */
function buildView(game, { viewerId = null, names = {}, onlineIds = [], hostId = null, devBots = false } = {}) {
  const script = E.scriptOf(game);
  const online = new Set(onlineIds);
  const reveal = game.phase === 'reveal';
  const act = E.currentAct(game);

  const view = {
    phase: game.phase,
    step: game.step,
    actIndex: game.actIndex,
    endsAt: game.endsAt,
    gameNo: game.gameNo,
    scriptId: game.scriptId,
    hostId,
    names,
    catalog: S.catalog(),
    script: S.publicScript(script),
    me: null,
    devBots,
    lobbyBots: (game.lobbyBots ?? []).map(id => ({ id, name: names[id] ?? id })),
  };
  if (game.phase === 'lobby') return view;

  view.seats = Object.entries(game.roleOf).map(([pid, roleId]) => ({
    playerId: pid, roleId, online: online.has(pid), ready: !!game.ready[pid], bot: game.bots.includes(pid),
  }));

  if (game.phase === 'reading') view.narration = view.script.opening; // 讀手冊時可以回頭看序幕
  else if (game.phase === 'act') view.narration = act.narration ?? [];
  else if (game.phase === 'vote') view.narration = script.voteNarration ?? [];
  else if (reveal) view.narration = script.truth?.narration ?? [];
  else view.narration = [];
  // 本幕主視覺：只給目前這一幕的，之後幕次的圖不先送
  view.actImage = game.phase === 'act' ? act.image ?? null : null;

  view.clues = buildClues(game, script, viewerId, reveal);

  // 劇情與必說：整串項目和目前進行到哪（道具只給標題，內容在公布後從 clues 拿）
  const inBrief = !!E.briefItem(game);
  if (inBrief) {
    view.brief = {
      idx: game.briefIdx,
      items: game.brief.map(it => (
        it.kind === 'clue' ? { kind: 'clue', clueId: it.clueId, title: script.clues.find(c => c.id === it.clueId)?.title ?? '' }
          : it.kind === 'speak' ? { kind: 'speak', playerId: it.playerId, roleId: it.roleId, bot: game.bots.includes(it.playerId) }
            : { kind: it.kind }
      )),
    };
  }

  // 階段投票：只公開票數，不公開誰投誰；投票進行中只給已投人數，結束後才公布分布
  const polling = game.phase === 'act' && game.step === 'poll';
  if (polling) view.poll = { voters: Object.keys(game.polls[game.actIndex] ?? {}).length, total: Object.keys(game.roleOf).length };
  view.pollHistory = Object.entries(game.polls)
    .filter(([i]) => !(polling && Number(i) === game.actIndex))
    .map(([i, ballots]) => ({ actIndex: Number(i), counts: countBallots(ballots), voters: Object.keys(ballots).length }))
    .sort((a, b) => a.actIndex - b.actIndex);

  if (game.phase === 'vote') {
    view.vote = { voters: Object.keys(game.votes).length, total: Object.keys(game.roleOf).length };
  }

  // 必說只能由玩家本人口頭說出；電腦與斷線玩家的必說不會出現在任何人的視圖裡

  const myRole = viewerId ? E.roleOfPlayer(game, viewerId) : null;
  if (myRole) {
    // hiddenKiller 劇本：連兇手自己都不知道，揭曉前所有嫌疑人只看到 suspect
    const hideFaction = script.hiddenKiller && !reveal && myRole.faction !== 'detective';
    view.me = {
      roleId: myRole.id,
      faction: hideFaction ? 'suspect' : myRole.faction,
      book: bookFor(myRole, game),
      points: game.points[viewerId] ?? 0,
      pointsMax: E.pointsMax(game, viewerId),
      ready: !!game.ready[viewerId],
      poll: game.polls[game.actIndex]?.[viewerId] ?? null,
      vote: game.votes[viewerId] ?? null,
    };
  }

  if (reveal) {
    view.reveal = {
      ...game.result,
      factions: Object.fromEntries(script.roles.map(r => [r.id, r.faction])),
      votes: game.votes,
      truth: { notes: script.truth?.notes ?? [], timeline: script.truth?.timeline ?? [], images: script.truth?.images ?? {} },
    };
  }
  return view;
}

module.exports = { buildView };

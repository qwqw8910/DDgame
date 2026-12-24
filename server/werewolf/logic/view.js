'use strict';

// 狼人殺遊戲邏輯：視圖：只含該玩家有權看到的資訊

const { BOARD_SIZES, ROLES, GHOST_CHAT_CAP, config } = require('./rules');
const { seatOf, wolfSeats, currentStep, holdersOf, currentSpeakerId, voterIds } = require('./seats');
const { speakKey } = require('./prank');
const { guessSummary } = require('./result');

// 夜晚死因（狼刀 / 毒殺）在結算前不公布；放逐、獵人開槍、離開是公開事件
// 幽靈資格（docs/werewolf-3d-plan.md 4.4 規則 6）：出局、人還在、而且遺言／獵人開槍都結束了。
// 還在遺言佇列裡或正在遺言時，他仍是一般出局者視角，收不到任何幽靈頻道或夜間事件。
function isGhost(game, id) {
  const s = seatOf(game, id);
  if (!s || s.alive || s.left) return false;
  if (game.phase === 'lobby' || game.phase === 'dealing') return false;
  if ((game.phase === 'lastwords' || game.phase === 'hunter') && game.actorId === id) return false;
  return !game.queue.some(q => q.id === id);
}

const publicCause = (cause, finished) => (!finished && (cause === 'wolves' || cause === 'poison') ? 'night' : cause);

// ── 視圖：只含「該玩家有權看到」的資訊 ─────────────────────────────
function buildView(game, viewerId = null, now = Date.now()) {
  const me = viewerId ? seatOf(game, viewerId) : null;
  const finished = game.phase === 'finished';
  const seeAll = finished || (game.settings.deadSeeAll && me && !me.alive);

  const view = {
    phase: game.phase,
    gameNo: game.gameNo,
    round: game.round,
    settings: game.settings,
    winMode: game.winMode,
    endsAt: game.endsAt,
    serverNow: now,
    sizes: BOARD_SIZES,
    board: game.board,
    boardRoles: game.board ? Object.entries(game.board).map(([role, n]) => ({ role, n })) : [],
    bots: game.bots.map(b => ({ id: b.id, nickname: b.nickname })),
    seats: game.seats.map(s => ({
      id: s.id, nickname: s.nickname, seatNo: s.seatNo, alive: s.alive, left: s.left, bot: s.bot,
      cause: s.alive ? null : publicCause(s.cause, finished),
      role: seeAll ? s.role : null,
      look: s.look,
    })),
    looks: game.looks, // 大廳也要看得到彼此的角色（公開資訊）
    actorId: game.actorId,
    dawn: game.dawn ? { deaths: game.dawn.deaths.map(d => ({ id: d.id })) } : null, // 不公布死因
    lastVote: game.lastVote,
    // 搗亂者的公開公告：只在被指定者發言的那一輪有效（換人就消失）；不含搗亂者身份
    prankNotice: game.prank?.verdict && game.prank.verdict.key === speakKey(game)
      ? { verdict: game.prank.verdict.verdict, targetId: game.prank.targetId, at: game.prank.verdict.at }
      : null,
    speak: game.speak ? {
      kind: game.speak.kind, order: game.speak.order, idx: game.speak.idx, currentId: currentSpeakerId(game),
    } : null,
    vote: game.vote ? {
      round: game.vote.round, candidates: game.vote.candidates,
      votedIds: Object.keys(game.vote.votes), voterIds: voterIds(game),
    } : null,
    // 現在輪到哪個回合是公開資訊（等同法官喊話）：順序固定、只看板子，角色出局那一步照樣空等
    night: game.night ? {
      stepNo: game.night.idx + 1, stepTotal: game.night.steps.length, startsAt: game.night.startsAt,
      step: game.night.steps[game.night.idx]?.step ?? null, steps: game.night.steps.map(s => s.step),
    } : null,
    me: null,
    result: null,
  };

  if (me) {
    const r = ROLES[me.role];
    const my = {
      id: me.id, seatNo: me.seatNo, role: me.role, roleName: r.name, team: r.team, alive: me.alive,
      confirmed: me.confirmed, prompt: null, wolfMates: [], wolfMarks: null, wolfChat: null,
      witch: null, seerLog: null, myVote: null, prank: null, mission: null,
      guess: null, guessLast: null, guessStats: null, ghost: null, ghostChat: null,
    };
    // 夜間預測：只回給本人（所有人拿到的欄位結構一致，不因角色而不同）
    if (game.night) my.guess = game.night.guesses[me.id] ?? null;
    my.guessLast = game.guessLast[me.id] ?? null;
    my.guessStats = game.guessStats[me.id] ?? { hits: 0, total: 0 };
    if (me.role === 'wolf') {
      my.wolfMates = wolfSeats(game).filter(w => w.id !== me.id).map(w => w.id);
      if (game.settings.wolfChat && (game.night || game.wolfChat.length)) {
        my.wolfChat = game.wolfChat.slice(-60);
      }
    }
    // 幽靈夜視（只有具幽靈資格的人拿到；其他人一律 null）：誰在睜眼、誰選了誰，不含查驗結果
    if (isGhost(game, me.id)) {
      const cur0 = currentStep(game);
      my.ghost = {
        wake: cur0 ? { step: cur0.step, ids: holdersOf(game, cur0.role).map(h => h.id) } : null,
        picks: game.night ? { ...game.night.picks } : {},
      };
      my.ghostChat = game.ghostChat.slice(-GHOST_CHAT_CAP);
    }
    if (me.role === 'seer') my.seerLog = game.seerLog[me.id] ?? [];
    if (me.role === 'witch') my.witch = { ...game.witch };
    if (game.vote) my.myVote = game.vote.votes[me.id] ?? null;

    // 搗亂者：自己看得到指定結果；被指定者只在搗亂者還活著時看到台詞（不知道是誰指定）
    const pr = game.prank;
    if (pr) {
      const pranker = seatOf(game, pr.prankId);
      if (me.id === pr.prankId) {
        my.prank = {
          targetId: pr.targetId, text: pr.text,
          happy: pr.verdicts.filter(v => v.verdict === 'happy').length,
          unhappy: pr.verdicts.filter(v => v.verdict === 'unhappy').length,
          verdictDone: pr.verdict?.key === speakKey(game), // 這一輪是否已表態
        };
      }
      if (me.id === pr.targetId && me.alive && pranker?.alive && !pranker.left) my.mission = { text: pr.text };
    }

    // 夜晚行動提示：只有輪到我、我還活著時才有
    const cur = currentStep(game);
    if (cur && me.alive && !me.left && cur.role === me.role) {
      const done = cur.step !== 'wolves' && !!game.night.acted[`${cur.step}:${me.id}`];
      my.prompt = { step: cur.step, done };
      if (cur.step === 'wolves') my.wolfMarks = { ...game.night.marks };
      if (cur.step === 'guard') my.prompt.forbiddenId = game.lastGuard;
      if (cur.step === 'witch') {
        my.prompt.attackedId = game.night.wolfTarget;
        my.prompt.canSaveSelf = game.round <= config.witchSelfSaveRound;
      }
    }
    view.me = my;
  }

  if (finished) {
    view.result = {
      winner: game.result.winner,
      reason: game.result.reason,
      winnerIds: game.winnerIds,
      awards: game.result.awards,
      roles: Object.fromEntries(game.seats.map(s => [s.id, s.role])),
      log: game.log,
      wolfChat: game.wolfChat,
      seerLog: game.seerLog,
      prank: game.prank,
      guess: guessSummary(game),
    };
  }
  return view;
}

module.exports = {
  isGhost, buildView,
};

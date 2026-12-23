'use strict';

// ================================================================
//  劇本殺 — 劇本登記處
//
//  劇本全文（含真相）只存在後端。這裡負責：
//    - 載入 scripts/*.json 並在啟動時驗證（寫錯直接 throw，開發期就會發現）
//    - 產出「公開目錄」（大廳選劇本用）與「公開劇本資料」（遊戲中所有人都能看的部分）
//  新增劇本：放一個 <id>.json 進來，加到下面的 FILES 即可。
// ================================================================

const FILES = ['office-murder'];

const FACTIONS = new Set(['innocent', 'killer', 'detective']);

function fail(id, msg) {
  throw new Error(`[script-murder] 劇本 ${id} 格式錯誤：${msg}`);
}

function validate(s) {
  const id = s?.id ?? '(no id)';
  if (!s.id || !s.title) fail(id, '缺少 id 或 title');
  if (!Array.isArray(s.roles) || !s.roles.length) fail(id, '沒有角色');
  if (s.players?.min !== s.roles.length || s.players?.max !== s.roles.length) {
    fail(id, `v1 只支援固定人數：players.min/max 必須等於角色數 ${s.roles.length}`);
  }
  const roleIds = new Set();
  for (const r of s.roles) {
    if (!r.id || roleIds.has(r.id)) fail(id, `角色 id 重複或缺少：${r.id}`);
    roleIds.add(r.id);
    if (!FACTIONS.has(r.faction)) fail(id, `角色 ${r.id} 的 faction 不合法`);
    if (!r.book?.intro) fail(id, `角色 ${r.id} 缺少 book.intro`);
    const g = r.book.goal;
    if (g != null && typeof g !== 'string' && (!Array.isArray(g) || g.some(t => typeof t !== 'string' || !t))) {
      fail(id, `角色 ${r.id} 的 goal 必須是字串或非空字串陣列`);
    }
    if (r.aliases != null && (!Array.isArray(r.aliases) || r.aliases.some(a => typeof a !== 'string' || !a))) {
      fail(id, `角色 ${r.id} 的 aliases 必須是非空字串陣列`);
    }
  }
  if (s.roles.filter(r => r.faction === 'killer').length !== 1) fail(id, '必須恰好一名兇手');
  if (!s.roles.some(r => r.suspect)) fail(id, '至少要有一名可被投票的嫌疑人');

  if (s.hiddenKiller != null && typeof s.hiddenKiller !== 'boolean') fail(id, 'hiddenKiller 必須是布林值');

  if (s.victim != null && (typeof s.victim.name !== 'string' || !s.victim.name)) fail(id, 'victim.name 必須是字串');

  if (s.prologue != null && (!Array.isArray(s.prologue) || s.prologue.some(t => typeof t !== 'string' || !t))) {
    fail(id, 'prologue 必須是非空字串陣列');
  }

  if (!Array.isArray(s.acts) || !s.acts.length) fail(id, '沒有幕');
  s.acts.forEach((a, i) => { if (a.id !== i) fail(id, `幕 id 必須從 0 連續編號（第 ${i} 幕是 ${a.id}）`) });

  const mapIds = new Set((s.maps ?? []).map(m => m.id));
  const locIds = new Set();
  for (const l of s.locations ?? []) {
    if (!l.id || locIds.has(l.id)) fail(id, `地點 id 重複或缺少：${l.id}`);
    if (l.map && !mapIds.has(l.map)) fail(id, `地點 ${l.id} 參照不存在的地圖 ${l.map}`);
    locIds.add(l.id);
  }

  const clueIds = new Set(s.clues.map(c => c.id));
  if (clueIds.size !== s.clues.length) fail(id, '線索 id 重複');
  const deepTaken = new Set();
  for (const c of s.clues) {
    if (!Number.isInteger(c.act) || c.act < 0 || c.act >= s.acts.length) fail(id, `線索 ${c.id} 的 act 超出範圍`);
    if (c.location && !locIds.has(c.location)) fail(id, `線索 ${c.id} 參照不存在的地點 ${c.location}`);
    if (c.deepOf) {
      if (!clueIds.has(c.deepOf)) fail(id, `線索 ${c.id} 的 deepOf 參照不存在的 ${c.deepOf}`);
      if (deepTaken.has(c.deepOf)) fail(id, `線索 ${c.deepOf} 只能有一張深入卡`);
      deepTaken.add(c.deepOf);
    }
    if (c.privateTo && !roleIds.has(c.privateTo)) fail(id, `線索 ${c.id} 的 privateTo 參照不存在的角色`);
    if (!c.public && !c.privateTo && !c.location && !c.deepOf) fail(id, `線索 ${c.id} 沒有取得方式（地點／公開／私發／深入）`);
  }
  return s;
}

const SCRIPTS = new Map();
for (const f of FILES) {
  const s = validate(require(`./${f}.json`));
  SCRIPTS.set(s.id, s);
}

const DEFAULT_SCRIPT_ID = FILES[0];

const getScript = id => SCRIPTS.get(id) ?? null;

// 大廳卡片用（不含任何劇情內容）
const catalogEntry = s => ({
  id: s.id, title: s.title, summary: s.summary,
  players: s.players.max, durationMin: s.durationMin, difficulty: s.difficulty,
  tags: s.tags ?? [], cover: s.cover ?? null,
});
const catalog = () => [...SCRIPTS.values()].map(catalogEntry);

// 讀手冊前的故事前導：劇本有寫 prologue 就用；沒寫就把共同背景依句號切段
function prologueOf(s) {
  if (s.prologue?.length) return s.prologue;
  return (s.background ?? '').split(/(?<=。)/).map(t => t.trim()).filter(Boolean);
}

// 遊戲中所有人都能看到的部分：不含陣營（偵探除外，偵探身分是公開的）、手冊、線索內容、真相
function publicScript(s) {
  return {
    ...catalogEntry(s),
    rules: s.rules ?? [],
    background: s.background ?? '',
    prologue: prologueOf(s),
    victim: s.victim ? { name: s.victim.name, aliases: s.victim.aliases ?? [] } : null,
    maps: s.maps ?? [],
    locations: s.locations ?? [],
    roles: s.roles.map(r => ({
      id: r.id, name: r.name, aliases: r.aliases ?? [], title: r.title, suspect: !!r.suspect,
      detective: r.faction === 'detective', voteWeight: r.voteWeight ?? 1,
    })),
    acts: s.acts.map(a => ({ id: a.id, title: a.title, search: !!a.search, poll: !!a.poll })),
  };
}

module.exports = { getScript, catalog, publicScript, DEFAULT_SCRIPT_ID, validate };

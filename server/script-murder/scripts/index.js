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
// 線索的文件種類（前端版型）：物品、報告、手機、紀錄表、手寫、照片、證詞、平面圖
const CLUE_KINDS = new Set(['object', 'report', 'phone', 'log', 'note', 'photo', 'statement', 'map']);

function fail(id, msg) {
  throw new Error(`[script-murder] 劇本 ${id} 格式錯誤：${msg}`);
}

// 找出文字裡出現、但沒登記在 name / aliases 的人物稱呼（啟發式，給測試與寫劇本時檢查用，不在載入時擋）：
//   - 三字以上的名字，去掉姓的簡稱（例：「給雅雯」裡的「雅雯」）
//   - 姓＋稱謂（例：「張經理」「李太太」）
// 回傳 [{ form, person }]，form 是沒登記的稱呼，person 是猜它指的人物名（稱謂那類無法判斷時為 null）
const TITLES = ['經理', '太太', '先生', '小姐', '專員', '代表', '主任', '老闆', '總'];
function undeclaredNameForms(s) {
  const people = [...s.roles, ...(s.victim ? [s.victim] : [])];
  const declared = new Set(people.flatMap(p => [p.name, ...(p.aliases ?? [])]));
  const text = JSON.stringify(s, (k, v) => (k === 'aliases' ? undefined : v));
  const found = new Map();
  for (const p of people) {
    if (!p.name || p.name.length < 3) continue;
    const surname = p.name[0], given = p.name.slice(1);
    // 簡稱：前面沒有姓的名字
    if (!declared.has(given) && new RegExp(`(?<!${surname})${given}`).test(text)) found.set(given, p.name);
  }
  const surnames = [...new Set(people.filter(p => p.name?.length >= 2).map(p => p.name[0]))];
  for (const m of text.matchAll(new RegExp(`[${surnames.join('')}](?:${TITLES.join('|')})`, 'g'))) {
    if (!declared.has(m[0]) && !found.has(m[0])) found.set(m[0], null);
  }
  return [...found].map(([form, person]) => ({ form, person }));
}

const IMAGE_FILE = /^[\w.-]+\.(webp|png|jpg)$/;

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
    if (r.portrait != null && !IMAGE_FILE.test(r.portrait)) fail(id, `角色 ${r.id} 的 portrait 要是圖檔名`);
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
  if (s.victim?.aliases != null && (!Array.isArray(s.victim.aliases) || s.victim.aliases.some(a => typeof a !== 'string' || !a))) {
    fail(id, 'victim.aliases 必須是非空字串陣列');
  }
  // 名稱與別名是前端辨認「文字裡提到誰」的唯一依據：同一個稱呼不能指向兩個人
  const owner = new Map();
  for (const p of [...s.roles, ...(s.victim ? [s.victim] : [])]) {
    for (const n of [p.name, ...(p.aliases ?? [])]) {
      if (!n) continue;
      if (owner.has(n) && owner.get(n) !== p) fail(id, `稱呼「${n}」同時指向兩個人物`);
      owner.set(n, p);
    }
  }

  if (s.prologue != null && (!Array.isArray(s.prologue) || s.prologue.some(t => typeof t !== 'string' || !t))) {
    fail(id, 'prologue 必須是非空字串陣列');
  }

  if (!Array.isArray(s.acts) || !s.acts.length) fail(id, '沒有幕');
  s.acts.forEach((a, i) => { if (a.id !== i) fail(id, `幕 id 必須從 0 連續編號（第 ${i} 幕是 ${a.id}）`) });
  for (const a of s.acts) if (a.image != null && !IMAGE_FILE.test(a.image)) fail(id, `第 ${a.id} 幕的 image 要是圖檔名`);
  for (const [k, f] of Object.entries(s.truth?.images ?? {})) {
    if (!['killer', 'truth'].includes(k) || !IMAGE_FILE.test(f)) fail(id, `truth.images.${k} 不合法（只能有 killer／truth，值要是圖檔名）`);
  }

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
    if (c.kind && !CLUE_KINDS.has(c.kind)) fail(id, `線索 ${c.id} 的 kind 不合法：${c.kind}`);
    if (c.rows && (!Array.isArray(c.rows) || c.rows.some(r => !r?.text))) fail(id, `線索 ${c.id} 的 rows 每列都要有 text`);
  }
  for (const t of s.truth?.timeline ?? []) {
    if (t.loc && !locIds.has(t.loc)) fail(id, `時間線 ${t.t} 參照不存在的地點 ${t.loc}`);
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
    victim: s.victim ? { name: s.victim.name, aliases: s.victim.aliases ?? [], portrait: s.victim.portrait ?? null } : null,
    maps: s.maps ?? [],
    locations: s.locations ?? [],
    roles: s.roles.map(r => ({
      id: r.id, name: r.name, aliases: r.aliases ?? [], title: r.title, suspect: !!r.suspect,
      detective: r.faction === 'detective', voteWeight: r.voteWeight ?? 1,
      portrait: r.portrait ?? null, // 立繪檔名（相對 public/script-murder/<id>/），沒有就用單字頭像
    })),
    acts: s.acts.map(a => ({ id: a.id, title: a.title, search: !!a.search, poll: !!a.poll })),
  };
}

module.exports = { getScript, catalog, publicScript, DEFAULT_SCRIPT_ID, validate, undeclaredNameForms };

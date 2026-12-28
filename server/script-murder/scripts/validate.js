'use strict';

// 劇本殺 — 劇本格式驗證。寫錯直接 throw，伺服器啟動時就會發現。
// 格式說明見 docs/script-murder-spec.md 第 3 節；加欄位時在對應的 check* 補檢查。

const P = require('../../protocol/script-murder.json');

const FACTIONS = new Set(['innocent', 'killer', 'detective']);
// 線索的文件種類（前端版型）：物品、報告、手機、紀錄表、手寫、照片、證詞、平面圖、想起來的記憶
const CLUE_KINDS = new Set(['object', 'report', 'phone', 'log', 'note', 'photo', 'statement', 'map', 'memory']);
// 手冊的選填段落，有寫就必須是非空字串陣列
const BOOK_LISTS = ['secret', 'knowledge', 'ability', 'memory', 'advice', 'dig', 'smear'];
// 手冊裡依幕解鎖的段落（{ "幕 id": ["…"] }）：說給大家聽的必說、只給本人看的提醒
const BOOK_BY_ACT = ['mustSay', 'cues'];
// 結局短片的鏡頭特效：重擊（震動＋閃光）、關燈、失去顏色
const FILM_FX = new Set(['hit', 'blackout', 'drain']);
const IMAGE_FILE = /^[\w.-]+\.(webp|png|jpg)$/;

const isTextList = v => Array.isArray(v) && v.every(t => typeof t === 'string' && t);
const peopleOf = s => [...s.roles, ...(s.victim ? [s.victim] : [])];

function checkBasics(s, fail) {
  if (!s.id || !s.title) fail('缺少 id 或 title');
  if (!Array.isArray(s.roles) || !s.roles.length) fail('沒有角色');
  if (s.players?.min !== s.roles.length || s.players?.max !== s.roles.length) {
    fail(`v1 只支援固定人數：players.min/max 必須等於角色數 ${s.roles.length}`);
  }
  if (s.roles.length > P.roomMaxPlayers) fail(`角色數超過房間上限 ${P.roomMaxPlayers}`);
  if (s.hiddenKiller != null && typeof s.hiddenKiller !== 'boolean') fail('hiddenKiller 必須是布林值');
  if (s.prologue != null && !isTextList(s.prologue)) fail('prologue 必須是非空字串陣列');
  if (s.ambient != null && !P.ambients.includes(s.ambient)) fail(`ambient 不合法：${s.ambient}（可用：${P.ambients.join('、')}）`);
  // 引擎目前只實作「平票＝兇手勝」，寫別的值不會生效，直接擋下來
  if (s.finalVote?.tie != null && s.finalVote.tie !== 'killer') fail('finalVote.tie 目前只支援 killer');
}

function checkRoles(s, fail) {
  const ids = new Set();
  for (const r of s.roles) {
    if (!r.id || ids.has(r.id)) fail(`角色 id 重複或缺少：${r.id}`);
    ids.add(r.id);
    if (!FACTIONS.has(r.faction)) fail(`角色 ${r.id} 的 faction 不合法`);
    if (!r.book?.intro) fail(`角色 ${r.id} 缺少 book.intro`);
    if (r.portrait != null && !IMAGE_FILE.test(r.portrait)) fail(`角色 ${r.id} 的 portrait 要是圖檔名`);
    const g = r.book.goal;
    if (g != null && typeof g !== 'string' && !isTextList(g)) fail(`角色 ${r.id} 的 goal 必須是字串或非空字串陣列`);
    for (const k of BOOK_LISTS) if (r.book[k] != null && !isTextList(r.book[k])) fail(`角色 ${r.id} 的 ${k} 必須是非空字串陣列`);
    if (r.aliases != null && !isTextList(r.aliases)) fail(`角色 ${r.id} 的 aliases 必須是非空字串陣列`);
  }
  if (s.roles.filter(r => r.faction === 'killer').length !== 1) fail('必須恰好一名兇手');
  if (!s.roles.some(r => r.suspect)) fail('至少要有一名可被投票的嫌疑人');
}

// 名稱與別名是前端辨認「文字裡提到誰」的唯一依據：同一個稱呼不能指向兩個人
function checkNames(s, fail) {
  if (s.victim != null && (typeof s.victim.name !== 'string' || !s.victim.name)) fail('victim.name 必須是字串');
  if (s.victim?.aliases != null && !isTextList(s.victim.aliases)) fail('victim.aliases 必須是非空字串陣列');
  const owner = new Map();
  for (const p of peopleOf(s)) {
    for (const n of [p.name, ...(p.aliases ?? [])]) {
      if (!n) continue;
      if (owner.has(n) && owner.get(n) !== p) fail(`稱呼「${n}」同時指向兩個人物`);
      owner.set(n, p);
    }
  }
}

function checkActs(s, fail) {
  if (!Array.isArray(s.acts) || !s.acts.length) fail('沒有幕');
  s.acts.forEach((a, i) => {
    if (a.id !== i) fail(`幕 id 必須從 0 連續編號（第 ${i} 幕是 ${a.id}）`);
    if (a.image != null && !IMAGE_FILE.test(a.image)) fail(`第 ${a.id} 幕的 image 要是圖檔名`);
    if (a.discuss != null && typeof a.discuss !== 'boolean') fail(`第 ${a.id} 幕的 discuss 必須是布林值`);
  });
  for (const r of s.roles) for (const k of BOOK_BY_ACT) for (const [act, lines] of Object.entries(r.book[k] ?? {})) {
    if (!s.acts[act]) fail(`角色 ${r.id} 的 ${k} 寫了不存在的第 ${act} 幕`);
    if (!isTextList(lines)) fail(`角色 ${r.id} 第 ${act} 幕的 ${k} 必須是非空字串陣列`);
  }
}

function checkLocations(s, fail) {
  const mapIds = new Set((s.maps ?? []).map(m => m.id));
  const ids = new Set();
  for (const l of s.locations ?? []) {
    if (!l.id || ids.has(l.id)) fail(`地點 id 重複或缺少：${l.id}`);
    if (l.map && !mapIds.has(l.map)) fail(`地點 ${l.id} 參照不存在的地圖 ${l.map}`);
    if (l.image != null && !IMAGE_FILE.test(l.image)) fail(`地點 ${l.id} 的 image 要是圖檔名`);
    ids.add(l.id);
  }
}

function checkClues(s, fail) {
  if (!Array.isArray(s.clues)) fail('沒有線索');
  const roleIds = new Set(s.roles.map(r => r.id));
  const locIds = new Set((s.locations ?? []).map(l => l.id));
  const clueIds = new Set(s.clues.map(c => c.id));
  if (clueIds.size !== s.clues.length) fail('線索 id 重複');
  const deepTaken = new Set();
  for (const c of s.clues) {
    if (!Number.isInteger(c.act) || c.act < 0 || c.act >= s.acts.length) fail(`線索 ${c.id} 的 act 超出範圍`);
    if (c.location && !locIds.has(c.location)) fail(`線索 ${c.id} 參照不存在的地點 ${c.location}`);
    if (c.deepOf) {
      if (!clueIds.has(c.deepOf)) fail(`線索 ${c.id} 的 deepOf 參照不存在的 ${c.deepOf}`);
      if (deepTaken.has(c.deepOf)) fail(`線索 ${c.deepOf} 只能有一張深入卡`);
      deepTaken.add(c.deepOf);
    }
    if (c.privateTo && !roleIds.has(c.privateTo)) fail(`線索 ${c.id} 的 privateTo 參照不存在的角色`);
    if (!c.public && !c.privateTo && !c.location && !c.deepOf) fail(`線索 ${c.id} 沒有取得方式（地點／公開／私發／深入）`);
    if (c.kind && !CLUE_KINDS.has(c.kind)) fail(`線索 ${c.id} 的 kind 不合法：${c.kind}`);
    // 記憶只能直接發給本人：公開或放在地點被別人翻到都會爆雷
    if (c.kind === 'memory' && (!c.privateTo || c.public || c.location || c.deepOf)) fail(`線索 ${c.id} 是記憶，只能用 privateTo 發給本人`);
    if (c.rows && (!Array.isArray(c.rows) || c.rows.some(r => !r?.text))) fail(`線索 ${c.id} 的 rows 每列都要有 text`);
  }
}

function checkTruth(s, fail) {
  for (const [k, f] of Object.entries(s.truth?.images ?? {})) {
    if (k !== 'truth' || !IMAGE_FILE.test(f)) fail(`truth.images.${k} 不合法（只能有 truth，值要是圖檔名）`);
  }
  const locIds = new Set((s.locations ?? []).map(l => l.id));
  for (const t of s.truth?.timeline ?? []) {
    if (t.loc && !locIds.has(t.loc)) fail(`時間線 ${t.t} 參照不存在的地點 ${t.loc}`);
  }
}

// 大家的秘密（選填）：揭曉後一人一張卡，寫他的秘密和那天晚上做了什麼
function checkSecrets(s, fail) {
  const list = s.truth?.secrets;
  if (list == null) return;
  if (!Array.isArray(list)) fail('truth.secrets 必須是陣列');
  const roleIds = new Set(s.roles.map(r => r.id));
  if (new Set(list.map(x => x.role)).size !== list.length) fail('truth.secrets 同一個角色只能有一張');
  for (const x of list) {
    if (!roleIds.has(x.role)) fail(`truth.secrets 參照不存在的角色 ${x.role}`);
    if (!isTextList([x.secret, x.night])) fail(`truth.secrets 的 ${x.role} 要有 secret 和 night`);
  }
}

// 結局短片（選填）：一個鏡頭一項。lineup 是收尾的嫌疑人並排，secret 是介紹一個人的秘密，其他鏡頭要有時間、人物，以及平面圖地點或整張插畫
function checkFilm(s, fail) {
  const film = s.truth?.film;
  if (film == null) return;
  if (!Array.isArray(film)) fail('truth.film 必須是陣列');
  const roleIds = new Set(s.roles.map(r => r.id));
  const mapOf = id => (s.locations ?? []).find(l => l.id === id)?.map ?? null;
  const isPercent = v => typeof v === 'number' && v >= 0 && v <= 100;
  film.forEach((shot, i) => {
    const bad = msg => fail(`短片第 ${i + 1} 個鏡頭${msg}`);
    if (!isTextList(shot.lines) || !shot.lines.length) bad('的 lines 必須是非空字串陣列');
    if (shot.fx != null && !FILM_FX.has(shot.fx)) bad(`的 fx 不合法：${shot.fx}`);
    if (shot.lineup) return;
    if (shot.secret) {
      if (!roleIds.has(shot.role)) bad(`參照不存在的角色 ${shot.role}`);
      return;
    }
    if (typeof shot.t !== 'string' || !shot.t) bad('缺少時間 t');
    if (shot.role === 'victim' ? !s.victim : !roleIds.has(shot.role)) bad(`參照不存在的角色 ${shot.role}`);
    if (shot.image != null) {
      if (!IMAGE_FILE.test(shot.image)) bad('的 image 要是圖檔名');
      return;
    }
    if (!mapOf(shot.loc)) bad(`要有 image，或平面圖上的地點 loc（目前是 ${shot.loc}）`);
    if (shot.from != null && !(Array.isArray(shot.from) && shot.from.length === 2 && shot.from.every(isPercent))) bad('的 from 要是 [x, y] 百分比');
    if (shot.victimAt != null && mapOf(shot.victimAt) !== mapOf(shot.loc)) bad('的 victimAt 要和 loc 在同一張平面圖');
  });
}

// 依序檢查；後面的檢查可以假設前面的已經通過
const CHECKS = [checkBasics, checkRoles, checkNames, checkActs, checkLocations, checkClues, checkTruth, checkSecrets, checkFilm];

function validate(s) {
  const fail = (msg) => { throw new Error(`[script-murder] 劇本 ${s?.id ?? '(no id)'} 格式錯誤：${msg}`); };
  for (const check of CHECKS) check(s, fail);
  return s;
}

module.exports = { validate };

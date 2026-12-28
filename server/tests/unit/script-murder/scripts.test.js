'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const S = require('../../../script-murder/scripts');
const { loadAll } = require('../../../script-murder/scripts/load');

// 最小可玩的劇本：驗證「第二本」不用改程式就能載入
const role = (id, faction, extra = {}) => ({ id, name: `角色${id}`, title: '', faction, suspect: true, book: { intro: '你是…' }, ...extra });
const PARTS = {
  script: { id: 'mini', title: '迷你本', players: { min: 2, max: 2 }, roles: ['B', 'A'] },
  acts: [{ id: 0, title: '序幕' }],
  clues: [{ id: 'c1', title: '線索', text: '…', act: 0, public: true }],
  truth: { narration: ['真相'] },
};

function withScripts(folders, run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-scripts-'));
  try {
    for (const [folder, parts] of Object.entries(folders)) {
      fs.mkdirSync(path.join(root, folder, 'roles'), { recursive: true });
      for (const [name, data] of Object.entries(parts)) fs.writeFileSync(path.join(root, folder, `${name}.json`), JSON.stringify(data));
      fs.writeFileSync(path.join(root, folder, 'roles', 'A.json'), JSON.stringify(role('A', 'killer')));
      fs.writeFileSync(path.join(root, folder, 'roles', 'B.json'), JSON.stringify(role('B', 'innocent')));
    }
    return run(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('載入：資料夾組成一本劇本，角色照 script.json 的順序', () => {
  withScripts({ mini: PARTS }, (root) => {
    const [s] = loadAll(root);
    assert.deepEqual(s.roles.map(r => r.id), ['B', 'A']);
    assert.equal(s.truth.narration[0], '真相');
    assert.doesNotThrow(() => S.validate(s));
  });
});

test('載入：依 order 排序，_ 開頭的草稿略過，id 要和資料夾同名', () => {
  const as = (id, order) => ({ ...PARTS, script: { ...PARTS.script, id, order } });
  withScripts({ aa: as('aa', 20), bb: as('bb', 10), _draft: as('_draft') }, (root) => {
    assert.deepEqual(loadAll(root).map(s => s.id), ['bb', 'aa']);
  });
  withScripts({ other: PARTS }, root => assert.throws(() => loadAll(root), /必須相同/));
});

test('驗證：環境音種類、平票規則寫錯會被擋', () => {
  const s = S.getScript('office-murder');
  assert.throws(() => S.validate({ ...s, ambient: 'nope' }), /ambient 不合法/);
  assert.throws(() => S.validate({ ...s, finalVote: { tie: 'good' } }), /只支援 killer/);
});

test('驗證：手冊的選填段落必須是非空字串陣列', () => {
  const s = S.getScript('office-murder');
  const bad = { ...s, roles: s.roles.map((r, i) => (i ? r : { ...r, book: { ...r.book, dig: '不是陣列' } })) };
  assert.throws(() => S.validate(bad), /dig 必須是非空字串陣列/);
});

test('驗證：依幕解鎖的台詞與提醒要是文字陣列、幕要存在；discuss 要是布林值', () => {
  const s = S.getScript('office-murder');
  const withBook = extra => ({ ...s, roles: s.roles.map((r, i) => (i ? r : { ...r, book: { ...r.book, ...extra } })) });
  assert.throws(() => S.validate(withBook({ cues: { 1: '不是陣列' } })), /第 1 幕的 cues 必須是非空字串陣列/);
  assert.throws(() => S.validate(withBook({ mustSay: { 9: ['…'] } })), /不存在的第 9 幕/);
  assert.throws(() => S.validate({ ...s, acts: s.acts.map(a => ({ ...a, discuss: 'no' })) }), /discuss 必須是布林值/);
});

test('驗證：結局短片寫錯會被擋，沒寫短片也能載入', () => {
  const s = S.getScript('office-murder');
  const withFilm = film => ({ ...s, truth: { ...s.truth, film } });
  const shot = { t: '18:00', role: 'A', loc: 'desk', lines: ['…'] };
  assert.doesNotThrow(() => S.validate(withFilm(undefined)));
  assert.doesNotThrow(() => S.validate(withFilm([shot, { lineup: true, lines: ['…'] }])));
  assert.throws(() => S.validate(withFilm([{ ...shot, lines: [] }])), /lines 必須是非空/);
  assert.throws(() => S.validate(withFilm([{ ...shot, role: 'Z' }])), /不存在的角色 Z/);
  assert.throws(() => S.validate(withFilm([{ ...shot, fx: 'boom' }])), /fx 不合法/);
  assert.throws(() => S.validate(withFilm([{ ...shot, loc: 'bag' }])), /平面圖上的地點/, '不在平面圖上的地點');
  assert.throws(() => S.validate(withFilm([{ ...shot, from: [120, 0] }])), /from 要是/);
  assert.throws(() => S.validate(withFilm([{ ...shot, victimAt: 'archive' }])), /同一張平面圖/);
  assert.doesNotThrow(() => S.validate(withFilm([{ secret: true, role: 'A', lines: ['…'] }])), '介紹秘密的鏡頭不用寫時間和地點');
  assert.throws(() => S.validate(withFilm([{ secret: true, role: 'Z', lines: ['…'] }])), /不存在的角色 Z/);
});

test('辦公室謀殺案：短片的時間都對得上真相時間線', () => {
  const { film, timeline } = S.getScript('office-murder').truth;
  for (const shot of film.filter(x => !x.lineup && !x.secret)) {
    assert.ok(timeline.some(e => e.t.startsWith(shot.t)), `${shot.t} 不在時間線上`);
  }
});

test('辦公室謀殺案：手冊記憶、手機紀錄、短片、真相時間線都由早到晚', () => {
  const s = S.getScript('office-murder');
  const lists = {
    真相時間線: s.truth.timeline.map(e => e.t),
    短片: s.truth.film.map(x => x.t),
    ...Object.fromEntries(s.roles.map(r => [`${r.name}的記憶`, r.book.memory ?? []])),
    ...Object.fromEntries(s.clues.filter(c => c.rows).map(c => [c.id, c.rows.map(x => x.t)])),
  };
  for (const [name, list] of Object.entries(lists)) {
    const times = list.map(x => /^\d{2}:\d{2}/.exec(x ?? '')?.[0]).filter(Boolean);
    assert.deepEqual(times, [...times].sort(), `${name} 的時間順序不對`);
  }
});

test('驗證：地點的場景圖要是圖檔名，可以不寫', () => {
  const s = S.getScript('office-murder');
  const withImage = image => ({ ...s, locations: s.locations.map((l, i) => (i ? l : { ...l, image })) });
  assert.doesNotThrow(() => S.validate(withImage(undefined)));
  assert.throws(() => S.validate(withImage('../secret.json')), /地點 desk 的 image 要是圖檔名/);
});

test('辦公室謀殺案：用到的圖片都存在', () => {
  const s = S.getScript('office-murder');
  const dir = path.join(__dirname, '../../../../vue-app/public/script-murder', s.id);
  const files = [
    s.cover, s.victim.portrait, ...s.maps.map(m => m.image), ...s.locations.map(l => l.image), ...s.roles.map(r => r.portrait),
    ...s.acts.map(a => a.image), ...s.clues.map(c => c.image), ...Object.values(s.truth.images), ...s.truth.film.map(x => x.image),
  ].filter(Boolean);
  assert.deepEqual(files.filter(f => !fs.existsSync(path.join(dir, f))), []);
});

test('辦公室謀殺案：秘密獨立成段，不混在「你知道的事」或目標裡', () => {
  for (const r of S.getScript('office-murder').roles.filter(x => x.suspect)) {
    assert.ok(r.book.secret?.length && r.book.dig?.length, `${r.id} 要有 secret 與 dig`);
    assert.ok(!JSON.stringify(r.book).includes('絕對不能說'), `${r.id} 不用再寫【絕對不能說】`);
    assert.ok(!JSON.stringify(r.book.goal).includes('你要挖的'), `${r.id} 的 dig 不放在 goal`);
  }
});

test('驗證：大家的秘密要寫存在的角色、一人一張、兩段都要有', () => {
  const s = S.getScript('office-murder');
  const withSecrets = secrets => ({ ...s, truth: { ...s.truth, secrets } });
  const one = { role: 'A', secret: '…', night: '…' };
  assert.doesNotThrow(() => S.validate(withSecrets(undefined)));
  assert.throws(() => S.validate(withSecrets([{ ...one, role: 'Z' }])), /不存在的角色 Z/);
  assert.throws(() => S.validate(withSecrets([one, one])), /只能有一張/);
  assert.throws(() => S.validate(withSecrets([{ role: 'A', secret: '…' }])), /要有 secret 和 night/);
});

test('辦公室謀殺案：四位嫌疑人的秘密，結局的卡片和短片開頭都有；短片演到最後才說出誰是兇手', () => {
  const s = S.getScript('office-murder');
  const suspects = s.roles.filter(r => r.suspect).map(r => r.id);
  const { secrets, film } = s.truth;
  assert.deepEqual(secrets.map(x => x.role), suspects);
  assert.deepEqual(film.slice(0, 4).map(x => [x.secret, x.role]), suspects.map(id => [true, id]));
  assert.ok(film.slice(4).every(x => !x.secret));
  assert.ok(film.at(-1).lineup);
  assert.doesNotMatch(JSON.stringify(film.slice(0, -1)), /兇手|殺了他/);
  // 原本結局完全沒提到的兩個秘密
  assert.match(secrets.find(x => x.role === 'A').secret, /稽核室/);
  assert.match(secrets.find(x => x.role === 'D').secret, /賄賂/);
});

test('手機紀錄都有螢幕日期（head），畫面不寫死日期', () => {
  const phones = S.getScript('office-murder').clues.filter(c => c.kind === 'phone');
  assert.ok(phones.length && phones.every(c => c.head));
});

test('公開資料：給環境音，不洩漏陣營與手冊', () => {
  const pub = S.publicScript(S.getScript('office-murder'));
  assert.equal(pub.ambient, 'office');
  assert.ok(pub.roles.every(r => !('faction' in r) && !('book' in r)));
  assert.ok(!('truth' in pub) && !('clues' in pub));
});

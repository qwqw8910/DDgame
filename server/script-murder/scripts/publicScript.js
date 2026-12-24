'use strict';

// 劇本 → 可以送到前端的部分。真相、手冊、線索內容不在這裡（見 ../view.js）

// 大廳卡片用（不含任何劇情內容）
const catalogEntry = s => ({
  id: s.id, title: s.title, summary: s.summary,
  players: s.players.max, durationMin: s.durationMin, difficulty: s.difficulty,
  tags: s.tags ?? [], cover: s.cover ?? null,
});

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
    ambient: s.ambient ?? null, // 遊戲中的環境音（種類見 protocol 的 ambients）
    prologue: prologueOf(s),
    opening: s.acts[0]?.narration ?? [], // 序幕旁白：接在序章後面、翻開手冊前看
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

module.exports = { catalogEntry, publicScript };

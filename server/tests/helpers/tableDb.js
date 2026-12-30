'use strict';

// 整合測試用的記憶體假 DB（任意資料表），支援遊戲模組用到的 Supabase 查詢寫法：
// select（含 count／head）、eq、lt、gt、in、not in、not is null、order、range、limit、single、maybeSingle、insert、update、upsert、delete
// 只需要 rooms / players 的遊戲用 mockDb.js 就夠了。
function makeTableDb(seed = {}) {
  const tables = Object.fromEntries(Object.entries(seed).map(([name, rows]) => [name, rows.map(r => ({ ...r }))]));
  let nextId = 1;

  const parseList = text => text.replace(/^\(|\)$/g, '').split(',');

  function from(name) {
    const rows = (tables[name] ??= []);
    let op = 'select', payload, conflict = ['id'], wantOne = false, wantMaybe = false;
    let head = false, count = false, orderBy = null, descending = false, range = null;
    const filters = [];
    const match = r => filters.every(f => f(r));
    const add = (data) => {
      const row = { id: nextId++, created_at: new Date().toISOString(), ...data };
      rows.push(row);
      return row;
    };

    function exec() {
      if (op === 'insert') {
        const key = name === 'game_snapshots' ? 'room_id' : 'id'; // 主鍵
        if (payload[key] !== undefined && rows.some(r => r[key] === payload[key])) {
          return { data: null, error: { code: '23505', message: 'duplicate key value' } };
        }
        return { data: [add(payload)], error: null };
      }
      if (op === 'upsert') {
        const old = rows.find(r => conflict.every(c => r[c] === payload[c]));
        return { data: [old ? Object.assign(old, payload) : add(payload)], error: null };
      }
      const hit = rows.filter(match);
      if (op === 'update') { hit.forEach(r => Object.assign(r, payload)); return { data: hit, error: null }; }
      if (op === 'delete') { tables[name] = rows.filter(r => !match(r)); return { data: null, error: null }; }
      let list = hit;
      if (orderBy) list = [...list].sort((a, b) => (a[orderBy] > b[orderBy] ? 1 : a[orderBy] < b[orderBy] ? -1 : 0) * (descending ? -1 : 1));
      const total = list.length;
      if (range) list = list.slice(range[0], range[1] + 1);
      return { data: head ? null : list, error: null, ...(count && { count: total }) };
    }

    // 回傳複本：真的 DB 不會讓呼叫端改到資料表內容
    function finish() {
      const res = exec();
      if (res.error || !Array.isArray(res.data)) return res;
      const data = res.data.map(r => ({ ...r }));
      if (wantOne) return data[0] ? { ...res, data: data[0] } : { data: null, error: { message: 'not found' } };
      if (wantMaybe) return { ...res, data: data[0] ?? null };
      return { ...res, data };
    }

    const q = {
      select(_cols, opts = {}) { head = !!opts.head; count = !!opts.count; return q; },
      insert(p) { op = 'insert'; payload = p; return q; },
      update(p) { op = 'update'; payload = p; return q; },
      upsert(p, opts = {}) { op = 'upsert'; payload = p; if (opts.onConflict) conflict = opts.onConflict.split(','); return q; },
      delete() { op = 'delete'; return q; },
      eq(col, v) { filters.push(r => r[col] === v); return q; },
      lt(col, v) { filters.push(r => r[col] < v); return q; },
      gt(col, v) { filters.push(r => r[col] > v); return q; },
      in(col, list) { filters.push(r => list.includes(r[col])); return q; },
      not(col, kind, v) {
        if (kind === 'in') { const list = parseList(v); filters.push(r => !list.includes(String(r[col]))); }
        else filters.push(r => (r[col] ?? null) !== v); // is null
        return q;
      },
      order(col, { ascending = true } = {}) { orderBy = col; descending = !ascending; return q; },
      range(a, b) { range = [a, b]; return q; },
      limit(n) { range = [0, n - 1]; return q; },
      single() { wantOne = true; return q; },
      maybeSingle() { wantMaybe = true; return q; },
      then(res, rej) { return Promise.resolve().then(finish).then(res, rej); },
    };
    return q;
  }

  return { from, rows: name => tables[name] ?? [] };
}

module.exports = { makeTableDb };

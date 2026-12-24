'use strict';

// 默契字囊團 — 資料存取：抽題、角色分配紀錄（房間／玩家的 DB 操作在 server/room）

const { listThemes } = require('./themeStore');
const { THEME_ALL } = require('./config');

let hasLoggedThemeColumnMissing = false;

function createStore(db) {
  return {
    async upsertSessionRole(roomId, playerId, role, quota) {
      try {
        await db.from('character_storm_sessions').upsert(
          { room_id: roomId, player_id: playerId, role, quota: quota ?? null,
            updated_at: new Date().toISOString() },
          { onConflict: 'room_id,player_id' }
        );
      } catch (err) {
        if (err?.code !== '42P01') console.error('[CS] upsertSessionRole:', err.message);
      }
    },

    async getSessionRoles(roomId) {
      try {
        const { data } = await db.from('character_storm_sessions')
          .select('player_id, role, quota').eq('room_id', roomId);
        return data ?? [];
      } catch { return []; }
    },

    async drawWord(usedIds = [], themeId = 0) {
      const usedFilter = `(${usedIds.length ? usedIds.join(',') : 0})`;

      async function drawWithoutThemeFilter() {
        const { count, error: cE } = await db.from('character_storm_words')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true).not('id', 'in', usedFilter);
        if (cE) throw cE;
        if (!count) return null;
        const offset = Math.floor(Math.random() * count);
        const { data, error } = await db.from('character_storm_words')
          .select('*').eq('is_active', true)
          .not('id', 'in', usedFilter).range(offset, offset);
        if (error) throw error;
        return data?.[0] ?? null;
      }

      async function drawByTheme(id) {
        const { count, error: cE } = await db.from('character_storm_words')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true).eq('weekday_bank', id).not('id', 'in', usedFilter);
        if (cE) throw cE;
        if (!count) return null;
        const offset = Math.floor(Math.random() * count);
        const { data, error } = await db.from('character_storm_words')
          .select('*').eq('is_active', true)
          .eq('weekday_bank', id).not('id', 'in', usedFilter).range(offset, offset);
        if (error) throw error;
        return data?.[0] ?? null;
      }

      try {
        if (themeId === THEME_ALL) return await drawWithoutThemeFilter();
        const word = await drawByTheme(themeId);
        if (!word) return await drawWithoutThemeFilter();
        return word;
      } catch (error) {
        if (error?.code === '42703') {
          if (!hasLoggedThemeColumnMissing) {
            hasLoggedThemeColumnMissing = true;
            console.warn('[CS] weekday_bank 欄位不存在，已回退為舊題庫模式');
          }
          return await drawWithoutThemeFilter();
        }
        throw error;
      }
    },

    async getAvailableThemes() {
      try {
        const ids = (await listThemes(db)).map(t => t.id);
        return ids.length ? ids : null;
      } catch {
        return null; // 欄位不存在或查詢失敗，維持預設值
      }
    },
  };
}

module.exports = { createStore };

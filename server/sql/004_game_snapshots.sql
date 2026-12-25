-- ================================================================
--  遊戲進度存檔（手動在 Supabase SQL Editor 執行一次）
--
--  伺服器重啟、部署、休眠後，用這張表接回進行中的遊戲（見 server/lib/gameSnapshots.js）。
--  還沒執行也不影響遊戲，只是重啟後會回到大廳。可以重複執行。
--
--  state 含所有人的角色與手牌，絕對不能讓 anon key 讀到：
--  開啟 RLS 且不建立任何 policy，並收回 anon / authenticated 的權限；後端用 service_role，不受 RLS 限制。
-- ================================================================

create table if not exists public.game_snapshots (
  room_id  text   primary key,
  app_id   text   not null,
  instance text   not null,   -- 哪一次啟動的伺服器寫的
  saved_at bigint not null,   -- 毫秒時間戳
  state    text   not null    -- JSON 字串（不用 jsonb：會重排欄位順序）
);

create index if not exists game_snapshots_saved_at_idx on public.game_snapshots (saved_at);

alter table public.game_snapshots enable row level security;
revoke all on table public.game_snapshots from anon, authenticated;
grant select, insert, update, delete on table public.game_snapshots to service_role;

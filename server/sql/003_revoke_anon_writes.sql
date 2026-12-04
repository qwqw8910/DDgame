-- ================================================================
--  收回前端 anon key 的寫入權限（手動在 Supabase SQL Editor 執行一次）
--
--  前端已不再直接連 Supabase：
--    - 懂我再說建房改走 socket room:create（後端用 service_role 寫入）
--    - 題庫管理改走後端 /api/km/admin（需 KM_ADMIN_PASSWORD）
--  所以 anon / authenticated 角色不需要任何寫入權限。service_role 不受影響。
--
--  只收回寫入；SELECT 保持原狀（GitHub Actions keepalive.yml 用 anon key 查 rooms 讓專案保持活動）。
--  執行前可先用下列查詢確認目前的 policy：
--    select schemaname, tablename, policyname, roles, cmd from pg_policies where schemaname = 'public';
-- ================================================================

revoke insert, update, delete on table public.questions from anon, authenticated;
revoke insert, update, delete on table public.rooms     from anon, authenticated;
revoke insert, update, delete on table public.players   from anon, authenticated;
revoke insert, update, delete on table public.rounds    from anon, authenticated;
revoke insert, update, delete on table public.guesses   from anon, authenticated;

-- 讀取權限不在這裡動：keepalive 仍需要 anon 讀 rooms。
-- 注意 rooms / players 含 host_player_id 等玩家 id，若之後改用別的方式保活，建議一併收回 anon 的 SELECT。

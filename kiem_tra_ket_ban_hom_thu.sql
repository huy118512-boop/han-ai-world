-- ================================================================
-- Smoke test cho schema Ket ban / Hom thu.
-- Chi test cau truc, KHONG chen du lieu user that.
-- ================================================================

-- 1. Kiem tra bang
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'user_memories',
    'friend_requests',
    'friendships',
    'friend_permissions',
    'letters',
    'user_blocks'
  )
order by table_name;

-- 2. Kiem tra RLS
select
  c.relname as table_name,
  c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'user_memories',
    'friend_requests',
    'friendships',
    'friend_permissions',
    'letters',
    'user_blocks'
  )
order by c.relname;

-- 3. Kiem tra cac column quan trong
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name in (
    'friend_requests',
    'friendships',
    'friend_permissions',
    'letters',
    'user_blocks'
  )
order by table_name, ordinal_position;

-- 4. Kiem tra index unique quan trong
select schemaname, tablename, indexname
from pg_indexes
where schemaname = 'public'
  and tablename in (
    'friend_requests',
    'friendships',
    'friend_permissions',
    'letters',
    'user_blocks'
  )
order by tablename, indexname;

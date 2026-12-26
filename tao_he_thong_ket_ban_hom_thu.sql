-- ================================================================
-- TRUONG GIA HAN / PURE 2D GARDEN
-- He thong Ket ban + Quyen chia se + Hom thu
--
-- Muc tieu:
--   1) Khong sua / khong dung vao han_kv_store dang co.
--   2) Idempotent: chay lai khong bi loi CREATE TABLE trung.
--   3) Dung cho backend Huan dang xac thuc bang username/token rieng.
--      Khong phu thuoc auth.users cua Supabase.
--   4) RLS duoc bat. Client browser khong duoc truy cap truc tiep.
--      Backend cua Huan dung service_role thi moi duoc thao tac.
--
-- LUU Y:
--   - Khong dat SUPABASE_KEY / DATA_ENCRYPTION_KEY vao file nay.
--   - Username phai duoc backend chuan hoa lowercase truoc khi ghi.
-- ================================================================

begin;

-- ---------------------------------------------------------------
-- 0. Utility: cap nhat updated_at
-- ---------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------
-- 1. user_memories
-- cloud_sync.py cua project da thiet ke san bang nay.
-- Payload duoc ma hoa o application layer truoc khi dua len cloud.
-- ---------------------------------------------------------------
create table if not exists public.user_memories (
  user_id text primary key,
  payload text not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_memories_updated_at
  on public.user_memories (updated_at desc);

-- ---------------------------------------------------------------
-- 2. friend_requests
-- Moi request la mot loi moi ket ban.
-- ---------------------------------------------------------------
create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  requester_username text not null,
  recipient_username text not null,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected', 'cancelled', 'expired')),
  message text,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  expires_at timestamptz,

  constraint friend_requests_no_self
    check (requester_username <> recipient_username),
  constraint friend_requests_username_format
    check (
      requester_username = lower(trim(requester_username))
      and recipient_username = lower(trim(recipient_username))
    )
);

-- Khong cho phep 2 loi moi pending nguoc chieu cung luc.
create unique index if not exists uq_friend_requests_pending_pair
  on public.friend_requests (
    least(requester_username, recipient_username),
    greatest(requester_username, recipient_username)
  )
  where status = 'pending';

create index if not exists idx_friend_requests_recipient_status
  on public.friend_requests (recipient_username, status, created_at desc);

create index if not exists idx_friend_requests_requester_status
  on public.friend_requests (requester_username, status, created_at desc);

-- ---------------------------------------------------------------
-- 3. friendships
-- Luon luu mot cap ban theo thu tu alphabet de tranh duplicate.
-- ---------------------------------------------------------------
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_a text not null,
  user_b text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status text not null default 'active'
    check (status in ('active', 'muted', 'ended')),

  constraint friendships_no_self
    check (user_a <> user_b),
  constraint friendships_canonical_pair
    check (user_a < user_b),
  constraint friendships_username_format
    check (
      user_a = lower(trim(user_a))
      and user_b = lower(trim(user_b))
    )
);

create unique index if not exists uq_friendships_pair
  on public.friendships (user_a, user_b);

create index if not exists idx_friendships_user_a
  on public.friendships (user_a, status, created_at desc);

create index if not exists idx_friendships_user_b
  on public.friendships (user_b, status, created_at desc);

 drop trigger if exists trg_friendships_updated_at on public.friendships;
create trigger trg_friendships_updated_at
before update on public.friendships
for each row
execute function public.set_updated_at();

-- ---------------------------------------------------------------
-- 4. friend_permissions
-- Quyen nay la QUYEN cua owner doi voi friend.
--
-- Vi du:
--   owner = minh, friend = ban_A, can_view_garden = true
--   => minh cho ban_A xem vuon cua minh.
--
-- Hai ben co the cau hinh doc lap.
-- Tat ca default = false de khong vo tinh lo du lieu.
-- ---------------------------------------------------------------
create table if not exists public.friend_permissions (
  id uuid primary key default gen_random_uuid(),
  friendship_id uuid not null references public.friendships(id) on delete cascade,
  owner_username text not null,
  friend_username text not null,

  can_view_profile boolean not null default false,
  can_view_garden boolean not null default false,
  can_view_personality boolean not null default false,
  can_view_memories boolean not null default false,
  can_use_shared_context_with_han boolean not null default false,
  can_receive_letters boolean not null default true,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint friend_permissions_not_self
    check (owner_username <> friend_username),
  constraint friend_permissions_username_format
    check (
      owner_username = lower(trim(owner_username))
      and friend_username = lower(trim(friend_username))
    ),
  constraint friend_permissions_exact_owner_friend
    unique (friendship_id, owner_username, friend_username)
);

create index if not exists idx_friend_permissions_friend
  on public.friend_permissions (friend_username, owner_username);

create index if not exists idx_friend_permissions_owner
  on public.friend_permissions (owner_username, friend_username);

drop trigger if exists trg_friend_permissions_updated_at on public.friend_permissions;
create trigger trg_friend_permissions_updated_at
before update on public.friend_permissions
for each row
execute function public.set_updated_at();

-- ---------------------------------------------------------------
-- 5. letters
-- Thu rieng giua 2 tai khoan.
-- Attachment de dang URL/storage reference; khong nhan Base64 lon trong DB.
-- ---------------------------------------------------------------
create table if not exists public.letters (
  id uuid primary key default gen_random_uuid(),
  sender_username text not null,
  recipient_username text not null,
  body text not null default '',
  attachment_url text,
  attachment_type text,
  reply_to_id uuid references public.letters(id) on delete set null,

  created_at timestamptz not null default now(),
  read_at timestamptz,
  sender_deleted_at timestamptz,
  recipient_deleted_at timestamptz,

  constraint letters_no_self
    check (sender_username <> recipient_username),
  constraint letters_nonempty_content
    check (length(trim(body)) > 0 or attachment_url is not null),
  constraint letters_username_format
    check (
      sender_username = lower(trim(sender_username))
      and recipient_username = lower(trim(recipient_username))
    )
);

create index if not exists idx_letters_recipient_inbox
  on public.letters (recipient_username, created_at desc)
  where recipient_deleted_at is null;

create index if not exists idx_letters_sender_sent
  on public.letters (sender_username, created_at desc)
  where sender_deleted_at is null;

create index if not exists idx_letters_unread
  on public.letters (recipient_username, created_at desc)
  where read_at is null and recipient_deleted_at is null;

create index if not exists idx_letters_reply_to
  on public.letters (reply_to_id)
  where reply_to_id is not null;

-- ---------------------------------------------------------------
-- 6. user_blocks
-- Can thiet cho he thong xa hoi de chan loi moi / thu.
-- ---------------------------------------------------------------
create table if not exists public.user_blocks (
  blocker_username text not null,
  blocked_username text not null,
  created_at timestamptz not null default now(),

  primary key (blocker_username, blocked_username),

  constraint user_blocks_no_self
    check (blocker_username <> blocked_username),
  constraint user_blocks_username_format
    check (
      blocker_username = lower(trim(blocker_username))
      and blocked_username = lower(trim(blocked_username))
    )
);

create index if not exists idx_user_blocks_blocked
  on public.user_blocks (blocked_username, created_at desc);

-- ---------------------------------------------------------------
-- 7. Bao ve: bat RLS tren tat ca bang moi.
-- Client browser khong duoc noi truc tiep voi cac bang nay.
-- Backend Huan truy cap bang service_role.
-- ---------------------------------------------------------------
alter table public.user_memories enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.friend_permissions enable row level security;
alter table public.letters enable row level security;
alter table public.user_blocks enable row level security;

-- Khong cho anon/authenticated truy cap truc tiep.
-- Service role cua backend van co the truy cap va bypass RLS.
revoke all on table public.user_memories from anon, authenticated;
revoke all on table public.friend_requests from anon, authenticated;
revoke all on table public.friendships from anon, authenticated;
revoke all on table public.friend_permissions from anon, authenticated;
revoke all on table public.letters from anon, authenticated;
revoke all on table public.user_blocks from anon, authenticated;

commit;

-- ================================================================
-- XAC NHAN SAU KHI CHAY
-- ================================================================
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'han_kv_store',
    'user_memories',
    'friend_requests',
    'friendships',
    'friend_permissions',
    'letters',
    'user_blocks'
  )
order by table_name;

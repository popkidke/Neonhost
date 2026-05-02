-- ============ ROLES ============
create type public.app_role as enum ('admin', 'user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role app_role not null default 'user',
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  )
$$;

create policy "Users view own roles"
  on public.user_roles for select
  to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- ============ COIN BALANCES ============
create table public.coin_balances (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  total_purchased integer not null default 0,
  total_spent integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.coin_balances enable row level security;

create policy "Users view own balance"
  on public.coin_balances for select
  to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- ============ COIN TRANSACTIONS (audit log) ============
create table public.coin_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null, -- positive = credit, negative = debit
  kind text not null check (kind in ('purchase','deploy_charge','admin_grant','refund','bonus')),
  reference text,
  note text,
  created_at timestamptz not null default now()
);

create index idx_coin_tx_user on public.coin_transactions(user_id, created_at desc);

alter table public.coin_transactions enable row level security;

create policy "Users view own transactions"
  on public.coin_transactions for select
  to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- ============ COIN PACKS ============
create table public.coin_packs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  pks integer not null check (pks > 0),
  price_kes integer not null check (price_kes > 0),
  bonus_pks integer not null default 0,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.coin_packs enable row level security;

create policy "Anyone can view active coin packs"
  on public.coin_packs for select
  to authenticated, anon
  using (active = true);

insert into public.coin_packs (name, pks, price_kes, bonus_pks, sort_order) values
  ('Starter',  10,  100, 0,  1),
  ('Booster',  30,  250, 5,  2),
  ('Pro',      60,  450, 15, 3),
  ('Mega',    150, 1000, 50, 4);

-- ============ PAYMENTS (M-Pesa STK Push) ============
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pack_id uuid references public.coin_packs(id) on delete set null,
  phone_number text not null,
  amount_kes integer not null,
  pks_amount integer not null,
  status text not null default 'pending' check (status in ('pending','success','failed','cancelled')),
  checkout_request_id text,
  merchant_request_id text,
  provider_response jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_payments_user on public.payments(user_id, created_at desc);
create index idx_payments_checkout on public.payments(checkout_request_id);

alter table public.payments enable row level security;

create policy "Users view own payments"
  on public.payments for select
  to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- ============ ADMIN: extra access to deployments + profiles ============
create policy "Admins view all deployments"
  on public.deployments for select
  to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create policy "Admins delete any deployment"
  on public.deployments for delete
  to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create policy "Admins view all profiles"
  on public.profiles for select
  to authenticated
  using (public.has_role(auth.uid(), 'admin'));

-- ============ TRIGGERS ============
-- Update timestamps
create trigger trg_coin_balances_updated
  before update on public.coin_balances
  for each row execute function public.set_updated_at();

create trigger trg_payments_updated
  before update on public.payments
  for each row execute function public.set_updated_at();

-- Auto-create coin balance + assign admin role for the seeded admin email on signup
create or replace function public.handle_new_user_coins()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.coin_balances (user_id, balance) values (new.id, 0)
    on conflict (user_id) do nothing;
  if lower(new.email) = 'iantaracha@gmail.com' then
    insert into public.user_roles (user_id, role) values (new.id, 'admin')
      on conflict (user_id, role) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_coins on auth.users;
create trigger on_auth_user_created_coins
  after insert on auth.users
  for each row execute function public.handle_new_user_coins();

-- Backfill: existing users get balances; existing iantaracha@gmail.com gets admin
insert into public.coin_balances (user_id, balance)
select id, 0 from auth.users
on conflict (user_id) do nothing;

insert into public.user_roles (user_id, role)
select id, 'admin'::app_role from auth.users where lower(email) = 'iantaracha@gmail.com'
on conflict (user_id, role) do nothing;
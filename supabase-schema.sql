-- Birdie - Database Schema
-- Run this in your Supabase SQL Editor (supabase.com → your project → SQL Editor)

create table rounds (
  id uuid default gen_random_uuid() primary key,
  created_at timestamptz default now(),
  week_label text not null,
  days text[] not null default '{}',
  is_active boolean default true
);

create table availability (
  id uuid default gen_random_uuid() primary key,
  round_id uuid references rounds(id) on delete cascade,
  player text not null,
  available_days text[] not null default '{}',
  created_at timestamptz default now(),
  unique(round_id, player)
);

create table course_options (
  id uuid default gen_random_uuid() primary key,
  round_id uuid references rounds(id) on delete cascade,
  course_name text not null,
  tee_time text,
  price text,
  added_by text,
  created_at timestamptz default now()
);

create table votes (
  id uuid default gen_random_uuid() primary key,
  round_id uuid references rounds(id) on delete cascade,
  player text not null,
  option_id uuid references course_options(id) on delete cascade,
  created_at timestamptz default now(),
  unique(round_id, player)
);

-- Open access policies (small private group app, no auth needed)
alter table rounds enable row level security;
alter table availability enable row level security;
alter table course_options enable row level security;
alter table votes enable row level security;

create policy "open" on rounds for all using (true) with check (true);
create policy "open" on availability for all using (true) with check (true);
create policy "open" on course_options for all using (true) with check (true);
create policy "open" on votes for all using (true) with check (true);

-- Enable realtime so everyone sees updates live
alter publication supabase_realtime add table rounds;
alter publication supabase_realtime add table availability;
alter publication supabase_realtime add table course_options;
alter publication supabase_realtime add table votes;

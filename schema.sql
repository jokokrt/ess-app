-- Datenbank für die Ess-App. Einmal im Supabase "SQL Editor" ausführen.
-- Jede Tabelle hat user_id + Row Level Security: nur der eingeloggte Nutzer sieht seine Zeilen.

-- Eine "Sache" = etwas, das im Vorrat sein soll (z. B. "Nudeln", "TK-Pizza Salami").
create table sachen (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  name       text not null,
  ort        text not null default 'Schrank',        -- Kühlschrank, Tiefkühler, Schrank, ...
  art        text not null default 'stueck' check (art in ('stueck', 'ampel')),
  menge      int  not null default 0,                -- nur für art = 'stueck'
  ampel      text not null default 'gruen' check (ampel in ('gruen', 'gelb', 'rot')),  -- nur für art = 'ampel'
  mindest    int  not null default 0,                -- Stück: unter diesem Wert -> Einkaufsliste. 0 = egal
  ab_gelb    boolean not null default false,         -- Ampel: schon bei Gelb auf die Liste?
  created_at timestamptz not null default now()
);

-- Welcher Barcode gehört zu welcher Sache (mehrere Barcodes pro Sache möglich).
create table barcodes (
  code        text not null,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  sache_id    bigint not null references sachen on delete cascade,
  produktname text,
  primary key (user_id, code)
);

-- Sachen, die man von Hand auf die Einkaufsliste schreibt.
-- (Was unter dem Mindestbestand ist, rechnet die App selbst aus.)
create table einkauf_extra (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  text       text not null,
  created_at timestamptz not null default now()
);

alter table sachen        enable row level security;
alter table barcodes      enable row level security;
alter table einkauf_extra enable row level security;

create policy "nur eigene" on sachen        for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "nur eigene" on barcodes      for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "nur eigene" on einkauf_extra for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Rechte für eingeloggte Nutzer (neue Supabase-Projekte vergeben die nicht automatisch).
grant usage on schema public to authenticated;
grant select, insert, update, delete on sachen, barcodes, einkauf_extra to authenticated;

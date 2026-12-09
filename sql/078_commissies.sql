-- =====================================================================
--  BROS Planbord — databasescript 078: commissies op de meetstaat (v1.90)
--  Een project dat via een externe partij binnenkomt, kan een commissie dragen: een % van de klantprijs of een vast bedrag,
--  op alle posten of op een selectie (hele loten en/of losse posten). De commissie zit onzichtbaar in de klantprijs:
--      klant-EP = onze EP / (1 − commissie)          (onze EP = kostprijs × (1 + marge), op de cent)
--  zodat de partner exact zijn % krijgt van wat de klant voor die posten betaalt. De marge van BROS blijft erbuiten.
--  - commissies: per project en partner; soort 'pct' (waarde = %) of 'bedrag' (waarde = € excl. btw, verdeeld over de selectie).
--    loten = hele loten (leeg/null = alle posten), posten_in = losse posten erbij, posten_uit = posten eruit.
--    Meer- en minwerk in een gekozen lot (of op een gekozen post) krijgt de commissie automatisch mee.
--  - commissie_posten: het aandeel per post, bijgehouden door commissie_herreken() (enkel de databank schrijft hierin).
--    Posten met een klantakkoord of in een open voorstel liggen vast: hun commissie (en dus hun klantprijs) verandert niet meer.
--    Posten uit een keuze van de klant krijgen geen commissie (de klant koos die prijs zelf).
--  - commissie_betalingen: uitbetalingen aan de partner.
--  - meetstaat_posten_v, klant_meetstaat en vordering_bevriezen rekenen met de klantprijs inclusief commissie;
--    meetstaat_posten_v krijgt achteraan basis_ep (onze EP zonder commissie) en commissie (aandeel, enkel beheer).
--  Alleen beheer ziet en beheert commissies. Vereist schema 77. Mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 77 then
    raise exception 'Voer eerst de scripts tot en met 077 uit.';
  end if;
end $$;

-- ---------- 1. tabellen ----------
create table if not exists public.commissies (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projecten(id) on delete cascade,
  contact_id  uuid references public.contacten(id) on delete set null,
  partner     text not null default '',
  soort       text not null default 'pct',
  waarde      numeric(12,4) not null default 0,
  loten       int[],
  posten_in   uuid[] not null default '{}',
  posten_uit  uuid[] not null default '{}',
  opmerking   text not null default '',
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.commissies drop constraint if exists commissies_chk;
alter table public.commissies add constraint commissies_chk check (soort in ('pct', 'bedrag') and waarde >= 0 and (soort <> 'pct' or waarde <= 40));
create index if not exists commissies_project_idx on public.commissies(project_id);

create table if not exists public.commissie_posten (
  commissie_id uuid not null references public.commissies(id) on delete cascade,
  post_id      uuid not null references public.meetstaat_posten(id) on delete cascade,
  aandeel      numeric(14,12) not null,
  primary key (commissie_id, post_id)
);
create index if not exists commissie_posten_post_idx on public.commissie_posten(post_id);

create table if not exists public.commissie_betalingen (
  id           uuid primary key default gen_random_uuid(),
  commissie_id uuid not null references public.commissies(id) on delete cascade,
  datum        date not null default current_date,
  bedrag       numeric(12,2) not null,
  omschrijving text not null default '',
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now()
);
create index if not exists commissie_betalingen_c_idx on public.commissie_betalingen(commissie_id);

alter table public.commissies enable row level security;
alter table public.commissie_posten enable row level security;
alter table public.commissie_betalingen enable row level security;
drop policy if exists cm_beheer on public.commissies;
create policy cm_beheer on public.commissies for all to authenticated using (public.is_beheer()) with check (public.is_beheer());
drop policy if exists cmp_lees on public.commissie_posten;
create policy cmp_lees on public.commissie_posten for select to authenticated using (public.is_beheer());
drop policy if exists cmb_beheer on public.commissie_betalingen;
create policy cmb_beheer on public.commissie_betalingen for all to authenticated using (public.is_beheer()) with check (public.is_beheer());
revoke all on public.commissies, public.commissie_posten, public.commissie_betalingen from anon;
grant select, insert, update, delete on public.commissies, public.commissie_betalingen to authenticated;
revoke insert, update, delete on public.commissie_posten from authenticated;
grant select on public.commissie_posten to authenticated;

-- ---------- 2. rekenregels ----------
-- klant-EP uit onze EP en het totale commissie-aandeel (op de cent; nooit meer dan 90 % commissie)
create or replace function public.ms_ep_commissie(p_basis numeric, p_aandeel numeric)
returns numeric language sql immutable as $$
  select case when coalesce(p_aandeel, 0) > 0 then round(coalesce(p_basis, 0) / (1 - least(p_aandeel, 0.9)), 2) else coalesce(p_basis, 0) end;
$$;

-- de posten van een project met onze prijs (zonder commissie, met teken) en of hun commissie vastligt:
-- klantakkoord, of opgenomen in een open of goedgekeurd voorstel aan de klant (ook tijdens het goedkeuren zelf)
create or replace function public.commissie_basis(p_project uuid)
returns table (id uuid, lot int, status text, herkomst uuid, basis numeric, vast boolean, keuze boolean)
language sql stable security definer set search_path = public as $$
  select m.id, m.lot, m.status, m.herkomst_post_id,
         round(case when m.status = 'minwerk' then -abs(coalesce(m.hoeveelheid, 0)) else coalesce(m.hoeveelheid, 0) end
               * round(coalesce(pr.eenheidsprijs, 0) * (1 + coalesce(pr.marge, l.marge, 0)), 2), 2),
         m.akkoord_op is not null
           or exists (select 1 from public.goedkeuringen g
                       where g.project_id = m.project_id and g.status in ('open', 'akkoord') and jsonb_typeof(g.posten) = 'array'
                         and g.posten @> jsonb_build_array(jsonb_build_object('id', m.id::text))),
         exists (select 1 from public.keuzes kz where kz.meerwerk_post = m.id)
    from public.meetstaat_posten m join public.loten l on l.nr = m.lot left join public.meetstaat_prijzen pr on pr.post_id = m.id
   where m.project_id = p_project;
$$;
revoke all on function public.commissie_basis(uuid) from public, anon, authenticated;

-- hoort een post bij de selectie van een commissie? (meer-/minwerk op een gekozen post volgt die post)
create or replace function public.commissie_geldt(p_loten int[], p_in uuid[], p_uit uuid[], p_id uuid, p_lot int, p_status text, p_herkomst uuid)
returns boolean language sql immutable as $$
  select p_status <> 'vervallen' and not (p_id = any (coalesce(p_uit, '{}')))
     and (p_id = any (coalesce(p_in, '{}')) or p_loten is null or p_lot = any (p_loten) or (p_herkomst is not null and p_herkomst = any (coalesce(p_in, '{}'))));
$$;

-- ligt de commissie van deze post vast?
create or replace function public.commissie_post_vast(p_post uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select x.vast from public.commissie_basis((select project_id from public.meetstaat_posten where id = p_post)) x where x.id = p_post), false);
$$;

-- herrekent het aandeel per post voor alle commissies van een project (enkel posten die niet vastliggen)
create or replace function public.commissie_herreken(p_project uuid)
returns void language plpgsql security definer set search_path = public as $$
declare k record; c numeric; s_rest numeric; b_vast numeric; b_rest numeric;
begin
  if p_project is null or not exists (select 1 from public.commissies where project_id = p_project) then return; end if;
  for k in select * from public.commissies where project_id = p_project order by created_at, id loop
    -- weg: posten uit een keuze van de klant, en vrije posten die er niet (meer) bij horen
    delete from public.commissie_posten cp using public.commissie_basis(p_project) x
     where cp.commissie_id = k.id and cp.post_id = x.id
       and (x.keuze or (not x.vast and not public.commissie_geldt(k.loten, k.posten_in, k.posten_uit, x.id, x.lot, x.status, x.herkomst)));
    if k.soort = 'pct' then
      c := k.waarde / 100;
    else
      -- vast bedrag: wat al vastligt telt mee, de rest krijgt één gelijk % op alle vrije posten
      select coalesce(sum(x.basis * cp.aandeel / (1 - least(t.tot, 0.9))), 0) into b_vast
        from public.commissie_posten cp join public.commissie_basis(p_project) x on x.id = cp.post_id
        cross join lateral (select sum(c2.aandeel) as tot from public.commissie_posten c2 where c2.post_id = cp.post_id) t
       where cp.commissie_id = k.id and x.vast;
      select coalesce(sum(x.basis), 0) into s_rest from public.commissie_basis(p_project) x
       where not x.vast and not x.keuze and public.commissie_geldt(k.loten, k.posten_in, k.posten_uit, x.id, x.lot, x.status, x.herkomst);
      b_rest := k.waarde - b_vast;
      c := case when b_rest > 0.004 and s_rest + b_rest > 0.004 then b_rest / (s_rest + b_rest) else 0 end;
    end if;
    c := least(greatest(coalesce(c, 0), 0), 0.45);
    if c <= 0 then
      delete from public.commissie_posten cp using public.commissie_basis(p_project) x where cp.commissie_id = k.id and cp.post_id = x.id and not x.vast;
    else
      insert into public.commissie_posten (commissie_id, post_id, aandeel)
        select k.id, x.id, round(c, 12) from public.commissie_basis(p_project) x
         where not x.vast and not x.keuze and public.commissie_geldt(k.loten, k.posten_in, k.posten_uit, x.id, x.lot, x.status, x.herkomst)
        on conflict (commissie_id, post_id) do update set aandeel = excluded.aandeel
        where public.commissie_posten.aandeel is distinct from excluded.aandeel;
    end if;
  end loop;
end $$;
revoke all on function public.commissie_herreken(uuid) from public, anon, authenticated;   -- enkel via de triggers
revoke all on function public.commissie_post_vast(uuid) from public, anon, authenticated;

-- ---------- 3. automatisch herrekenen ----------
create or replace function public.commissie_trig_project()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'meetstaat_prijzen' then
    perform public.commissie_herreken((select project_id from public.meetstaat_posten where id = coalesce(new.post_id, old.post_id)));
  elsif tg_table_name = 'keuzes' then
    perform public.commissie_herreken(coalesce(new.project_id, old.project_id));
  else
    perform public.commissie_herreken(coalesce(new.project_id, old.project_id));
    if tg_op = 'UPDATE' and new.project_id is distinct from old.project_id then perform public.commissie_herreken(old.project_id); end if;
  end if;
  return null;
end $$;
drop trigger if exists commissies_herreken on public.commissies;
create trigger commissies_herreken after insert or update on public.commissies for each row execute function public.commissie_trig_project();
drop trigger if exists meetstaat_posten_commissie on public.meetstaat_posten;
create trigger meetstaat_posten_commissie after insert or delete or update of hoeveelheid, lot, status, project_id, herkomst_post_id, akkoord_op on public.meetstaat_posten
  for each row execute function public.commissie_trig_project();
drop trigger if exists meetstaat_prijzen_commissie on public.meetstaat_prijzen;
create trigger meetstaat_prijzen_commissie after insert or delete or update of eenheidsprijs, marge on public.meetstaat_prijzen
  for each row execute function public.commissie_trig_project();
drop trigger if exists goedkeuringen_commissie on public.goedkeuringen;
create trigger goedkeuringen_commissie after insert or update of status, posten on public.goedkeuringen
  for each row execute function public.commissie_trig_project();
drop trigger if exists keuzes_commissie on public.keuzes;
create trigger keuzes_commissie after insert or update of meerwerk_post on public.keuzes
  for each row execute function public.commissie_trig_project();

-- standaardmarge van een lot gewijzigd: projecten met een vast commissiebedrag herrekenen
create or replace function public.commissie_trig_lot()
returns trigger language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if new.marge is distinct from old.marge then
    for pid in select distinct c.project_id from public.commissies c where c.soort = 'bedrag' loop perform public.commissie_herreken(pid); end loop;
  end if;
  return null;
end $$;
drop trigger if exists loten_commissie on public.loten;
create trigger loten_commissie after update of marge on public.loten for each row execute function public.commissie_trig_lot();

-- een commissie die in goedgekeurde prijzen zit, kan niet weg (de klantprijs ligt vast) — zet ze dan op 0
create or replace function public.commissie_verwijderen()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not exists (select 1 from public.projecten where id = old.project_id) then return old; end if;   -- project verwijderd
  select count(*) into n from public.commissie_posten cp where cp.commissie_id = old.id and public.commissie_post_vast(cp.post_id);
  if n > 0 then
    raise exception 'Deze commissie zit in % post% die de klant goedkeurde of die in een open voorstel staan: die klantprijzen liggen vast. Zet de commissie op 0 om ze voor de andere posten te stoppen.', n, case when n = 1 then '' else 'en' end;
  end if;
  return old;
end $$;
drop trigger if exists commissies_verwijderen on public.commissies;
create trigger commissies_verwijderen before delete on public.commissies for each row execute function public.commissie_verwijderen();

create or replace function public.commissie_aangepast()
returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists commissies_aangepast on public.commissies;
create trigger commissies_aangepast before update on public.commissies for each row execute function public.commissie_aangepast();

-- ---------- 4. views en facturen: klantprijs inclusief commissie ----------
-- team: zelfde kolommen als script 061 (verkoop_ep = klantprijs), nieuw achteraan basis_ep en commissie
create or replace view public.meetstaat_posten_v as
  select m.id, m.project_id, m.post_id, m.lot, m.code, m.groep, m.omschrijving, m.locatie, m.eenheid, m.prijstype, m.hoeveelheid,
         m.btw, m.status, m.vakman, m.te_bestellen, m.besteld, m.leverdatum, m.geleverd, m.leverancier, m.artikelnr, m.opmerking,
         m.volgorde, m.created_by, m.created_at, m.updated_at, m.akkoord_op, m.akkoord_goedkeuring,
         case when (select public.is_beheer()) then pr.eenheidsprijs else null::numeric end as eenheidsprijs,
         case when (select public.is_beheer()) then pr.marge else null::numeric end as marge,
         public.ms_ep_commissie(b.ep, cm.aandeel) as verkoop_ep,
         m.herkomst_post_id, m.herkomst_soort,
         b.ep as basis_ep,
         case when (select public.is_beheer()) then cm.aandeel else null::numeric end as commissie
  from public.meetstaat_posten m
  left join public.meetstaat_prijzen pr on pr.post_id = m.id
  join public.loten l on l.nr = m.lot
  cross join lateral (select round(coalesce(pr.eenheidsprijs, 0) * (1 + coalesce(pr.marge, l.marge, 0)), 2) as ep) b
  left join lateral (select sum(cp.aandeel) as aandeel from public.commissie_posten cp where cp.post_id = m.id) cm on true
  where (select public.is_intern());

-- klant: zelfde kolommen als script 033
create or replace view public.klant_meetstaat as
  select m.id, m.project_id, m.lot, m.code, m.groep, m.omschrijving, m.locatie, m.eenheid, m.prijstype, m.hoeveelheid,
         public.ms_ep_commissie(b.ep, cm.aandeel) as prijs,
         round(m.hoeveelheid * public.ms_ep_commissie(b.ep, cm.aandeel), 2) as totaal,
         m.btw, m.status, m.volgorde, m.leverdatum, m.geleverd, m.akkoord_op
  from public.meetstaat_posten m
  left join public.meetstaat_prijzen pr on pr.post_id = m.id
  join public.loten l on l.nr = m.lot
  cross join lateral (select round(coalesce(pr.eenheidsprijs, 0) * (1 + coalesce(pr.marge, l.marge, 0)), 2) as ep) b
  left join lateral (select sum(cp.aandeel) as aandeel from public.commissie_posten cp where cp.post_id = m.id) cm on true
  where m.project_id in (select public.klant_projecten());

-- factuurbedrag bevriezen: zelfde regel als script 033, met de klantprijs inclusief commissie
create or replace function public.vordering_bevriezen()
returns trigger language plpgsql security definer set search_path = public as $$
declare e numeric; b numeric;
begin
  if new.status = 'opgemaakt' then
    if tg_op = 'UPDATE' and old.status is distinct from 'opgemaakt' then new.btw_bedrag := null; end if;
    return new;
  end if;
  if new.bedrag_excl is not null and new.btw_bedrag is not null
     and (tg_op = 'INSERT' or new.bedrag_excl is not distinct from old.bedrag_excl or new.btw_bedrag is distinct from old.btw_bedrag) then
    return new;
  end if;
  with posten as (
    select m.id, m.lot, coalesce(m.btw, 0) as btw, x.totaal * case when m.status = 'minwerk' then -sign(x.totaal) else 1 end as bedrag
      from public.meetstaat_posten m
      cross join lateral (select round(coalesce(m.hoeveelheid, 0) * public.ms_ep_commissie(round(coalesce(pr.eenheidsprijs, 0) * (1 + coalesce(pr.marge, l.marge, 0)), 2),
                                                                       (select sum(cp.aandeel) from public.commissie_posten cp where cp.post_id = m.id)), 2) as totaal
                            from public.loten l left join public.meetstaat_prijzen pr on pr.post_id = m.id where l.nr = m.lot) x
     where m.project_id = new.project_id and m.status <> 'vervallen'
       and (m.status in ('meerwerk', 'minwerk')) = (new.soort = 'meerwerk')
  ), met_pct as (
    select p.*, coalesce((select r.pct from public.vordering_regels r where r.vordering_id = new.id and r.post_id = p.id limit 1),
                         (select r.pct from public.vordering_regels r where r.vordering_id = new.id and r.post_id is null and r.lot = p.lot limit 1)) as pct
      from posten p
  )
  select coalesce(sum(pct * bedrag), 0), coalesce(sum(pct * bedrag * btw), 0) into e, b from met_pct where pct is not null;
  if new.bedrag_excl is null then new.bedrag_excl := round(e, 2); end if;
  if new.btw_bedrag is null or (tg_op = 'UPDATE' and new.bedrag_excl is distinct from old.bedrag_excl and new.btw_bedrag is not distinct from old.btw_bedrag) then
    new.btw_bedrag := case when abs(e) > 0.005 then round(b * new.bedrag_excl / e, 2) when abs(new.bedrag_excl) < 0.005 then 0 else null end;
  end if;
  return new;
end $$;

-- ---------- 5. live bijwerken (wijzigingenlogboek van script 065) ----------
do $$ begin
  drop trigger if exists pb_wijz on public.commissies;
  create trigger pb_wijz after insert or update or delete on public.commissies for each row execute function public.pb_wijziging('commissies', 'id');
  drop trigger if exists pb_wijz on public.commissie_betalingen;
  create trigger pb_wijz after insert or update or delete on public.commissie_betalingen for each row execute function public.pb_wijziging('commissie_betalingen', 'id');
  drop trigger if exists pb_wijz on public.commissie_posten;
  create trigger pb_wijz after insert or update or delete on public.commissie_posten for each row execute function public.pb_wijziging('commissie_posten', '*');
  -- een ander aandeel = een andere klantprijs: de post opnieuw ophalen (voor iedereen van het team)
  drop trigger if exists pb_wijz_post on public.commissie_posten;
  create trigger pb_wijz_post after insert or update or delete on public.commissie_posten for each row execute function public.pb_wijziging('meetstaat_posten', 'post_id');
end $$;
drop policy if exists pw_lezen on public.pb_wijzigingen;
create policy pw_lezen on public.pb_wijzigingen for select to authenticated
  using ((select public.is_intern()) and ((select public.is_beheer()) or tabel not in ('yuki_facturen', 'tarieven', 'fin_plan', 'fin_vaste_kosten', 'fin_instellingen', 'aannemer_facturen', 'betaalherinneringen',
                                                                                     'commissies', 'commissie_posten', 'commissie_betalingen')));

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(78, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 3 | 2 | 78 terug (tabellen, nieuwe kolommen in de teamview, schemaversie)
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('commissies', 'commissie_posten', 'commissie_betalingen'))::int as tabellen,
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'meetstaat_posten_v' and column_name in ('basis_ep', 'commissie'))::int as teamview,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;

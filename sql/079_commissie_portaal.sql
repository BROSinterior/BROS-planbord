-- =====================================================================
--  BROS Planbord — databasescript 079: de aanbrenger ziet zijn commissie in het portaal (v1.91)
--  - commissie_stand(id): de stand van één commissie — totaal (in de klantprijs), gefactureerd aan de klant, verdiend
--    (naargelang de klant de facturen betaalde) en uitbetaald. Zelfde rekenregels als het Planbord (commissie.js / vordCalc).
--    Toegang: beheer, de partner zelf (zijn contact) en het Drive-script (service key).
--  - mijn_commissies en mijn_commissie_betalingen: enkel de eigen commissies en uitbetalingen van wie inlogt
--    (klanten- of aannemersportaal), zonder posten, prijzen of marges.
--  Vereist schema 78. Mag opnieuw uitgevoerd worden.
-- =====================================================================

do $$ begin
  if coalesce((select (value->>'versie_schema')::int from public.instellingen where key = 'app'), 0) < 78 then
    raise exception 'Voer eerst de scripts tot en met 078 uit.';
  end if;
end $$;

-- per post van het project: klantbedrag en het deel van deze commissie (€, met teken; minwerk negatief)
create or replace function public.commissie_post_bedragen(p_id uuid)
returns table (post_id uuid, lot int, mw boolean, btw numeric, klant numeric, cm numeric)
language sql stable security definer set search_path = public as $$
  select m.id, m.lot, m.status in ('meerwerk', 'minwerk'), coalesce(m.btw, 0),
         case when m.status = 'minwerk' then -abs(x.kt) else x.kt end,
         case when t.a > 0 and cp.aandeel is not null
              then ((case when m.status = 'minwerk' then -abs(x.kt) else x.kt end) - (case when m.status = 'minwerk' then -abs(x.bt) else x.bt end)) * cp.aandeel / t.a
              else 0 end
    from public.meetstaat_posten m
    join public.loten l on l.nr = m.lot
    left join public.meetstaat_prijzen pr on pr.post_id = m.id
    cross join lateral (select round(coalesce(pr.eenheidsprijs, 0) * (1 + coalesce(pr.marge, l.marge, 0)), 2) as ep) b
    cross join lateral (select coalesce(sum(c2.aandeel), 0) as a from public.commissie_posten c2 where c2.post_id = m.id) t
    left join public.commissie_posten cp on cp.post_id = m.id and cp.commissie_id = p_id
    cross join lateral (select round(coalesce(m.hoeveelheid, 0) * public.ms_ep_commissie(b.ep, t.a), 2) as kt, round(coalesce(m.hoeveelheid, 0) * b.ep, 2) as bt) x
   where m.project_id = (select c.project_id from public.commissies c where c.id = p_id) and m.status <> 'vervallen';
$$;
revoke all on function public.commissie_post_bedragen(uuid) from public, anon, authenticated;

create or replace function public.commissie_stand(p_id uuid)
returns table (totaal numeric, gefact numeric, verschuldigd numeric, uitbetaald numeric)
language plpgsql stable security definer set search_path = public as $$
declare c record; v record; calc numeric; calc_btw numeric; d numeric; f numeric; excl numeric; incl numeric; betaald numeric; som numeric; n int;
        tg numeric := 0; ts numeric := 0;
begin
  select * into c from public.commissies where id = p_id;
  if not found then return; end if;
  -- (binnen deze functie is current_user altijd de eigenaar: kijk naar de login. Zonder login = het Drive-script met de
  --  service key of de SQL-editor; anon kan de functie niet uitvoeren.)
  if not (auth.uid() is null or coalesce(public.is_beheer(), false) or c.contact_id in (select public.mijn_contacten())) then
    return;   -- geen toegang: niets
  end if;
  for v in select * from public.vorderingen where project_id = c.project_id and status <> 'opgemaakt' loop
    select coalesce(sum(x.pct * x.klant), 0), coalesce(sum(x.pct * x.klant * x.btw), 0), coalesce(sum(x.pct * x.cm), 0) into calc, calc_btw, d
      from (select pb.*, coalesce((select r.pct from public.vordering_regels r where r.vordering_id = v.id and r.post_id = pb.post_id limit 1),
                                  (select r.pct from public.vordering_regels r where r.vordering_id = v.id and r.post_id is null and r.lot = pb.lot limit 1)) as pct
              from public.commissie_post_bedragen(p_id) pb where pb.mw = (v.soort = 'meerwerk')) x
     where x.pct is not null;
    -- verzonden/betaald: de factuur is wat telt (zelfde herschaling als vordCalc in het Planbord)
    f := case when v.bedrag_excl is not null and abs(calc) > 0.005 then v.bedrag_excl / calc else 1 end;
    excl := coalesce(v.bedrag_excl, calc);
    incl := round(excl + coalesce(v.btw_bedrag, calc_btw * f), 2);
    if v.status = 'betaald' then betaald := incl;
    else
      select count(*), coalesce(sum(b.bedrag), 0) into n, som from public.vordering_betalingen b where b.vordering_id = v.id;
      if n > 0 then betaald := incl - greatest(0, round(incl - som, 2));
      elsif v.open_bedrag is not null and v.open_bedrag > 0.009 and v.open_bedrag < incl - 0.009 then betaald := round(incl - v.open_bedrag, 2);
      else betaald := 0; end if;
    end if;
    tg := tg + d * f;
    ts := ts + d * f * (case when incl > 0.005 then least(1, betaald / incl) when v.status = 'betaald' then 1 else 0 end);
  end loop;
  return query select round(coalesce((select sum(pb.cm) from public.commissie_post_bedragen(p_id) pb), 0), 2), round(tg, 2), round(ts, 2),
                      round(coalesce((select sum(b.bedrag) from public.commissie_betalingen b where b.commissie_id = p_id), 0), 2);
end $$;
revoke all on function public.commissie_stand(uuid) from public, anon;
grant execute on function public.commissie_stand(uuid) to authenticated;   -- de functie controleert zelf wie het vraagt

-- portaal: enkel de eigen commissies (geen posten, prijzen of marges)
create or replace view public.mijn_commissies as
  select c.id, c.project_id, p.nummer, p.klant, p.naam, p.gemeente, p.status, c.soort, c.waarde, c.created_at,
         s.totaal, s.gefact, s.verschuldigd, s.uitbetaald
    from public.commissies c
    join public.projecten p on p.id = c.project_id
    cross join lateral public.commissie_stand(c.id) s
   where c.contact_id in (select public.mijn_contacten());
create or replace view public.mijn_commissie_betalingen as
  select b.id, b.commissie_id, b.datum, b.bedrag, b.omschrijving
    from public.commissie_betalingen b
    join public.commissies c on c.id = b.commissie_id
   where c.contact_id in (select public.mijn_contacten());
revoke all on public.mijn_commissies, public.mijn_commissie_betalingen from anon;
grant select on public.mijn_commissies, public.mijn_commissie_betalingen to authenticated;

update public.instellingen set value = jsonb_set(value, '{versie_schema}', to_jsonb(greatest(79, coalesce((value->>'versie_schema')::int, 0)))), updated_at = now() where key = 'app';

-- Controle: geeft 2 | 1 | 79 terug (views voor het portaal, de functie commissie_stand, schemaversie)
select (select count(*) from information_schema.views where table_schema = 'public' and table_name in ('mijn_commissies', 'mijn_commissie_betalingen'))::int as views,
       (select count(*) from pg_proc where proname = 'commissie_stand' and pronamespace = 'public'::regnamespace)::int as functie,
       (select (value->>'versie_schema')::int from public.instellingen where key = 'app') as schema;

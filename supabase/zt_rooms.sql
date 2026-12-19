-- Gra „Zarządzanie talentami”: pokoje gry (wspólny stan dla wielu urządzeń).
-- Projekt Supabase: „Moje gry”. Migracja już zastosowana – plik do dokumentacji i odtworzenia.
create table if not exists public.zt_rooms (
  code text primary key,
  state jsonb not null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.zt_rooms enable row level security;
revoke all on public.zt_rooms from anon, authenticated;

create or replace function public.zt_create(p_state jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text; i int;
begin
  if octet_length(p_state::text) > 800000 then raise exception 'state too large'; end if;
  delete from public.zt_rooms where updated_at < now() - interval '60 days';
  loop
    c := '';
    for i in 1..5 loop c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
    begin
      insert into public.zt_rooms(code, state) values (c, p_state);
      return c;
    exception when unique_violation then
    end;
  end loop;
end $$;

create or replace function public.zt_get(p_code text)
returns table(state jsonb, version integer) language sql security definer set search_path = '' stable as $$
  select r.state, r.version from public.zt_rooms r where r.code = upper(p_code);
$$;

create or replace function public.zt_put(p_code text, p_version integer, p_state jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare v integer;
begin
  if octet_length(p_state::text) > 800000 then raise exception 'state too large'; end if;
  update public.zt_rooms set state = p_state, version = version + 1, updated_at = now()
    where code = upper(p_code) and version = p_version
    returning version into v;
  return coalesce(v, -1);
end $$;

revoke all on function public.zt_create(jsonb), public.zt_get(text), public.zt_put(text, integer, jsonb) from public;
grant execute on function public.zt_create(jsonb), public.zt_get(text), public.zt_put(text, integer, jsonb) to anon, authenticated;

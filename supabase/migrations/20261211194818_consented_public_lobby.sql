-- Prepared locally. Apply only with the approved frontend release.
-- No existing table, policy, account or save is removed or replaced.
create table public.mq_public_players (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.mq_profiles(user_id) on delete cascade,
  name text not null check(length(name) between 1 and 101),
  avatar_id text not null check(avatar_id in ('gym','wizard-male','knight','surfer-male','astronaut-male','surfer-female','wizard-female','princess','painter','astronaut-female')),
  competitive_percent numeric check(competitive_percent between 0 and 100)
);
alter table public.mq_public_players enable row level security;
create policy consented_public_summaries on public.mq_public_players
  for select to anon, authenticated using (true);
revoke all on public.mq_public_players from public, anon, authenticated;
-- Column grants deliberately exclude the private account UUID, even with RLS.
grant select(id,name,avatar_id,competitive_percent) on public.mq_public_players to anon, authenticated;

create function public.mq_sync_public_player() returns trigger
language plpgsql security definer set search_path='' as $$
declare consent boolean;
begin
  select coalesce(p.document->'publicSummaryConsent'='true'::jsonb,false)
    into consent from public.mq_profiles p where p.user_id=new.user_id;
  if consent then
    insert into public.mq_public_players(owner_id,name,avatar_id,competitive_percent)
      values(new.user_id,new.summary->>'name',new.summary->>'avatarId',
        (new.summary->>'competitivePercent')::numeric)
      on conflict(owner_id) do update set name=excluded.name,avatar_id=excluded.avatar_id,
        competitive_percent=excluded.competitive_percent;
  else
    -- Withdraw only this owner's deliberately public projection, never their profile.
    delete from public.mq_public_players where owner_id=new.user_id;
  end if;
  return new;
end $$;
revoke all on function public.mq_sync_public_player() from public,anon,authenticated;
create trigger mq_public_summary_changed after insert or update on public.mq_player_summaries
  for each row execute function public.mq_sync_public_player();

create function public.mq_owns_public_player(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select (select auth.uid()) is not null and (select public.mq_member()) and exists(
    select 1 from public.mq_public_players p where p.id=p_id and p.owner_id=(select auth.uid())
  );
$$;
revoke all on function public.mq_owns_public_player(uuid) from public,anon,authenticated;
grant execute on function public.mq_owns_public_player(uuid) to authenticated;
-- Intentionally no backfill: every existing account remains private until consent.

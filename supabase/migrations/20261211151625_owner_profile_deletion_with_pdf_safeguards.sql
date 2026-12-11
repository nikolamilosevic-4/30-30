create function public.mq_delete_profile(p_revision bigint) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.mq_member() then raise exception 'Membership required.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 delete from public.mq_profiles where user_id=auth.uid() and revision=p_revision;
 if not found then raise exception 'Profile changed. Reload before deleting.'; end if;
 delete from public.mq_player_summaries where user_id=auth.uid();
 delete from public.mq_files where user_id=auth.uid();
 delete from public.mq_read_cursors where user_id=auth.uid();
end $$;
revoke all on function public.mq_delete_profile(bigint) from public,anon;
grant execute on function public.mq_delete_profile(bigint) to authenticated;
alter table public.mq_members add column pdf_uploads_blocked boolean not null default false;
alter table public.mq_profiles add column deleting boolean not null default false;
create function public.mq_begin_delete_profile(p_revision bigint) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.mq_member() then raise exception 'Membership required.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 if not exists(select 1 from public.mq_profiles where user_id=auth.uid() and revision=p_revision) then raise exception 'Profile changed. Reload before deleting.'; end if;
 update public.mq_members set pdf_uploads_blocked=true where user_id=auth.uid();
 update public.mq_profiles set deleting=true where user_id=auth.uid();
end $$;
create function public.mq_guard_deleting_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.deleting then raise exception 'Profile deletion is in progress. Retry deletion to finish removing private PDFs.'; end if;
 return new;
end $$;
create trigger mq_no_save_during_delete before update of document on public.mq_profiles for each row execute function public.mq_guard_deleting_profile();
create function public.mq_guard_pdf_upload() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.bucket_id='research-pdfs' and auth.uid() is not null then
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  if exists(select 1 from public.mq_members where user_id=auth.uid() and pdf_uploads_blocked) then raise exception 'Profile deletion is in progress. Create a new profile before uploading PDFs again.'; end if;
 end if;
 return new;
end $$;
create trigger mq_pdf_upload_guard before insert on storage.objects for each row execute function public.mq_guard_pdf_upload();
create function public.mq_enable_new_profile_uploads() returns trigger language plpgsql security definer set search_path='' as $$
begin update public.mq_members set pdf_uploads_blocked=false where user_id=new.user_id; return new; end $$;
create trigger mq_new_profile_uploads after insert on public.mq_profiles for each row execute function public.mq_enable_new_profile_uploads();
create or replace function public.mq_delete_profile(p_revision bigint) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.mq_member() then raise exception 'Membership required.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 if not exists(select 1 from public.mq_profiles where user_id=auth.uid() and revision=p_revision and deleting) then raise exception 'Start deletion of your current profile first.'; end if;
 if exists(select 1 from storage.objects where bucket_id='research-pdfs' and (storage.foldername(name))[1]=auth.uid()::text) then raise exception 'Private PDFs must be removed before profile deletion can finish.'; end if;
 delete from public.mq_profiles where user_id=auth.uid() and revision=p_revision;
 delete from public.mq_player_summaries where user_id=auth.uid();
 delete from public.mq_files where user_id=auth.uid();
 delete from public.mq_read_cursors where user_id=auth.uid();
end $$;
revoke all on function public.mq_begin_delete_profile(bigint),public.mq_guard_deleting_profile(),public.mq_guard_pdf_upload(),public.mq_enable_new_profile_uploads(),public.mq_delete_profile(bigint) from public,anon,authenticated;
grant execute on function public.mq_begin_delete_profile(bigint),public.mq_delete_profile(bigint) to authenticated;



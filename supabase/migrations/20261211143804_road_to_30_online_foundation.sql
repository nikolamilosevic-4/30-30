-- Shared, bounded membership; private saves and attachments; public member summaries.
create table public.mq_members(user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
create function public.mq_member() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.mq_members where user_id=auth.uid()) $$;
create function public.mq_limit_members() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(303025);
 if not exists(select 1 from public.mq_members where user_id=new.user_id) and (select count(*) from public.mq_members)>=25 then raise exception 'This study group is full.'; end if;
 return new;
end $$;
create trigger mq_member_limit before insert on public.mq_members for each row execute function public.mq_limit_members();
create function public.mq_join_group() returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from auth.identities where user_id=auth.uid() and provider='google') then raise exception 'Sign in with Google to join.'; end if;
 insert into public.mq_members(user_id) values(auth.uid()) on conflict do nothing;
end $$;
create function public.mq_register_google() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.raw_app_meta_data->>'provider'='google' then insert into public.mq_members(user_id) values(new.id) on conflict do nothing; end if;
 return new;
end $$;
create trigger mq_google_registration after insert on auth.users for each row execute function public.mq_register_google();
create table public.mq_content(id text primary key,payload jsonb not null);
create table public.mq_tasks(id text primary key,world_id text not null,required boolean not null default true);
create table public.mq_profiles(user_id uuid primary key references public.mq_members on delete cascade,document jsonb not null,revision bigint not null,last_operation uuid not null,updated_at timestamptz not null default now());
create table public.mq_player_summaries(user_id uuid primary key references public.mq_members on delete cascade,summary jsonb not null);
create table public.mq_files(user_id uuid not null references public.mq_members on delete cascade,id text not null check(id ~ '^[A-Za-z0-9_-]+$'),name text not null check(length(name) between 1 and 255),primary key(user_id,id));
create table public.mq_read_cursors(user_id uuid primary key references public.mq_members on delete cascade,sequence bigint not null default 0 check(sequence>=0));
create table public.mq_posts(id uuid primary key default gen_random_uuid(),author_id uuid not null references public.mq_members,operation_id uuid not null,body text not null check(length(body)<=6000),category text not null check(category in ('General','Study Tip','Question','Encouragement','Resource')),parent_id uuid references public.mq_posts,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),revision bigint not null default 1,sequence bigint generated always as identity,deleted boolean not null default false,unique(author_id,operation_id));
create index mq_posts_parent on public.mq_posts(parent_id);
create index mq_tasks_world on public.mq_tasks(world_id);
create function public.mq_update_summary() returns trigger language plpgsql security definer set search_path='' as $$
declare courses jsonb; score numeric; d jsonb:=new.document;
begin
 select jsonb_agg(jsonb_build_object('id',w.id,'title',w.title,'participating',(d->'subjectIds') ? w.id,'percent',case when (d->'subjectIds') ? w.id then coalesce((select round(100.0*count(*) filter(where d->'progress'->'tasks'->t.id='true'::jsonb)/nullif(count(*),0)) from public.mq_tasks t where t.world_id=w.id and t.required),0) else null end) order by w.ord) into courses
 from (values('neural-foundations','Neural Foundations of Human Behavior',1),('cognitive-neuroscience','Foundations of Cognitive Psychology and Neuroscience I',2)) w(id,title,ord);
 if (d->'subjectIds') ?& array['neural-foundations','cognitive-neuroscience'] then select avg((v->>'percent')::numeric) into score from jsonb_array_elements(courses) v; end if;
 insert into public.mq_player_summaries values(new.user_id,jsonb_build_object('id',new.user_id,'name',trim(concat(d->>'firstName',' ',d->>'lastName')),'avatarId',d->>'avatarId','updatedAt',new.updated_at,'courses',courses,'competitivePercent',score)) on conflict(user_id) do update set summary=excluded.summary;
 return new;
end $$;
create trigger mq_summary after insert or update on public.mq_profiles for each row execute function public.mq_update_summary();
create function public.mq_save_profile(p_document jsonb,p_expected_revision bigint,p_operation uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare previous public.mq_profiles; next_doc jsonb; next_rev bigint; stamp timestamptz:=clock_timestamp();
begin
 if not public.mq_member() then raise exception 'Membership required.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select * into previous from public.mq_profiles where user_id=auth.uid() for update;
 if previous.last_operation=p_operation then return previous.document; end if;
 if coalesce(previous.revision,0)<>p_expected_revision then raise exception 'SAVE_CONFLICT: Another device has newer progress.' using errcode='40001'; end if;
 if octet_length(p_document::text)>10000000 or jsonb_typeof(p_document)<>'object' or length(trim(coalesce(p_document->>'firstName',''))) not between 1 and 40 or length(coalesce(p_document->>'lastName',''))>60 then raise exception 'Invalid profile.'; end if;
 if not coalesce(p_document->>'avatarId'=any(array['gym','wizard-male','knight','surfer-male','astronaut-male','surfer-female','wizard-female','princess','painter','astronaut-female']),false) then raise exception 'Invalid avatar.'; end if;
 if jsonb_typeof(p_document->'subjectIds') is distinct from 'array' then raise exception 'Choose courses.'; end if;
 if jsonb_array_length(p_document->'subjectIds') not between 1 and 5 or exists(select 1 from jsonb_array_elements_text(p_document->'subjectIds') s where s not in ('programming','neural-foundations','comparative-neuroanatomy','cognitive-neuroscience','reasoning-decision-making')) then raise exception 'Invalid courses.'; end if;
 if jsonb_typeof(p_document->'progress'->'tasks') is distinct from 'object' or exists(select 1 from jsonb_each(p_document->'progress'->'tasks') where jsonb_typeof(value)<>'boolean') then raise exception 'Invalid task completion.'; end if;
 next_rev:=coalesce(previous.revision,0)+1;
 next_doc:=p_document || jsonb_build_object('id',auth.uid(),'revision',next_rev,'savedAt',stamp,'createdAt',coalesce(previous.document->>'createdAt',p_document->>'createdAt',stamp::text));
 insert into public.mq_profiles values(auth.uid(),next_doc,next_rev,p_operation,stamp) on conflict(user_id) do update set document=excluded.document,revision=excluded.revision,last_operation=excluded.last_operation,updated_at=excluded.updated_at;
 return next_doc;
end $$;
create function public.mq_publish(p_operation uuid,p_body text,p_category text default 'General',p_parent uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not public.mq_member() or not exists(select 1 from public.mq_profiles where user_id=auth.uid()) then raise exception 'Create your profile first.'; end if;
 if length(trim(p_body)) not between 1 and 6000 then raise exception 'Enter a message of at most 6000 characters.'; end if;
 if p_parent is not null and not exists(select 1 from public.mq_posts where id=p_parent and parent_id is null and not deleted) then raise exception 'Reply to an available top-level message.'; end if;
 insert into public.mq_posts(author_id,operation_id,body,category,parent_id) values(auth.uid(),p_operation,trim(p_body),p_category,p_parent) on conflict(author_id,operation_id) do update set operation_id=excluded.operation_id returning id into result;
 return result;
end $$;
create function public.mq_edit_post(p_id uuid,p_revision bigint,p_body text,p_category text,p_delete boolean default false) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.mq_member() then raise exception 'Membership required.'; end if;
 if not p_delete and length(trim(p_body)) not between 1 and 6000 then raise exception 'Invalid message.'; end if;
 update public.mq_posts set body=case when p_delete then '' else trim(p_body) end,category=p_category,deleted=p_delete,revision=revision+1,updated_at=clock_timestamp() where id=p_id and author_id=auth.uid() and revision=p_revision and not deleted;
 if not found then raise exception 'Message changed or belongs to another player.'; end if;
end $$;
alter table public.mq_members enable row level security;
alter table public.mq_content enable row level security;
alter table public.mq_tasks enable row level security;
alter table public.mq_profiles enable row level security;
alter table public.mq_player_summaries enable row level security;
alter table public.mq_files enable row level security;
alter table public.mq_read_cursors enable row level security;
alter table public.mq_posts enable row level security;
create policy member_self on public.mq_members for select to authenticated using(user_id=(select auth.uid()));
create policy course_members on public.mq_content for select to authenticated using((select public.mq_member()));
create policy tasks_members on public.mq_tasks for select to authenticated using((select public.mq_member()));
create policy profile_owner on public.mq_profiles for select to authenticated using(user_id=(select auth.uid()));
create policy summaries_members on public.mq_player_summaries for select to authenticated using((select public.mq_member()));
create policy board_members on public.mq_posts for select to authenticated using((select public.mq_member()));
create policy files_owner on public.mq_files for all to authenticated using(user_id=(select auth.uid()) and (select public.mq_member())) with check(user_id=(select auth.uid()) and (select public.mq_member()));
create policy cursor_owner on public.mq_read_cursors for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()) and (select public.mq_member()));
revoke all on public.mq_members,public.mq_content,public.mq_tasks,public.mq_profiles,public.mq_player_summaries,public.mq_posts,public.mq_files,public.mq_read_cursors from anon,authenticated;
grant select on public.mq_members,public.mq_content,public.mq_tasks,public.mq_profiles,public.mq_player_summaries,public.mq_posts to authenticated;
grant select,insert,update,delete on public.mq_files,public.mq_read_cursors to authenticated;
revoke all on function public.mq_member(),public.mq_limit_members(),public.mq_register_google(),public.mq_update_summary(),public.mq_join_group(),public.mq_save_profile(jsonb,bigint,uuid),public.mq_publish(uuid,text,text,uuid),public.mq_edit_post(uuid,bigint,text,text,boolean) from public,anon,authenticated;
grant execute on function public.mq_member(),public.mq_join_group(),public.mq_save_profile(jsonb,bigint,uuid),public.mq_publish(uuid,text,text,uuid),public.mq_edit_post(uuid,bigint,text,text,boolean) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('research-pdfs','research-pdfs',false,26214400,array['application/pdf']);
create policy mq_pdf_read on storage.objects for select to authenticated using(bucket_id='research-pdfs' and (storage.foldername(name))[1]=(select auth.uid())::text and (select public.mq_member()));
create policy mq_pdf_insert on storage.objects for insert to authenticated with check(bucket_id='research-pdfs' and (storage.foldername(name))[1]=(select auth.uid())::text and (select public.mq_member()));
create policy mq_pdf_delete on storage.objects for delete to authenticated using(bucket_id='research-pdfs' and (storage.foldername(name))[1]=(select auth.uid())::text and (select public.mq_member()));
alter publication supabase_realtime add table public.mq_player_summaries,public.mq_posts,public.mq_profiles;

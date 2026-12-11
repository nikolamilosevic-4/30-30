-- RPCs intentionally use checked owner identity. Event-trigger helpers are not APIs.
revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
-- Use exact percentages, matching the application; round only for display.
do $$ declare definition text; begin
 select pg_get_functiondef('public.mq_update_summary()'::regprocedure) into definition;
 definition:=replace(definition,'round(100.0*count(*) filter(where d->''progress''->''tasks''->t.id=''true''::jsonb)/nullif(count(*),0))','100.0*count(*) filter(where d->''progress''->''tasks''->t.id=''true''::jsonb)/nullif(count(*),0)');
 execute definition;
end $$;


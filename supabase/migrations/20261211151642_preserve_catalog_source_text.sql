-- Preserve every original escaped character, including U+0000 source artifacts.
alter table public.mq_content alter column payload type text using payload::text;


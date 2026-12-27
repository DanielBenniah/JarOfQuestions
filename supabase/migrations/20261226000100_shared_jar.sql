-- One private jar per deployment. The database verifies each link independently.
create schema if not exists jar_private;
revoke all on schema jar_private from public, anon, authenticated;

create table jar_private.jar (
  singleton boolean primary key default true check (singleton),
  revision integer not null default 0,
  host_digest bytea, guest_digest bytea
);
insert into jar_private.jar default values;
create table jar_private.questions (
  id bigint generated always as identity primary key,
  author text not null check (author in ('Daniel','Ivanna')),
  body text not null check (char_length(body) between 1 and 300),
  turn integer unique,
  unique(author, body)
);
alter table jar_private.jar enable row level security;
alter table jar_private.questions enable row level security;

create function jar_private.handle_jar(
  operation text, access_token text, prompt text, expected integer, restart boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  participant text;
  rev integer;
  n integer;
  used integer;
  d integer;
  shown text;
begin
  select case sha256(convert_to(access_token,'UTF8'))
    when host_digest then 'Daniel' when guest_digest then 'Ivanna' end
    into participant from jar_private.jar;
  if participant is null then
    return jsonb_build_object('error','Invalid participant.', 'status',403);
  end if;
  if operation = 'state' then
    select revision into rev from jar_private.jar for share;
  else
    select revision into rev from jar_private.jar for update;
  end if;
  select count(*),count(turn),count(*) filter(where author='Daniel')
    into n,used,d from jar_private.questions;
  if operation = 'add' then
    if prompt is null or char_length(btrim(prompt)) not between 1 and 300 then
      return jsonb_build_object('error','Enter a question of up to 300 characters.');
    end if;
    if n >= 100 then return jsonb_build_object('error','The jar is full.'); end if;
    insert into jar_private.questions(author,body) values(participant,btrim(prompt))
      on conflict(author,body) do nothing;
    if not found then return jsonb_build_object('error','Youâ€™ve already added that question.'); end if;
    n := n+1;
    if participant='Daniel' then d := d+1; end if;
  elsif operation = 'draw' then
    if participant <> 'Daniel' then
      return jsonb_build_object('error','Only Daniel can draw.', 'status',403);
    end if;
    if expected is distinct from rev then
      return jsonb_build_object('error','The jar changed. Please try again.', 'status',409);
    end if;
    if n=0 then return jsonb_build_object('error','Add a question first.'); end if;
    if used=n then
      if restart is not true then return jsonb_build_object('error','This round is complete.'); end if;
      update jar_private.questions set turn=null;
      used := 0;
    end if;
    used := used+1;
    update jar_private.questions set turn=used where id=(
      select id from jar_private.questions where turn is null order by random() limit 1
    );
    update jar_private.jar set revision=revision+1 returning revision into rev;
  elsif operation is distinct from 'state' then
    return jsonb_build_object('error','Invalid operation.');
  end if;
  select body into shown from jar_private.questions where turn=used;
  return jsonb_build_object('role',participant,'revision',rev,'total',n,'drawn',used,
    'daniel',d,'ivanna',n-d,'current',shown);
end;
$$;
revoke all on function jar_private.handle_jar(text,text,text,integer,boolean) from public,anon,authenticated;
grant usage on schema jar_private to anon;
grant execute on function jar_private.handle_jar(text,text,text,integer,boolean) to anon;

create function public.question_jar(
  operation text, access_token text, prompt text, expected integer, restart boolean
) returns jsonb language sql security invoker set search_path = '' as $$
  select jar_private.handle_jar(operation,access_token,prompt,expected,restart);
$$;
revoke all on function public.question_jar(text,text,text,integer,boolean) from public,anon,authenticated;
grant execute on function public.question_jar(text,text,text,integer,boolean) to anon;

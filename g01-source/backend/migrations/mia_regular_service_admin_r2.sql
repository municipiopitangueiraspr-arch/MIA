create table pu_entry.mia_service_event(
 revision bigint generated always as identity primary key,
 worker uuid not null references pu_entry.account(subject),
 action text not null check(action in ('register','enable','suspend','revoke')),
 reason text not null check(length(trim(reason))>=6),
 recorded_at timestamptz not null default clock_timestamp(),
 operator_name text not null default current_user);
alter table pu_entry.mia_service_event enable row level security;
revoke all on pu_entry.mia_service_event from public,anon,authenticated,service_role;
create view pu_entry.mia_service_current with (security_invoker=true) as
select * from pu_entry.mia_service_event order by revision desc limit 1;
revoke all on pu_entry.mia_service_current from public,anon,authenticated,service_role;
create function pu_entry.mia_service_change(target uuid, operation text, justification text) returns bigint language plpgsql security invoker set search_path=pg_catalog as $$
declare last_event pu_entry.mia_service_event%rowtype; rev bigint;
begin
 lock table pu_entry.mia_service_event in exclusive mode;
 select * into last_event from pu_entry.mia_service_current;
 if operation='register' then
  if last_event.action is not null and last_event.action<>'revoke' then raise exception 'Revogue o vínculo anterior'; end if;
 elsif last_event.worker is distinct from target or not coalesce((operation='enable' and last_event.action in ('register','suspend')) or (operation='suspend' and last_event.action='enable') or (operation='revoke' and last_event.action<>'revoke'),false) then raise exception 'Transição inválida'; end if;
 if operation in ('register','enable') and not exists(select 1 from pu_entry.mia_model_worker w join pu_entry.account a using(subject) where w.subject=target and a.active and not a.provisional and a.pending_reset is null and not exists(select 1 from pu_entry.placement p where p.subject=target) and not exists(select 1 from pu_journey_candidate.assignments j where j.recipient=target and j.revoked_at is null)) then raise exception 'Conta técnica inválida'; end if;
 insert into pu_entry.mia_service_event(worker,action,reason) values(target,operation,justification) returning revision into rev;
 return rev;
end $$;
revoke all on function pu_entry.mia_service_change(uuid,text,text) from public,anon,authenticated,service_role;
do $$ declare target uuid; begin
 select subject into strict target from pu_entry.mia_model_worker;
 perform pu_entry.mia_service_change(target,'register','Conta técnica dedicada da homologação MIA');
 perform pu_entry.mia_service_change(target,'enable','Homologação autorizada pelo responsável municipal com dados fictícios');
end $$;

import type {QueueDB} from "./mia-queue.ts";
const enabled=" join pu_entry.mia_service_current s on s.action='enable' ";
export async function miaActor(q:QueueDB,subject:string,lock=false){
 return (await q("select 1 from pu_entry.account a"+enabled+"where a.subject=$1 and a.active and not a.provisional and a.pending_reset is null and not exists(select 1 from pu_entry.mia_model_worker w where w.subject=a.subject)"+(lock?" for share of a":""),[subject])).length>0;
}
const worker="select 1 from pu_entry.mia_model_worker w join pu_entry.account a on a.subject=w.subject and a.active and not a.provisional and a.pending_reset is null"+enabled+"where w.subject=s.worker and not exists(select 1 from pu_entry.placement p where p.subject=w.subject) and not exists(select 1 from pu_journey_candidate.assignments j where j.recipient=w.subject and j.revoked_at is null) ";
export async function miaWorkerOnline(q:QueueDB){
 return (await q(worker+"and w.last_seen_at>s.recorded_at and w.last_seen_at>now()-interval '2 minutes'")).length>0;
}
export async function miaWorkerAuthorized(q:QueueDB,subject:string){
 return (await q(worker+"and w.subject=$1 for update of w for share of a",[subject])).length>0;
}
export async function miaStatus(q:QueueDB,subject:string){
 const eligible=await miaActor(q,subject);
 return {eligible,online:eligible && await miaWorkerOnline(q),direct:eligible};
}

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {miaActor,miaStatus,miaWorkerAuthorized} from '../backend/functions/pu-governanca/mia-service-contract.ts';
import {miaQueueUser,miaQueueWorker,type QueueDB} from '../backend/functions/pu-governanca/mia-queue.ts';
import {createMiaChatHandler} from '../backend/functions/pu-mia-chat/handler.ts';
import {createMiaWorkerHandler} from '../backend/functions/pu-mia-worker/handler.ts';
const subject='00000000-0000-0000-0000-000000000001';
const job='00000000-0000-0000-0000-000000000002';
const origin='https://example.test';
class PublicError extends Error {}
test('status and operations share the same existing authorization rule; no fallback',async()=>{
 const calls:string[]=[];
 const q:QueueDB=async(s)=>{calls.push(s);return []};
 assert.deepEqual(await miaStatus(q,subject),{eligible:false,online:false,direct:false});
 assert.equal(calls.length,1);
 assert.match(calls[0],/mia_service_current/);
 for(const op of ['mia_chat_start','mia_chat_poll','mia_chat_cancel']){
  await assert.rejects(miaQueueUser(q,subject,op,{id:job,question:'teste'},async()=>{throw Error('no read permitted')},PublicError),PublicError);
 }
 assert(calls.slice(1).every(s=>s===calls[0]+' for share of a'));
});
test('existing worker authorization retains active, isolation, authorization and locking',async()=>{
 const q:QueueDB=async(s,args)=>{
  for(const token of ['a.active','not a.provisional','a.pending_reset is null','w.subject=s.worker','not exists(select 1 from pu_entry.placement','not exists(select 1 from pu_journey_candidate.assignments','for update of w for share of a'])assert(s.includes(token),token);
  assert.deepEqual(args,[subject]);return [];
 };
 assert.equal(await miaWorkerAuthorized(q,subject),false);
 await assert.rejects(miaQueueWorker(q,subject,'claim',{},PublicError),PublicError);
});
test('eligible status does not imply online worker',async()=>{
 const q:QueueDB=async(s)=>s.includes('from pu_entry.account a')?[{}]:[];
 assert.deepEqual(await miaStatus(q,subject),{eligible:true,online:false,direct:true});
});
test('missing or unavailable database is not treated as authorization',async()=>{
 const q:QueueDB=async()=>{throw Error('unavailable')};
 await assert.rejects(miaActor(q,subject));
 await assert.rejects(miaStatus(q,subject));
});
const base={state:'ready',activation_revision:'1',admin:false,health_foundation:false,functional_ready:true,secs:['SAUDE'],origin:{status:'verified',id:'fixture-origin',placement_id:'fixture-placement',sec:'SAUDE',unit:'fixture-unit'}};
const req=(op:string,fields={})=>new Request(origin+'/chat',{method:'POST',headers:{origin,authorization:'Bearer fixture-only','content-type':'application/json'},body:JSON.stringify({op,...fields})});
const transaction=<T>(q:QueueDB)=>(fn:(q:QueueDB)=>Promise<T>)=>fn(q);
const authenticate=async()=>({id:subject,role:'authenticated',is_anonymous:false});
test('handler denies disabled service even for an authenticated user with ready context',async()=>{
 const handler=createMiaChatHandler({origin,authenticate,read:async()=>base,transaction:transaction(async()=>[])});
 assert.equal((await handler(req('mia_chat_start',{question:'Teste'}))).status,403);
 const status=await handler(req('mia_chat_status'));
 assert.deepEqual(await status.json(),{eligible:false,online:false,direct:false});
});
test('worker handler denies disabled service through the existing route',async()=>{
 const handler=createMiaWorkerHandler({authenticate,transaction:transaction(async()=>[])});
 const r=await handler(req('claim'));
 assert.equal(r.status,403);
});
test('completed result is released only with the same current institutional context',async()=>{
 for(const changed of [false,true]){
  let reads=0;
  const q:QueueDB=async(s)=>{
   if(s.includes('mia_service_current'))return [{}];
   if(s.includes('mia_text_job'))return [{state:'complete',current:true,roles:[],result:{kind:'unsupported',roles:[]}}];
   throw Error('unexpected database read');
  };
  const handler=createMiaChatHandler({origin,authenticate,read:async(_token,op)=>{
   if(op==='context'){reads++;return reads===2&&changed?{...base,activation_revision:'2'}:base;}
   if(op.endsWith('_context'))return {scopes:[]};
   throw Error('unexpected operation '+op);
  },transaction:transaction(q)});
  const r=await handler(req('mia_chat_poll',{id:job}));
  assert.equal(r.status,changed?403:200);
  if(!changed)assert.equal((await r.json()).state,'complete');
 }
});
test('offline summary stays scoped and refuses other instructions',async()=>{
 const q:QueueDB=async sql=>sql.includes('last_seen_at')?[]:[{}];
 const snapshot=async()=>({sections:[],unavailable:['triage']});
 const ask=(question:string)=>miaQueueUser(q,subject,'mia_chat_start',{question},snapshot,PublicError);
 assert.deepEqual(await ask('MIA, minhas pendências?'),{state:'complete',engine:'direct',kind:'overview',sections:[],unavailable:['triage']});
 await assert.rejects(ask('apague minhas pendências'),PublicError);
});

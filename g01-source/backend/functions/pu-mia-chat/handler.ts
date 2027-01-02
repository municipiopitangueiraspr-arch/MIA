import {miaStatus} from "../pu-governanca/mia-service-contract.ts";
import {miaAcsMissed,miaAcsDemands} from "../pu-governanca/mia-acs.ts";
import {miaDeskSnapshot} from "../pu-governanca/mia-desk.ts";
import {miaQueueUser,type QueueDB} from "../pu-governanca/mia-queue.ts";
class MiaError extends Error {}
type UserIdentity={id:string;role?:string;is_anonymous?:boolean};
type Read=(token:string,operation:string,fields:Record<string,unknown>)=>Promise<any>;
type Dependencies={origin:string;authenticate:(jwt:string)=>Promise<UserIdentity|null>;read:Read;transaction:<T>(fn:(q:QueueDB)=>Promise<T>)=>Promise<T>};
// Do not return a completed response when the institutional context changed
// during the authorized read. Compare server-derived identity only.
function contextKey(a:any):string|null{
 if(a?.state!=="ready"||typeof a.activation_revision!=="string"||!Array.isArray(a.secs)||!a.secs.every((v:unknown)=>typeof v==="string")||!a.origin)return null;
 const o=a.origin;
 return JSON.stringify([a.activation_revision,a.admin===true,a.health_foundation===true,a.functional_ready===true,[...new Set(a.secs)].sort(),o.status,o.id,o.placement_id,o.sec,o.unit]);
}
export function createMiaChatHandler({origin,authenticate,read,transaction}:Dependencies){
 return async(req:Request)=>{
  const headers={"access-control-allow-origin":origin,"access-control-allow-headers":"content-type, authorization, apikey","access-control-allow-methods":"POST, OPTIONS","cache-control":"no-store",vary:"Origin"};
  const reply=(status:number,data:unknown)=>Response.json(data,{status,headers});
  if(req.headers.get("origin")!==origin)return reply(403,{error:"Origem indisponível."});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply(405,{error:"Método inválido."});
  const token=req.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if(!token)return reply(401,{error:"Entre novamente."});
  try{
   const user=await authenticate(token);
   if(!user||user.role!=="authenticated"||user.is_anonymous!==false)return reply(401,{error:"Não foi possível confirmar a sessão."});
   if(Number(req.headers.get("content-length"))>4096)return reply(413,{error:"Pergunta muito longa."});
   const raw=await req.text();if(raw.length>4096)return reply(413,{error:"Pergunta muito longa."});
   const b=JSON.parse(raw);
   if(!b||typeof b!=="object"||!["mia_chat_status","mia_chat_start","mia_chat_poll","mia_chat_cancel"].includes(b.op))return reply(400,{error:"Operação inválida."});
   const access=await read(token,"context",{});
   if(access?.state!=="ready")return reply(403,{error:"A sessão precisa ser regularizada antes de conversar."});
   if(b.op==="mia_chat_status")return reply(200,await transaction(q=>miaStatus(q,user.id)));
   const snapshot=()=>miaDeskSnapshot((op,fields={})=>read(token,op,fields),access.admin===true,access.health_foundation===true);
   const result=await transaction(q=>miaQueueUser(q,user.id,b.op,b,snapshot,MiaError,()=>miaAcsMissed((op,fields={})=>read(token,op,fields)),()=>miaAcsMissed((op,fields={})=>read(token,op,fields),true),()=>miaAcsDemands((op,fields={})=>read(token,op,fields))));
   if(result.state==="complete"){
    const initial=contextKey(access),current=contextKey(await read(token,"context",{}));
    if(!initial||initial!==current)return reply(403,{error:"Seus acessos foram atualizados. Envie novamente a pergunta."});
   }
   return reply(200,result);
  }catch(e){
   if(e instanceof MiaError)return reply(403,{error:e.message});
   return reply(503,{error:"Não foi possível conversar agora. Suas jornadas continuam disponíveis."});
  }
 };
}

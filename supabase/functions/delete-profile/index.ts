import { createClient } from "npm:@supabase/supabase-js@2.120.0";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
Deno.serve(async(request:Request)=>{
 if(request.method==="OPTIONS")return new Response("ok",{headers});
 const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(request.method!=="POST")return reply({error:"POST required"},405);
 const token=request.headers.get("Authorization");if(!token?.startsWith("Bearer "))return reply({error:"Sign in required"},401);
 // Authenticate on the server. No service-role key and no client-supplied owner ID.
 const client=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:identity,error:authError}=await client.auth.getUser(token.slice(7));
 if(authError||!identity.user)return reply({error:"Invalid session"},401);
 try {
  const {revision}=await request.json();if(!Number.isSafeInteger(revision)||revision<1)return reply({error:"Invalid revision"},400);
  const begin=await client.rpc("mq_begin_delete_profile",{p_revision:revision});if(begin.error)throw begin.error;
  const prefix=identity.user.id;
  // Repeatedly list the first page: removing it advances the remaining objects.
  for(let page=0;page<100;page++) {
   const list=await client.storage.from("research-pdfs").list(prefix,{limit:100,sortBy:{column:"name",order:"asc"}});if(list.error)throw list.error;
   if(!list.data?.length)break;
   const paths=list.data.map(item=>`${prefix}/${item.name}`);
   if(paths.some(p=>!p.startsWith(prefix+"/")||p.includes("..")))throw Error("Invalid private attachment path.");
   const removal=await client.storage.from("research-pdfs").remove(paths);if(removal.error)throw removal.error;
  }
  const finish=await client.rpc("mq_delete_profile",{p_revision:revision});if(finish.error)throw finish.error;
  return reply({deleted:true});
 }catch(error){return reply({error:error instanceof Error?error.message:(error as {message?:string}).message??"Deletion interrupted. Retry to finish removing private PDFs."},409);}
});

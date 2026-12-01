const origin = "https://yonaskebede.github.io";
const headers = {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async req=>{
 if(req.method==="OPTIONS") return new Response(null,{status:204,headers});
 if(req.method!=="POST") return reply({error:"method_not_allowed"},405);
 try {
 const auth=req.headers.get("Authorization");
 if(!auth?.startsWith("Bearer ")) return reply({error:"unauthorized"},401);
 const user=await fetch(Deno.env.get("SUPABASE_URL")+"/auth/v1/user",{headers:{Authorization:auth,apikey:Deno.env.get("SUPABASE_ANON_KEY")!}});
 if(!user.ok) return reply({error:"unauthorized"},401);
 const profile=await user.json();
 if(!profile.identities?.some((i:{provider:string})=>i.provider==="spotify")) return reply({error:"spotify_identity_required"},403);
 const {refresh_token}=await req.json();
 if(typeof refresh_token!=="string"||!refresh_token||refresh_token.length>4096) return reply({error:"invalid_token"},400);
 const id=Deno.env.get("SPOTIFY_CLIENT_ID"), secret=Deno.env.get("SPOTIFY_CLIENT_SECRET");
 if(!id||!secret) return reply({error:"configuration_missing"},503);
 const response=await fetch("https://accounts.spotify.com/api/token",{method:"POST",headers:{Authorization:"Basic "+btoa(id+":"+secret),"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"refresh_token",refresh_token})});
 const data=await response.json();
 if(!response.ok) return reply({error:data.error==="invalid_grant"?"reconnect_required":"spotify_unavailable"},data.error==="invalid_grant"?400:502);
 return reply({access_token:data.access_token,expires_in:data.expires_in,refresh_token:data.refresh_token||refresh_token});
 }catch{return reply({error:"renewal_failed"},502);}
});
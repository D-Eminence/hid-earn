// Read-only connection check. Never prints credentials or account records.
import { readFile } from 'node:fs/promises';
const env = Object.fromEntries((await readFile(new URL('../.env.local', import.meta.url), 'utf8')).split(/\r?\n/).filter(line => line.includes('=')).map(line => { const i=line.indexOf('='); return [line.slice(0,i),line.slice(i+1)]; }));
const url=env.VITE_SUPABASE_URL;
const key=env.VITE_SUPABASE_ANON_KEY;
const payload=JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString());
console.log(JSON.stringify({project:new URL(url).hostname,keyProject:payload.ref,keyRole:payload.role}));
for(const path of ['/auth/v1/settings','/rest/v1/profiles?select=id&limit=0']) {
 try {
  const response=await fetch(url+path,{headers:{apikey:key,Authorization:`Bearer ${key}`},signal:AbortSignal.timeout(20000)});
  const data=await response.json();
  console.log(JSON.stringify({path,status:response.status,...(response.ok?(path.includes('settings')?{disableSignup:data.disable_signup,emailEnabled:data.external?.email}:{reachable:true}):{code:data.code,message:data.message||data.msg})}));
 }catch(error){console.error(JSON.stringify({path,error:error.message,cause:error.cause?.code}));process.exitCode=1;}
}

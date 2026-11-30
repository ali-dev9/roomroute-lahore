import {createRemoteJWKSet,jwtVerify,type JWTVerifyGetKey} from 'jose';
import {HttpError,type Env} from './env';
export const sha256=async(s:string|Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof s==='string'?new TextEncoder().encode(s):s as BufferSource))).map(v=>v.toString(16).padStart(2,'0')).join('');
export function isLocal(request:Request,env:Env){
 const u=new URL(request.url);
 return typeof __LOCAL_DEV__!=='undefined'&&__LOCAL_DEV__===true&&env.APP_ENV==='local'&&u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)&&!!env.LOCAL_UPLOADS;
}
export function protectOrigin(request:Request,env:Env){
 const expected=env.APP_ORIGIN;
 const origin=request.headers.get('Origin');
 const sameLocalOrigin=isLocal(request,env)&&origin===new URL(request.url).origin;
 if(!expected||(origin!==expected&&!sameLocalOrigin))throw new HttpError(403,'Request origin is not allowed');
 const site=request.headers.get('Sec-Fetch-Site');
 if(site&&site!=='same-origin'&&!(isLocal(request,env)&&site==='same-site'))throw new HttpError(403,'Cross-site request denied');
}
export async function publicReadQuota(request:Request,env:Env){
 if(!env.PUBLIC_RATE_LIMITER)throw new HttpError(503,'Public request protection is not configured');
 const ip=request.headers.get('CF-Connecting-IP');if(!ip)throw new HttpError(403,'Trusted request address unavailable');
 // Edge counters are shared within a Cloudflare location; no D1 write or destination persistence.
 const {success}=await env.PUBLIC_RATE_LIMITER.limit({key:'roomroute-readonly:'+await sha256(ip)});
 if(!success)throw new HttpError(429,'Public preview request limit reached. Please try again shortly.');
}
export async function boundedBody(request:Pick<Request,'headers'|'body'>,limit=102400){
 const claimed=Number(request.headers.get('Content-Length')||0);if(claimed>limit)throw new HttpError(413,'Request is too large');
 const reader=request.body?.getReader();if(!reader)throw new HttpError(400,'Request body is required');
 const chunks:Uint8Array[]=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>limit){await reader.cancel();throw new HttpError(413,'Request is too large');}chunks.push(value);}}finally{reader.releaseLock();}
 const out=new Uint8Array(total);let offset=0;for(const c of chunks){out.set(c,offset);offset+=c.length;}return out;
}
export async function readJson(request:Request){if(!request.headers.get('Content-Type')?.startsWith('application/json'))throw new HttpError(415,'Use application/json');try{return JSON.parse(new TextDecoder().decode(await boundedBody(request)));}catch(e){if(e instanceof HttpError)throw e;throw new HttpError(400,'Invalid JSON');}}
export async function quota(env:Env,bucket:string,limit:number,period:number){
 const window=Math.floor(Date.now()/1000/period)*period;
 const r=await env.DB.prepare('INSERT INTO rate_limits(bucket,window,count,expires_at) VALUES(?,?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END,window=excluded.window,expires_at=excluded.expires_at RETURNING count').bind(bucket,window,window+period).first<{count:number}>();
 if(!r||r.count>limit)throw new HttpError(429,'Rate limit reached. Please try again later.');
}
export async function ipQuota(request:Request,env:Env,scope:string,limit=30,period=3600){
 if(!isLocal(request,env)&&!env.RATE_LIMIT_SALT)throw new HttpError(503,'Request protection is not configured');
 const ip=isLocal(request,env)?'loopback':request.headers.get('CF-Connecting-IP');
 if(!ip)throw new HttpError(403,'Trusted request address unavailable');
 await quota(env,`${scope}:${await sha256((env.RATE_LIMIT_SALT||'local-only')+ip)}`,limit,period);
}
export async function turnstile(request:Request,env:Env,token:string,action='submission'){
 if(isLocal(request,env))return;
 if(!env.TURNSTILE_SECRET_KEY||!env.TURNSTILE_HOSTNAME)throw new HttpError(503,'Submission protection is not configured');
 if(!token||token.length>2048)throw new HttpError(400,'Complete the verification challenge');
 const data=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:token,remoteip:request.headers.get('CF-Connecting-IP')||'',idempotency_key:crypto.randomUUID()}),signal:AbortSignal.timeout(10000)}).then(r=>r.json()) as {success:boolean;hostname?:string;action?:string};
 if(!data.success||data.hostname!==env.TURNSTILE_HOSTNAME||data.action!==action)throw new HttpError(403,'Verification failed. Please try again.');
}
export async function admin(request:Request,env:Env):Promise<string>{
 if(isLocal(request,env)&&env.LOCAL_TEST_IDENTITY==='roomroute-local-reviewer'){
  if(request.headers.get('X-Local-Admin')!=='roomroute-local-reviewer')throw new HttpError(401,'Local test identity is required');
  return 'local:roomroute-local-reviewer';
 }
 if(!env.ADMIN_ISSUER||!env.ADMIN_AUDIENCE||!env.ADMIN_ALLOWLIST)throw new HttpError(503,'Admin authentication is not configured');
 if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com\/?$/.test(env.ADMIN_ISSUER))throw new HttpError(503,'Invalid admin issuer configuration');
 const token=request.headers.get('Cf-Access-Jwt-Assertion');if(!token)throw new HttpError(401,'Admin sign-in is required');if(token.length>8192)throw new HttpError(403,'Invalid admin token');
 try{
  let keys=adminKeysets.get(env.ADMIN_ISSUER);if(!keys){keys=createRemoteJWKSet(new URL('/cdn-cgi/access/certs',env.ADMIN_ISSUER));adminKeysets.set(env.ADMIN_ISSUER,keys);}
  return await verifiedAdminSubject(token,{issuer:env.ADMIN_ISSUER.replace(/\/$/,''),audience:env.ADMIN_AUDIENCE,allowlist:env.ADMIN_ALLOWLIST.split(',').map(s=>s.trim())},keys);
 }catch{throw new HttpError(403,'Admin identity could not be verified');}
}
const adminKeysets=new Map<string,ReturnType<typeof createRemoteJWKSet>>();
export async function verifiedAdminSubject(token:string,config:{issuer:string;audience:string;allowlist:string[]},keys:JWTVerifyGetKey){
 const {payload}=await jwtVerify(token,keys,{issuer:config.issuer,audience:config.audience,algorithms:['RS256'],requiredClaims:['exp','iat','sub']});
 if(!payload.sub||!config.allowlist.includes(payload.sub))throw new HttpError(403,'Admin subject is not allowed');
 return payload.sub;
}
export interface Session {id:string;expires_at:number;request_hash:string|null;submission_id:string|null}
export async function session(request:Request,env:Env):Promise<Session>{
 const token=request.headers.get('Authorization')?.match(/^Bearer ([a-zA-Z0-9_-]{43})$/)?.[1];if(!token)throw new HttpError(401,'Submission session is required');
 const s=await env.DB.prepare('SELECT id,expires_at,request_hash,submission_id FROM submission_sessions WHERE token_hash=?').bind(await sha256(token)).first<Session>();
 if(!s||s.expires_at<=Date.now())throw new HttpError(401,'Submission session expired. Your form has been preserved; start a new upload session.');return s;
}
export function securityHeaders(response:Response,request?:Request,env?:Env){
 const r=new Response(response.body,response);
 r.headers.set('X-Content-Type-Options','nosniff');r.headers.set('X-Frame-Options','DENY');r.headers.set('Referrer-Policy','strict-origin-when-cross-origin');r.headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
 let extraTiles='';try{if(env?.TILE_ORIGIN){const tile=new URL(env.TILE_ORIGIN);if(tile.protocol==='https:')extraTiles=' '+tile.origin;}}catch{}
 r.headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://unpkg.com/leaflet@1.9.4/dist/leaflet.js; style-src 'self' 'unsafe-inline' https://unpkg.com/leaflet@1.9.4/dist/leaflet.css; img-src 'self' data: blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://unpkg.com/leaflet@1.9.4/dist/images/"+extraTiles+"; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 if(request&&new URL(request.url).protocol==='https:')r.headers.set('Strict-Transport-Security','max-age=31536000');return r;
}

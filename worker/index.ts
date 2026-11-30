import {z,ZodError} from 'zod';
import {BUDGETS} from '../shared/model';
import {destinationSchema,genderSchema,optionalSchema} from '../shared/validation';
import {HttpError,json,type Env} from './env';
import {admin,ipQuota,isLocal,protectOrigin,publicReadQuota,readJson,securityHeaders,session} from './security';
import {publicRoom,publicRooms,search,visibleData} from './data';
import {createSession,deleteUpload,submit,upload} from './submissions';
import {adminDetail,adminQueue,review,visibility} from './review';
import {roadRoute,routingConfigured} from './routes';
import {imageAdapter,approvedImage} from './images';
const idSchema=z.string().min(1).max(120).regex(/^[a-zA-Z0-9_-]+$/);
const selectedSchema=z.record(idSchema,optionalSchema).refine(o=>Object.keys(o).length<=30,'Too many selections');
async function api(request:Request,env:Env){
 const u=new URL(request.url),path=u.pathname,method=request.method;
 const readOnly=env.PUBLIC_READ_ONLY==='true';
 if(readOnly){
  const allowed=method==='GET'&&(['/api/config','/api/health','/api/destinations'].includes(path)||/^\/api\/(rooms|properties|photos)\/[^/]+$/.test(path))||method==='POST'&&['/api/search','/api/compare','/api/routes'].includes(path);
  if(!allowed)throw new HttpError(503,'This public preview is read-only. Submissions, uploads and admin actions are disabled.');
 }
 if(!['GET','POST','DELETE'].includes(method))throw new HttpError(405,'Method not allowed');
 if(method!=='GET')protectOrigin(request,env);
 if(readOnly)await publicReadQuota(request,env);
 if(path==='/api/config'&&method==='GET')return json({mode:isLocal(request,env)?'local':'production',readOnly,demoData:env.PUBLIC_DEMO_DATA==='true',submissionsEnabled:!readOnly&&env.SUBMISSIONS_ENABLED==='true',uploadProvider:readOnly?'disabled':isLocal(request,env)&&env.UPLOAD_PROVIDER==='local'?'local_private_storage':env.UPLOAD_PROVIDER,routeProvider:routingConfigured(env)?'openrouteservice':env.ROUTING_ENABLED==='false'?'disabled':'unconfigured',turnstileSiteKey:readOnly?null:env.TURNSTILE_SITE_KEY||null,localAdminAvailable:!readOnly&&isLocal(request,env)&&env.LOCAL_TEST_IDENTITY==='roomroute-local-reviewer'});
 if(path==='/api/health'&&method==='GET'){await env.DB.prepare('SELECT 1').first();return json({ok:true,database:'D1',local:isLocal(request,env)});}
 if(path==='/api/destinations'&&method==='GET'){const q=z.string().max(120).parse(u.searchParams.get('q')||'');const rows=await env.DB.prepare('SELECT id,name,area,latitude,longitude,pin_status FROM destinations WHERE name LIKE ? ESCAPE \'\\\' OR area LIKE ? ESCAPE \'\\\' ORDER BY name LIMIT 20').bind('%'+q.replace(/[\\%_]/g,'\\$&')+'%','%'+q.replace(/[\\%_]/g,'\\$&')+'%').all();return json({destinations:rows.results});}
 if(path==='/api/search'&&method==='POST'){
  const input=z.strictObject({gender:genderSchema,budget:z.enum(BUDGETS.map(b=>b.id) as [string,...string[]]),destination:destinationSchema,selected:selectedSchema.default({})}).parse(await readJson(request));
  if(!readOnly)await ipQuota(request,env,'search',180,60);return json(await search(env,input.gender,input.budget as typeof BUDGETS[number]['id'],input.selected,input.destination));
 }
 if(path.startsWith('/api/rooms/')&&method==='GET'){
  const id=idSchema.parse(path.slice('/api/rooms/'.length)),gender=genderSchema.parse(u.searchParams.get('gender')),optional=optionalSchema.parse((u.searchParams.get('optional')||'').split(',').filter(Boolean));return json({room:await publicRoom(env,gender,id,optional)});
 }
 if(path.startsWith('/api/properties/')&&method==='GET'){
  const id=idSchema.parse(path.slice('/api/properties/'.length)),gender=genderSchema.parse(u.searchParams.get('gender'));const data=await visibleData(env,gender);const property=data.properties.find(p=>p.id===id);if(!property)throw new HttpError(404,'Property is not visible for this category');return json({property,rooms:data.rooms.filter(r=>r.property_id===id)});
 }
 if(path==='/api/compare'&&method==='POST'){
  const input=z.strictObject({gender:genderSchema,roomIds:z.array(idSchema).min(2).max(3).refine(a=>new Set(a).size===a.length),selected:selectedSchema.default({})}).parse(await readJson(request));
  return json({rooms:await publicRooms(env,input.gender,input.roomIds,input.selected)});
 }
 if(path==='/api/routes'&&method==='POST'){
  const input=z.strictObject({gender:genderSchema,roomIds:z.array(idSchema).min(1).max(3).refine(a=>new Set(a).size===a.length),destination:destinationSchema}).parse(await readJson(request));if(!readOnly)await ipQuota(request,env,'routes',20,60);
  const rooms=await publicRooms(env,input.gender,input.roomIds);return json({routes:await Promise.all(rooms.map(r=>roadRoute(env,r,input.destination)))});
 }
 if(path==='/api/submission-sessions'&&method==='POST')return createSession(request,env);
 if(path==='/api/uploads'&&method==='POST')return upload(request,env);
 if(path.startsWith('/api/uploads/')&&method==='DELETE')return deleteUpload(request,env,z.uuid().parse(path.slice('/api/uploads/'.length)));
 if(path==='/api/submissions'&&method==='POST')return submit(request,env);
 if(path.startsWith('/api/staged-photos/')&&method==='GET'){
  const s=await session(request,env);const photo=await env.DB.prepare("SELECT provider_asset_id FROM staged_photos WHERE id=? AND session_id=? AND status='staged'").bind(z.uuid().parse(path.slice('/api/staged-photos/'.length)),s.id).first<{provider_asset_id:string}>();if(!photo)throw new HttpError(404,'Photo not found');return imageAdapter(request,env).get(photo.provider_asset_id);
 }
 if(path.startsWith('/api/photos/')&&method==='GET'){
  const gender=genderSchema.parse(u.searchParams.get('gender'));const states=env.PUBLIC_DEMO_DATA==='true'?['approved','candidate','demo']:['approved'];const photo=await env.DB.prepare(`SELECT ph.provider_asset_id,p.listing_status property_status,ph.image_origin FROM property_photos ph JOIN properties p ON ph.property_id=p.id WHERE ph.id=? AND ph.status='approved' AND ph.rights_confirmed=1 AND ph.image_origin IN ('owner_supplied','gemini_ai') AND p.is_hidden=0 AND p.gender_policy IN (?,'mixed_separate') AND (ph.room_id IS NULL OR ph.room_id IN (SELECT id FROM room_options WHERE gender_policy=?)) AND p.listing_status IN (${states.map(()=>'?').join(',')})`).bind(z.uuid().parse(path.slice('/api/photos/'.length)),gender,gender,...states).first<{provider_asset_id:string;property_status:string;image_origin:string}>();if(!photo)throw new HttpError(404,'Photo not found');return approvedImage(request,env,photo.provider_asset_id,photo.property_status==='demo'&&photo.image_origin==='gemini_ai');
 }
 if(path.startsWith('/api/admin/')){
  const actor=await admin(request,env);
  if(path==='/api/admin/identity'&&method==='GET')return json({subject:actor,local:isLocal(request,env)});
  if(path==='/api/admin/submissions'&&method==='GET')return adminQueue(env);
  const detail=path.match(/^\/api\/admin\/submissions\/([\w-]+)$/);if(detail&&method==='GET')return adminDetail(env,idSchema.parse(detail[1]));
  const decision=path.match(/^\/api\/admin\/submissions\/([\w-]+)\/review$/);if(decision&&method==='POST')return review(request,env,idSchema.parse(decision[1]),actor);
  const vis=path.match(/^\/api\/admin\/properties\/([\w-]+)\/visibility$/);if(vis&&method==='POST')return visibility(request,env,idSchema.parse(vis[1]),actor);
  const photo=path.match(/^\/api\/admin\/photos\/([\w-]+)$/);if(photo&&method==='GET'){const p=await env.DB.prepare('SELECT provider_asset_id FROM property_photos WHERE id=?').bind(z.uuid().parse(photo[1])).first<{provider_asset_id:string}>();if(!p)throw new HttpError(404,'Photo not found');return imageAdapter(request,env).get(p.provider_asset_id);}
  if(path==='/api/admin/cleanup'&&method==='POST'){
   const expired=(await env.DB.prepare("SELECT sp.id,sp.provider_asset_id FROM staged_photos sp JOIN submission_sessions s ON sp.session_id=s.id WHERE s.expires_at<? AND sp.status='staged' LIMIT 100").bind(Date.now()).all<{id:string;provider_asset_id:string}>()).results;
   const adapter=imageAdapter(request,env);let count=0;for(const p of expired){await adapter.remove(p.provider_asset_id);await env.DB.prepare("DELETE FROM staged_photos WHERE id=? AND status='staged'").bind(p.id).run();count++;}
   const jobs=(await env.DB.prepare('SELECT id,provider_asset_id FROM upload_jobs WHERE expires_at<? LIMIT 100').bind(Date.now()).all<{id:string;provider_asset_id:string}>()).results;
   for(const job of jobs){await adapter.remove(job.provider_asset_id);await env.DB.prepare('DELETE FROM upload_jobs WHERE id=?').bind(job.id).run();count++;}
   await env.DB.batch([env.DB.prepare('DELETE FROM submission_sessions WHERE expires_at<? AND submission_id IS NULL AND id NOT IN (SELECT session_id FROM staged_photos) AND id NOT IN (SELECT session_id FROM upload_jobs)').bind(Date.now()),env.DB.prepare('DELETE FROM rate_limits WHERE expires_at<?').bind(Math.floor(Date.now()/1000))]);return json({removed:count});
  }
 }
 throw new HttpError(404,'API endpoint not found');
}
export default {
 async fetch(request:Request,env:Env):Promise<Response>{
  try{
   const path=new URL(request.url).pathname;
   if(path.startsWith('/api/'))return securityHeaders(await api(request,env),request,env);
   return securityHeaders(await env.ASSETS.fetch(request),request,env);
  }catch(e){
   if(e instanceof ZodError)return securityHeaders(json({error:'Please check the supplied fields',details:e.issues.map(i=>({path:i.path.join('.'),message:i.message}))},400),request,env);
   if(e instanceof HttpError)return securityHeaders(json({error:e.message,details:e.details},e.status),request,env);
   // Intentionally exclude request URLs, body, tokens, contacts and destinations from logs.
   console.error('RoomRoute request failed:',e instanceof Error?e.name:'UnknownError');return securityHeaders(json({error:'The local service could not complete this request. Please try again.'},500),request,env);
  }
 }
} satisfies ExportedHandler<Env>;

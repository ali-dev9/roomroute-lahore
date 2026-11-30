import {z} from 'zod';
import {submissionInput} from '../shared/validation';
import {imageInfo} from '../shared/image';
import {HttpError,json,type Env} from './env';
import {boundedBody,ipQuota,isLocal,quota,readJson,session,sha256,turnstile,type Session} from './security';
import {imageAdapter} from './images';
import {photoCaption} from '../shared/photos';
const uploadMode=(env:Env)=>env.UPLOAD_PROVIDER==='cloudinary'?'cloudinary_authenticated':'local_private_storage';
export const enabled=(env:Env,request:Request)=>{if(env.PUBLIC_READ_ONLY==='true'||env.SUBMISSIONS_ENABLED!=='true')throw new HttpError(503,'New submissions are currently paused');if(!isLocal(request,env)&&(!env.ADMIN_ISSUER||!env.ADMIN_AUDIENCE||!env.ADMIN_ALLOWLIST||!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com\/?$/.test(env.ADMIN_ISSUER)||env.UPLOAD_PROVIDER!=='cloudinary'||!env.CLOUDINARY_CLOUD_NAME||!env.CLOUDINARY_API_KEY||!env.CLOUDINARY_API_SECRET||!env.TURNSTILE_SECRET_KEY||!env.TURNSTILE_SITE_KEY||!env.TURNSTILE_HOSTNAME||!env.RATE_LIMIT_SALT||!env.APP_ORIGIN.startsWith('https://')||env.PUBLIC_ONBOARDING_VERIFIED!=='true'))throw new HttpError(503,'Public onboarding requires configured, verified upload privacy, admin authentication and abuse protection');};
export async function createSession(request:Request,env:Env){
 enabled(env,request);await ipQuota(request,env,'sessions',12);await quota(env,'global:sessions:day',300,86400);
 const input=z.strictObject({turnstile_token:z.string().max(2048).default('')}).parse(await readJson(request));await turnstile(request,env,input.turnstile_token);
 // Validate storage configuration before minting an upload capability.
 imageAdapter(request,env);
 const id=crypto.randomUUID();const bytes=crypto.getRandomValues(new Uint8Array(32));const token=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 const expires=Date.now()+2*60*60*1000;
 await env.DB.prepare('INSERT INTO submission_sessions(id,token_hash,expires_at,created_at) VALUES(?,?,?,?)').bind(id,await sha256(token),expires,Date.now()).run();
 return json({sessionId:id,token,expiresAt:expires,mode:uploadMode(env)},201);
}
export async function upload(request:Request,env:Env){
 enabled(env,request);const s=await session(request,env);if(s.submission_id)throw new HttpError(409,'This session has already been submitted');
 await quota(env,'session:uploads:'+s.id,12,7200);await ipQuota(request,env,'uploads',60);await quota(env,'global:uploads:day',1200,86400);
 const u=new URL(request.url);const category=z.enum(['cover','room','shared_area','other']).parse(u.searchParams.get('category'));const sort=z.coerce.number().int().min(0).max(3).parse(u.searchParams.get('sort'));
 const imageOrigin=z.enum(['owner_supplied','gemini_ai']).parse(u.searchParams.get('image_origin')||'owner_supplied');
 if((sort===0)!==(category==='cover'))throw new HttpError(400,'The first photo must be the single cover');
 const count=await env.DB.prepare("SELECT (SELECT COUNT(*) FROM staged_photos WHERE session_id=? AND status='staged')+(SELECT COUNT(*) FROM upload_jobs WHERE session_id=?) count").bind(s.id,s.id).first<{count:number}>();if((count?.count||0)>=4)throw new HttpError(400,'At most four photos may be staged or uploading. An interrupted upload is retained for private cleanup.');
 const bytes=await boundedBody(request,5242880);let info;try{info=imageInfo(bytes);}catch(e){throw new HttpError(422,(e as Error).message);}
 if(request.headers.get('Content-Type')!==info.mime)throw new HttpError(415,'Declared image type does not match the actual file');
 const id=crypto.randomUUID(),adapter=imageAdapter(request,env),key=s.id+'/'+id+'.jpg';
 try{const reserved=await env.DB.prepare("INSERT INTO upload_jobs(id,session_id,provider_asset_id,sort_order,expires_at,created_at) SELECT ?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM staged_photos WHERE session_id=? AND sort_order=?) AND ((SELECT COUNT(*) FROM staged_photos WHERE session_id=? AND status='staged')+(SELECT COUNT(*) FROM upload_jobs WHERE session_id=?))<4").bind(id,s.id,adapter.assetFor(key),sort,Date.now()+300000,Date.now(),s.id,sort,s.id,s.id).run();if(reserved.meta.changes!==1)throw Error('Slot unavailable');}catch{throw new HttpError(409,'Photo slot is already used or an upload is still being recovered. Remove its existing photo or run private orphan cleanup after five minutes.');}
 let asset:Awaited<ReturnType<typeof adapter.put>>;
 try{asset=await adapter.put(bytes,key);}catch(error){
  // A decoder rejection conclusively occurs before storage; the slot can be retried now.
  // Unknown transport/storage outcomes retain the durable intent for orphan cleanup.
  if(error instanceof HttpError&&error.status===422)await env.DB.prepare('DELETE FROM upload_jobs WHERE id=?').bind(id).run();
  throw error;
 }
 if(asset.asset!==adapter.assetFor(key))throw new HttpError(502,'Image provider returned an unexpected asset identifier');
 try{await env.DB.batch([env.DB.prepare("INSERT INTO staged_photos(id,session_id,provider_asset_id,mime_type,byte_size,width,height,category,sort_order,created_at,image_origin) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(id,s.id,asset.asset,asset.mime,asset.size,asset.width,asset.height,category,sort,Date.now(),imageOrigin),env.DB.prepare('DELETE FROM upload_jobs WHERE id=?').bind(id)]);}
 catch(e){await adapter.remove(asset.asset);await env.DB.prepare('DELETE FROM upload_jobs WHERE id=?').bind(id).run();throw new HttpError(409,'Submission session changed during upload. The private asset was removed.');}
 return json({id,category,image_origin:imageOrigin,sort_order:sort,width:asset.width,height:asset.height,byte_size:asset.size,mode:uploadMode(env)},201);
}
export async function deleteUpload(request:Request,env:Env,id:string){
 enabled(env,request);const s=await session(request,env);if(s.submission_id)throw new HttpError(409,'Submitted photos cannot be edited anonymously');
 const photo=await env.DB.prepare("SELECT provider_asset_id FROM staged_photos WHERE id=? AND session_id=? AND status='staged'").bind(id,s.id).first<{provider_asset_id:string}>();if(!photo)throw new HttpError(404,'Photo not found');
 await imageAdapter(request,env).remove(photo.provider_asset_id);await env.DB.prepare("DELETE FROM staged_photos WHERE id=? AND session_id=? AND status='staged'").bind(id,s.id).run();return json({removed:true});
}
type Staged={image_origin:'owner_supplied'|'gemini_ai'|'unknown';id:string;session_id:string;provider_asset_id:string;mime_type:string;byte_size:number;width:number;height:number;category:string;sort_order:number;status:string};
async function replayReceipt(env:Env,id:string){const state=await env.DB.prepare('SELECT review_status FROM owner_submissions WHERE id=?').bind(id).first<{review_status:string}>();if(!state)throw new HttpError(409,'Saved receipt could not be reconciled. Please contact the operator.');return json({reference:id,status:state.review_status,replayed:true});}
export async function submit(request:Request,env:Env){
 enabled(env,request);const s=await session(request,env);await ipQuota(request,env,'submissions',20);const data=submissionInput.parse(await readJson(request));const hash=await sha256(JSON.stringify(data));
 if(s.submission_id){if(s.request_hash!==hash)throw new HttpError(409,'This session was already used with different details');return replayReceipt(env,s.submission_id);}
 const photos=(await env.DB.prepare("SELECT * FROM staged_photos WHERE session_id=? AND status='staged' ORDER BY sort_order").bind(s.id).all<Staged>()).results;
 if(photos.length!==data.photo_ids.length||photos.some(p=>!data.photo_ids.includes(p.id))||photos.filter(p=>p.category==='cover').length!==1||!photos.some(p=>p.category==='room')||!photos.some(p=>p.category==='shared_area'))throw new HttpError(400,'Upload one cover, one room and one shared-area photo, plus an optional fourth, in this session');
 const propertyId='property-'+s.id,submissionId='submission-'+s.id,now=new Date().toISOString();
 const statements:D1PreparedStatement[]=[];
 const insert=(table:string,row:Record<string,unknown>)=>{const keys=Object.keys(row);statements.push(env.DB.prepare(`INSERT INTO ${table}(${keys.join(',')}) VALUES(${keys.map(()=>'?').join(',')})`).bind(...Object.values(row)));};
 const evidence=(table:string,id:string,field='submission_fields')=>insert('field_evidence',{id:crypto.randomUUID(),entity_table:table,entity_id:id,field_name:field,basis:'owner_reported',checked_at:now,notes:'Applicant supplied. Publication review is separate from factual verification.'});
 const p=data.property;
 insert('properties',{id:propertyId,name:p.name,city:'Lahore',area:p.area,address:p.address,gender_policy:p.gender_policy,accepts_students:+p.accepts_students,accepts_professionals:+p.accepts_professionals,min_stay_months:p.min_stay_months,advertised_from_pkr:Math.min(...data.rooms.map(r=>r.rent_per_person_pkr)),price_basis:'unconfirmed',latitude:p.latitude,longitude:p.longitude,pin_status:'owner_verified',pin_notes:'Owner supplied entrance; not verified by RoomRoute.',listing_status:'submitted',property_type:p.property_type,description:p.description,landmark:p.landmark,updated_at:now,revision:1,is_hidden:0});evidence('properties',propertyId);
 data.rooms.forEach((r,i)=>{
  const id=`${propertyId}-room-${i+1}`;
  const {charges,amenities,...fields}=r;
  insert('room_options',{...fields,id,property_id:propertyId,rent_basis:'unknown',deposit_refundable:r.refund_policy==='refundable'?1:r.refund_policy==='non_refundable'?0:null,availability_checked_at:r.vacancies===null?null:now,updated_at:now});evidence('room_options',id);
  for(const c of charges){const cid=`${id}-${c.kind}`;insert('charges',{...c,id:cid,room_id:id,amount_basis:'unknown',estimate_basis:c.estimate_monthly_pkr===null?null:'owner_reported',estimate_checked_at:c.estimate_monthly_pkr===null?null:now,notes:[c.notes,c.estimate_basis?`Owner estimate basis: ${c.estimate_basis}`:null].filter(Boolean).join('\n')||null});evidence('charges',cid);}
  for(const a of amenities)insert('room_amenities',{...a,room_id:id,evidence_basis:'unknown'});
  if(amenities.length)evidence('room_amenities',id,'access_type');
 });
 const contactId=crypto.randomUUID();const c=data.contact;
 insert('property_contacts',{id:contactId,property_id:propertyId,contact_name:c.contact_name,contact_phone:c.contact_phone,consent_to_publish:+c.consent_to_publish,role:c.role,preferred_method:c.preferred_method,contact_hours:c.contact_hours,consent_recorded_at:c.consent_to_publish?now:null,updated_at:now});evidence('property_contacts',contactId,'contact');
 for(const photo of photos){insert('property_photos',{id:photo.id,property_id:propertyId,image_url:'/api/photos/'+photo.id,is_cover:+(photo.category==='cover'),image_origin:photo.image_origin,alt_text:photo.image_origin==='gemini_ai'?photoCaption('gemini_ai'):`Owner supplied ${photo.category.replace('_',' ')} of ${p.name}`,rights_confirmed:1,status:'pending',provider_asset_id:photo.provider_asset_id,sort_order:photo.sort_order,category:photo.category,width:photo.width,height:photo.height,byte_size:photo.byte_size,mime_type:photo.mime_type,created_at:now});evidence('property_photos',photo.id,'photos');}
 insert('owner_submissions',{id:submissionId,property_id:propertyId,applicant_name:c.contact_name,applicant_email:c.applicant_email,applicant_phone:c.contact_phone,consent_to_contact:1,review_status:'pending',updated_at:now});
 statements.push(env.DB.prepare('UPDATE submission_sessions SET request_hash=?,submission_id=? WHERE id=? AND submission_id IS NULL').bind(hash,submissionId,s.id));
 statements.push(env.DB.prepare("UPDATE staged_photos SET status='attached' WHERE session_id=? AND status='staged'").bind(s.id));
 try{await env.DB.batch(statements);}catch(e){
  const existing=await env.DB.prepare('SELECT submission_id,request_hash FROM submission_sessions WHERE id=?').bind(s.id).first<Session>();
  if(existing?.submission_id){if(existing.request_hash===hash)return replayReceipt(env,existing.submission_id);throw new HttpError(409,'This session was already submitted with different details');}throw e;
 }
 return json({reference:submissionId,status:'pending',message:'Saved privately for admin review. Your listing is not live.'},201);
}

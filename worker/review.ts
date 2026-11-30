import {z} from 'zod';
import {HttpError,json,type Env} from './env';
import {readJson} from './security';
import {photoAltText,type ImageOrigin} from '../shared/photos';
export async function adminQueue(env:Env){
 const rows=await env.DB.prepare('SELECT s.id,s.property_id,s.applicant_name,s.review_status,s.submitted_at,s.decided_at,p.name,p.area,p.gender_policy,p.revision,p.is_hidden,p.listing_status FROM owner_submissions s JOIN properties p ON p.id=s.property_id ORDER BY s.submitted_at DESC LIMIT 200').all();return json({submissions:rows.results});
}
export async function adminDetail(env:Env,id:string){
 const submission=await env.DB.prepare('SELECT * FROM owner_submissions WHERE id=?').bind(id).first<{id:string;property_id:string}>();if(!submission)throw new HttpError(404,'Submission not found');
 const property=await env.DB.prepare('SELECT * FROM properties WHERE id=?').bind(submission.property_id).first();
 const [rooms,charges,amenities,photos,contacts,evidence,audit]=await Promise.all([
  env.DB.prepare('SELECT * FROM room_options WHERE property_id=?').bind(submission.property_id).all(),
  env.DB.prepare('SELECT c.* FROM charges c JOIN room_options r ON c.room_id=r.id WHERE r.property_id=?').bind(submission.property_id).all(),
  env.DB.prepare('SELECT a.* FROM room_amenities a JOIN room_options r ON a.room_id=r.id WHERE r.property_id=?').bind(submission.property_id).all(),
  env.DB.prepare('SELECT id,is_cover,alt_text,rights_confirmed,status,sort_order,category,width,height,byte_size,image_origin FROM property_photos WHERE property_id=? ORDER BY sort_order').bind(submission.property_id).all(),
  env.DB.prepare('SELECT id,contact_name,contact_phone,consent_to_publish,reviewed_at,role,preferred_method,contact_hours,consent_recorded_at FROM property_contacts WHERE property_id=?').bind(submission.property_id).all(),
  env.DB.prepare("SELECT entity_table,entity_id,field_name,basis,checked_at,notes FROM field_evidence WHERE (entity_table='properties' AND entity_id=?) OR (entity_table='room_options' AND entity_id IN (SELECT id FROM room_options WHERE property_id=?))").bind(submission.property_id,submission.property_id).all(),
  env.DB.prepare('SELECT actor_subject,action,reason,created_at,before_revision,after_revision FROM admin_audit WHERE property_id=? ORDER BY created_at').bind(submission.property_id).all()
 ]);
 return json({submission,property,rooms:rooms.results,charges:charges.results,amenities:amenities.results,photos:photos.results.map(p=>({...p,preview_url:'/api/admin/photos/'+p.id})),contacts:contacts.results,evidence:evidence.results,audit:audit.results});
}
export async function review(request:Request,env:Env,id:string,actor:string){
 const input=z.strictObject({action:z.enum(['approve','reject']),revision:z.number().int().positive(),reason:z.string().trim().min(5).max(1500),photoReviews:z.array(z.strictObject({id:z.uuid(),decision:z.enum(['approved','rejected']),image_origin:z.enum(['owner_supplied','gemini_ai']).optional()})).max(4),publishContact:z.boolean(),checks:z.strictObject({location:z.boolean(),costs:z.boolean(),eligibility:z.boolean(),rights:z.boolean()})}).parse(await readJson(request));
 const s=await env.DB.prepare('SELECT s.id,s.property_id,s.review_status,p.revision,p.name property_name FROM owner_submissions s JOIN properties p ON s.property_id=p.id WHERE s.id=?').bind(id).first<{id:string;property_id:string;review_status:string;revision:number;property_name:string}>();
 if(!s)throw new HttpError(404,'Submission not found');if(s.review_status!=='pending'||s.revision!==input.revision)throw new HttpError(409,'Review has changed. Reload this submission.');
 const photos=(await env.DB.prepare('SELECT id,is_cover,rights_confirmed,category,image_origin FROM property_photos WHERE property_id=?').bind(s.property_id).all<{id:string;is_cover:number;rights_confirmed:number;category:string;image_origin:string}>()).results;
 if(input.action==='approve'){
  if(!Object.values(input.checks).every(Boolean))throw new HttpError(400,'Check location, costs, eligibility and photo rights before approval');
  if(input.photoReviews.length!==photos.length||new Set(input.photoReviews.map(p=>p.id)).size!==photos.length||input.photoReviews.some(p=>!photos.some(q=>q.id===p.id)))throw new HttpError(400,'Review every submitted photo');
  if(input.photoReviews.some(r=>r.decision==='approved'&&!['owner_supplied','gemini_ai'].includes(r.image_origin||photos.find(p=>p.id===r.id)?.image_origin||'')))throw new HttpError(400,'Confirm the image source of every approved photo; illustrations must be labelled.');
  const approved=photos.filter(p=>input.photoReviews.some(r=>r.id===p.id&&r.decision==='approved'));
  if(approved.length<3||approved.filter(p=>p.is_cover===1).length!==1||approved.some(p=>p.rights_confirmed!==1)||!approved.some(p=>p.category==='room')||!approved.some(p=>p.category==='shared_area'))throw new HttpError(400,'Approval requires a rights-confirmed cover, room photo and shared-area photo');
 }
 const now=new Date().toISOString();const statements:D1PreparedStatement[]=[env.DB.prepare('UPDATE properties SET listing_status=?,revision=revision+1,reviewed_at=?,updated_at=? WHERE id=? AND revision=?').bind(input.action==='approve'?'approved':'submitted',now,now,s.property_id,input.revision),env.DB.prepare('UPDATE owner_submissions SET review_status=?,reviewer_notes=?,reviewed_by=?,decided_at=?,updated_at=? WHERE id=?').bind(input.action==='approve'?'approved':'rejected',input.reason,actor,now,now,s.id)];
 if(input.action==='reject')statements.push(env.DB.prepare("UPDATE property_photos SET status='rejected' WHERE property_id=?").bind(s.property_id));
 else for(const p of input.photoReviews){const photo=photos.find(q=>q.id===p.id)!,origin=(p.image_origin||photo.image_origin) as ImageOrigin;statements.push(env.DB.prepare('UPDATE property_photos SET status=?,image_origin=?,alt_text=? WHERE id=? AND property_id=?').bind(p.decision,origin,photoAltText(origin,photo.category,s.property_name),p.id,s.property_id));}
 statements.push(env.DB.prepare('UPDATE property_contacts SET reviewed_at=?,updated_at=? WHERE property_id=? AND consent_to_publish=1 AND consent_recorded_at IS NOT NULL').bind(input.action==='approve'&&input.publishContact?now:null,now,s.property_id));
 statements.push(env.DB.prepare('INSERT INTO admin_audit(id,submission_id,property_id,actor_subject,action,reason,before_revision,after_revision) VALUES(?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(),s.id,s.property_id,actor,input.action,input.reason,input.revision,input.revision+1));
 try{await env.DB.batch(statements);}catch{throw new HttpError(409,'Review could not be applied. Reload before retrying.');}
 return json({id:s.id,status:input.action==='approve'?'approved':'rejected',revision:input.revision+1});
}
export async function visibility(request:Request,env:Env,propertyId:string,actor:string){
 const input=z.strictObject({action:z.enum(['hide','unhide','verify_pin']),revision:z.number().int().positive(),reason:z.string().trim().min(8).max(1500),independentlyCheckedEntrance:z.boolean().default(false)}).parse(await readJson(request));
 const p=await env.DB.prepare('SELECT revision,listing_status,pin_status,latitude,longitude FROM properties WHERE id=?').bind(propertyId).first<{revision:number;listing_status:string;pin_status:string;latitude:number|null;longitude:number|null}>();if(!p)throw new HttpError(404,'Property not found');if(p.revision!==input.revision)throw new HttpError(409,'Property has changed. Reload before retrying.');
 if(input.action==='verify_pin'&&(p.listing_status!=='approved'||!input.independentlyCheckedEntrance||p.latitude===null||p.longitude===null))throw new HttpError(400,'Entrance verification requires independent checking of an approved listing');
 const now=new Date().toISOString();const update=input.action==='verify_pin'?env.DB.prepare("UPDATE properties SET pin_status='admin_verified',pin_notes=?,pin_checked_at=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?").bind('Entrance independently checked by an admin; confirm current access.',now,now,propertyId,input.revision):env.DB.prepare('UPDATE properties SET is_hidden=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?').bind(+(input.action==='hide'),now,propertyId,input.revision);
 try{await env.DB.batch([update,env.DB.prepare('INSERT INTO admin_audit(id,property_id,actor_subject,action,reason,before_revision,after_revision) VALUES(?,?,?,?,?,?,?)').bind(crypto.randomUUID(),propertyId,actor,input.action,input.reason,input.revision,input.revision+1)]);}catch{throw new HttpError(409,'Property changed. Reload before retrying.');}
 return json({updated:true,revision:input.revision+1});
}

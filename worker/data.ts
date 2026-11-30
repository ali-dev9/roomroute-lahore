import {type Env,HttpError} from './env';
import {type Room,type Property,type Charge,type Amenity,type Photo,type Contact,type Gender,type BudgetId,type SearchResponse,type Destination} from '../shared/model';
import {housingCost,matchesBudget} from '../shared/cost';
// Explicit public projections: private applicant/session/reviewer data can never leak here.
const PROPERTY_COLUMNS='id,name,city,area,address,gender_policy,accepts_students,accepts_professionals,min_stay_months,advertised_from_pkr,price_basis,latitude,longitude,pin_status,listing_status,source_url,source_checked_at,pin_notes,description,landmark,property_type,revision';
const ROOM_COLUMNS='id,property_id,label,beds_per_room,rent_per_person_pkr,rent_basis,gender_policy,vacancies,availability_checked_at,deposit_pkr,deposit_refundable,deposit_refund_terms,admission_fee_pkr,room_type,description,min_stay_months,refund_policy,entry_hours,visitor_policy,notice_period_days';
const marks=(n:number)=>Array(n).fill('?').join(',');
export async function visibleData(env:Env,gender:Gender,selected:Record<string,string[]>={}):Promise<{rooms:Room[];properties:Property[]}>{
 const states=env.PUBLIC_DEMO_DATA==='true'?['approved','candidate','demo']:['approved'];
 const eligible=`p.is_hidden=0 AND p.listing_status IN (${marks(states.length)}) AND p.gender_policy IN (?,'mixed_separate')`;
 const args=[...states,gender];
 const raw=(await env.DB.prepare(`SELECT ${PROPERTY_COLUMNS.split(',').map(c=>'p.'+c).join(',')} FROM properties p WHERE ${eligible} ORDER BY p.name`).bind(...args).all<Property>()).results;
 if(!raw.length)return {rooms:[],properties:[]};
 const [rs,cs,as,ras,ps,cts]=await Promise.all([
  env.DB.prepare(`SELECT ${ROOM_COLUMNS.split(',').map(c=>'r.'+c).join(',')} FROM room_options r JOIN properties p ON r.property_id=p.id WHERE r.gender_policy=? AND ${eligible} ORDER BY r.rent_per_person_pkr,r.label`).bind(gender,...args).all<Room>(),
  env.DB.prepare(`SELECT c.* FROM charges c JOIN room_options r ON r.id=c.room_id JOIN properties p ON r.property_id=p.id WHERE r.gender_policy=? AND ${eligible}`).bind(gender,...args).all<Charge>(),
  env.DB.prepare(`SELECT a.property_id,a.amenity,a.status,a.evidence_basis FROM amenities a JOIN properties p ON a.property_id=p.id WHERE ${eligible}`).bind(...args).all<Amenity&{property_id:string}>(),
  env.DB.prepare(`SELECT ra.* FROM room_amenities ra JOIN room_options r ON r.id=ra.room_id JOIN properties p ON r.property_id=p.id WHERE r.gender_policy=? AND ${eligible}`).bind(gender,...args).all<Amenity&{room_id:string}>(),
  env.DB.prepare(`SELECT ph.id,ph.property_id,ph.is_cover,ph.alt_text,ph.category,ph.sort_order,ph.image_origin FROM property_photos ph JOIN properties p ON ph.property_id=p.id WHERE ph.status='approved' AND ph.rights_confirmed=1 AND ph.image_origin IN ('owner_supplied','gemini_ai') AND (ph.room_id IS NULL OR ph.room_id IN (SELECT id FROM room_options WHERE gender_policy=?)) AND ${eligible} ORDER BY ph.is_cover DESC,ph.sort_order,ph.id`).bind(gender,...args).all<Photo&{property_id:string}>(),
  env.DB.prepare(`SELECT ct.property_id,ct.contact_name,ct.contact_phone,ct.role,ct.preferred_method,ct.contact_hours FROM property_contacts ct JOIN properties p ON ct.property_id=p.id WHERE ct.consent_to_publish=1 AND ct.consent_recorded_at IS NOT NULL AND ct.reviewed_at IS NOT NULL AND ${eligible}`).bind(...args).all<Contact&{property_id:string}>()
 ]);
 const properties=raw.map(p=>({...p,amenities:as.results.filter(a=>a.property_id===p.id).map(({property_id,...a})=>a),photos:ps.results.filter(a=>a.property_id===p.id).map(({property_id,...a})=>({...a,image_url:`/api/photos/${a.id}?gender=${gender}`})),contacts:cts.results.filter(a=>a.property_id===p.id).map(({property_id,...a})=>a)}));
 const pm=new Map(properties.map(p=>[p.id,p]));
 const rooms=rs.results.filter(r=>pm.has(r.property_id)).map(r=>({...r,property:pm.get(r.property_id)!,charges:cs.results.filter(c=>c.room_id===r.id),amenities:ras.results.filter(a=>a.room_id===r.id).map(({room_id,...a})=>a),cost:housingCost(r.rent_per_person_pkr,cs.results.filter(c=>c.room_id===r.id),selected[r.id]||[])}));
 return {rooms,properties};
}
export async function publicRooms(env:Env,gender:Gender,ids:string[],selected:Record<string,string[]>={}){const {rooms}=await visibleData(env,gender,selected);const byId=new Map(rooms.map(r=>[r.id,r]));return ids.map(id=>{const room=byId.get(id);if(!room)throw new HttpError(404,'Room is not available for this accommodation category');return room;});}
export async function publicRoom(env:Env,gender:Gender,id:string,selected:string[]=[]){return (await publicRooms(env,gender,[id],{[id]:selected}))[0];}
export async function search(env:Env,gender:Gender,budget:BudgetId,selected:Record<string,string[]>={},destination?:Destination):Promise<SearchResponse>{
 const {rooms,properties}=await visibleData(env,gender,selected);
 if(destination){
  // Used solely for ordering pins, never a road-distance or fare estimate.
  const distance=(p:Property)=>p.latitude===null||p.longitude===null?Infinity:((p.latitude-destination.latitude)**2+((p.longitude-destination.longitude)*Math.cos(destination.latitude*Math.PI/180))**2);
  rooms.sort((a,b)=>distance(a.property)-distance(b.property));properties.sort((a,b)=>distance(a)-distance(b));
 }
 const withRooms=new Set(rooms.map(r=>r.property_id));
 return {rooms:rooms.filter(r=>matchesBudget(r.cost,budget)),unconfirmed:rooms.filter(r=>!r.cost.complete),outsideBudget:rooms.filter(r=>r.cost.complete&&!matchesBudget(r.cost,budget)),leads:properties.filter(p=>!withRooms.has(p.id)),totalEligible:properties.length,demoMode:env.PUBLIC_DEMO_DATA==='true'};
}

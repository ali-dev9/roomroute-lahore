import {z} from 'zod';
import {AMENITIES,GENDERS,KINDS,POLICIES} from './model.ts';
const text=(max=200)=>z.string().trim().min(1).max(max);
const nullableText=(max=500)=>z.string().trim().max(max).nullable();
const amount=z.number().int().min(0).max(10000000).nullable();
const months=z.number().int().min(1).max(120);
export const genderSchema=z.enum(GENDERS);
export const pointSchema=z.strictObject({latitude:z.number().min(31.1).max(31.8),longitude:z.number().min(73.9).max(74.7)});
export const destinationSchema=pointSchema.extend({name:text(150),pin_status:z.enum(['user_supplied','verified','demo']).default('user_supplied')});
export const optionalSchema=z.array(z.enum(KINDS)).max(7).refine(a=>new Set(a).size===a.length,'Duplicate optional service');
export const chargeInput=z.strictObject({kind:z.enum(KINDS),policy:z.enum(POLICIES),monthly_amount_pkr:amount,payer:z.enum(['owner','resident','shared_residents','unknown']),estimate_monthly_pkr:amount,estimate_basis:nullableText(300),applies_when:z.enum(['always','on_selection','unknown']),billing_scope:z.enum(['service','base_electricity','ac_only','total_electricity','unknown']),notes:nullableText(700)}).superRefine((c,ctx)=>{
 if(['included','not_offered','unknown','variable'].includes(c.policy)&&c.monthly_amount_pkr!==null)ctx.addIssue({code:'custom',message:'Fixed amount must be empty for this policy'});
 if(['mandatory_extra','optional_extra'].includes(c.policy)&&c.monthly_amount_pkr===null)ctx.addIssue({code:'custom',message:'Enter the monthly charge'});
 if(c.estimate_monthly_pkr!==null&&(c.policy!=='variable'||!c.estimate_basis))ctx.addIssue({code:'custom',message:'Estimates require variable policy and an estimate basis'});
 if(c.policy==='mandatory_extra'&&c.applies_when!=='always')ctx.addIssue({code:'custom',message:'Mandatory charges always apply'});
 if(c.policy==='optional_extra'&&c.applies_when!=='on_selection')ctx.addIssue({code:'custom',message:'Optional charges apply on selection'});
 if(c.kind==='electricity'&&!['base_electricity','total_electricity','unknown'].includes(c.billing_scope))ctx.addIssue({code:'custom',message:'Specify electricity billing scope'});
 if(c.kind==='ac_electricity'&&!['ac_only','unknown'].includes(c.billing_scope))ctx.addIssue({code:'custom',message:'Specify AC billing scope'});
});
export const amenityInput=z.strictObject({amenity:z.enum(AMENITIES),status:z.enum(['included','extra','unavailable','unknown']),access_type:z.enum(['shared','private','unknown'])});
export const propertyInput=pointSchema.extend({name:text(150),property_type:z.enum(['hostel','shared_house','rental_room']),gender_policy:z.enum(['men','women','mixed_separate']),accepts_students:z.boolean(),accepts_professionals:z.boolean(),min_stay_months:months,address:text(300),area:text(100),landmark:nullableText(200),description:nullableText(2000)}).refine(p=>p.accepts_students||p.accepts_professionals,'Select students, professionals, or both');
export const roomInput=z.strictObject({label:text(100),room_type:z.enum(['shared','private','studio','unknown']),description:nullableText(1000),beds_per_room:z.number().int().min(1).max(30),rent_per_person_pkr:z.number().int().min(0).max(10000000),gender_policy:genderSchema,min_stay_months:months,vacancies:z.number().int().min(0).max(1000).nullable(),deposit_pkr:amount,refund_policy:z.enum(['refundable','partial','non_refundable','unknown']),deposit_refund_terms:nullableText(1000),admission_fee_pkr:amount,entry_hours:nullableText(300),visitor_policy:nullableText(500),notice_period_days:z.number().int().min(0).max(365).nullable(),charges:z.array(chargeInput).min(6).max(7),amenities:z.array(amenityInput).max(10)}).superRefine((r,ctx)=>{
 for(const required of ['mess','electricity','ac_electricity','water','wifi','laundry'])if(!r.charges.some(c=>c.kind===required))ctx.addIssue({code:'custom',message:`Missing ${required} policy`});
 if(new Set(r.charges.map(c=>c.kind)).size!==r.charges.length)ctx.addIssue({code:'custom',message:'Duplicate services'});
 if(new Set(r.amenities.map(a=>a.amenity)).size!==r.amenities.length)ctx.addIssue({code:'custom',message:'Duplicate facilities'});
 if(['partial','non_refundable','refundable'].includes(r.refund_policy)&&!r.deposit_refund_terms)ctx.addIssue({code:'custom',message:'State refund terms, timing and deductions'});
 const electric=r.charges.find(c=>c.kind==='electricity'),ac=r.charges.find(c=>c.kind==='ac_electricity');
 if(electric?.billing_scope==='total_electricity'&&ac&&!['included','not_offered','unknown'].includes(ac.policy))ctx.addIssue({code:'custom',message:'Total electricity already includes AC; do not charge AC twice'});
});
export const phoneSchema=z.string().transform(s=>s.replace(/[\s()-]/g,'')).pipe(z.string().regex(/^(?:\+92|0)3\d{9}$/,'Use a Pakistan mobile number, e.g. +92 3XX XXXXXXX'));
export const contactInput=z.strictObject({contact_name:text(100),role:z.enum(['owner','manager','caretaker','other']),contact_phone:phoneSchema,preferred_method:z.enum(['phone','whatsapp','either']),contact_hours:text(200),applicant_email:z.email().max(254).nullable(),consent_to_contact:z.literal(true),consent_to_publish:z.boolean(),rights_confirmed:z.literal(true)});
export const submissionInput=z.strictObject({property:propertyInput,rooms:z.array(roomInput).min(1).max(10),contact:contactInput,photo_ids:z.array(z.uuid()).min(3).max(4)}).superRefine((s,ctx)=>{
 for(const r of s.rooms){if(s.property.gender_policy!=='mixed_separate'&&r.gender_policy!==s.property.gender_policy)ctx.addIssue({code:'custom',message:'Room eligibility conflicts with property policy'});if(r.min_stay_months<s.property.min_stay_months)ctx.addIssue({code:'custom',message:'Room minimum stay cannot be shorter than property minimum'});}
 if(new Set(s.rooms.map(r=>r.label.toLowerCase())).size!==s.rooms.length)ctx.addIssue({code:'custom',message:'Room names must be unique'});
 if(new Set(s.photo_ids).size!==s.photo_ids.length)ctx.addIssue({code:'custom',message:'Duplicate photos'});
});
export type SubmissionInput=z.infer<typeof submissionInput>;
export type RoomInput=z.infer<typeof roomInput>;

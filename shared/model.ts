export const GENDERS=['men','women'] as const;
export type Gender=typeof GENDERS[number];
export const KINDS=['mess','electricity','ac_electricity','water','wifi','laundry','other'] as const;
export const POLICIES=['included','mandatory_extra','optional_extra','variable','not_offered','unknown'] as const;
export const AMENITIES=['ac','water_cooler','fridge','wifi','backup_power','security','attached_bath','geyser','transport','cctv'] as const;
export const BUDGETS=[{id:'under20',label:'Below Rs. 20k',min:0,max:19999},{id:'20to30',label:'Rs. 20–30k',min:20000,max:29999},{id:'30to40',label:'Rs. 30–40k',min:30000,max:39999},{id:'40to50',label:'Rs. 40–50k',min:40000,max:49999},{id:'50to70',label:'Rs. 50–70k',min:50000,max:69999},{id:'70plus',label:'Rs. 70k+',min:70000,max:Infinity}] as const;
export type BudgetId=typeof BUDGETS[number]['id'];
export interface Charge {id:string;room_id:string;kind:typeof KINDS[number];policy:typeof POLICIES[number];monthly_amount_pkr:number|null;amount_basis:string;notes:string|null;payer:string;estimate_monthly_pkr:number|null;estimate_basis:string|null;estimate_checked_at:string|null;applies_when:'always'|'on_selection'|'unknown';billing_scope:string}
export interface Amenity {amenity:typeof AMENITIES[number];status:string;evidence_basis:string;access_type?:string}
export interface Photo {id:string;image_url:string;is_cover:number;alt_text:string;category:string;sort_order:number;image_origin:'unknown'|'owner_supplied'|'gemini_ai'}
export interface Contact {contact_name:string;contact_phone:string;role:string;preferred_method:string;contact_hours:string}
export interface Property {id:string;name:string;city:string;area:string;address:string|null;gender_policy:string;accepts_students:number|null;accepts_professionals:number|null;min_stay_months:number|null;advertised_from_pkr:number|null;price_basis:string;latitude:number|null;longitude:number|null;pin_status:string;listing_status:string;source_url:string|null;source_checked_at:string|null;pin_notes:string|null;description:string|null;landmark:string|null;property_type:string;revision:number;amenities:Amenity[];photos:Photo[];contacts:Contact[]}
export interface Room {id:string;property_id:string;label:string;beds_per_room:number|null;rent_per_person_pkr:number|null;rent_basis:string;gender_policy:Gender;vacancies:number|null;availability_checked_at:string|null;deposit_pkr:number|null;deposit_refundable:number|null;deposit_refund_terms:string|null;admission_fee_pkr:number|null;room_type:string;description:string|null;min_stay_months:number|null;refund_policy:string;entry_hours:string|null;visitor_policy:string|null;notice_period_days:number|null;charges:Charge[];amenities:Amenity[];property:Property;cost:HousingCost}
export interface HousingCost {rent:number|null;knownMonthly:number;estimatedMonthly:number;total:number|null;complete:boolean;estimated:boolean;issues:string[];lines:{kind:string;amount:number|null;estimated:boolean;policy:string}[]}
export interface Destination {name:string;latitude:number;longitude:number;pin_status:'user_supplied'|'verified'|'demo'}
export interface CatalogDestination {id:string;name:string;area:string;latitude:number|null;longitude:number|null;pin_status:string}
export interface SearchResponse {rooms:Room[];unconfirmed:Room[];leads:Property[];outsideBudget:Room[];totalEligible:number;demoMode:boolean}
export interface RouteResult {roomId:string;status:'ok'|'unavailable';reason?:string;geometry?:{type:'LineString';coordinates:number[][]};roadKm?:number;demoFare?:number;profile?:string;approximate?:boolean;label?:string}
export const money=(n:number|null|undefined)=>n==null?'Not confirmed':`Rs. ${n.toLocaleString('en-PK')}`;
export const human=(s:string|null|undefined)=>s?s.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase()):'Not confirmed';
export const listingLabel=(p:Property)=>p.listing_status==='demo'?'Example listing':p.listing_status==='candidate'?'Researched lead':'Reviewed listing';
export const pinLabel=(p:Property)=>({area_approximate:'Approximate area',owner_verified:'Owner supplied',admin_verified:'Entrance checked',demo:'Fictional example point',missing:'Location not confirmed'}[p.pin_status]||'Location not confirmed');

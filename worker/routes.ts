import {demoFare} from '../shared/cost';
import {type Destination,type Room,type RouteResult} from '../shared/model';
import {type Env,HttpError} from './env';
import {quota,boundedBody} from './security';

// Hosted API checked against https://playground.heigit.org/ on 2026-11-30.
export const ORS_ENDPOINT='https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson';
export const routingConfigured=(env:Env)=>env.ROUTING_ENABLED!=='false'&&!!env.ORS_API_KEY;
const inFlight=new Map<string,Promise<RouteResult>>();
const limit=(value:string|undefined,fallback:number,max:number)=>{const n=value===undefined?fallback:Number(value);if(!Number.isInteger(n)||n<1||n>max)throw new HttpError(503,'Routing quota configuration is invalid');return n;};

export async function roadRoute(env:Env,room:Room,destination:Destination):Promise<RouteResult>{
 const unavailable=(reason:string):RouteResult=>({roomId:room.id,status:'unavailable',reason});
 if(env.ROUTING_ENABLED==='false')return unavailable('Live road routing is paused on this preview. No distance or fare is invented.');
 if(!env.ORS_API_KEY)return unavailable('Road routing unavailable: the server-side openrouteservice key is not configured.');
 if(room.property.latitude===null||room.property.longitude===null)return unavailable('Property location is not confirmed.');
 const coordinates=[[room.property.longitude,room.property.latitude],[destination.longitude,destination.latitude]],key=JSON.stringify(coordinates);
 const contextualize=(route:RouteResult):RouteResult=>{
  if(route.status!=='ok')return {...route,roomId:room.id};
  const p=room.property,approximate=p.pin_status==='area_approximate'||p.pin_status==='demo'||p.listing_status==='demo';
  return {...route,roomId:room.id,approximate,label:p.listing_status==='demo'?'Approximate road distance to a fictional example point; this is not an actual property.':p.pin_status==='area_approximate'?'Approximate road distance to an area pin; confirm the entrance.':p.pin_status==='admin_verified'?'Driving road distance to the checked entrance; confirm current access.':'Driving road distance to an owner-supplied point; confirm the entrance.'};
 };
 const existing=inFlight.get(key);if(existing)return contextualize(await existing);
 const work=(async()=>{
  try{
   // Only operational counters are written, never listing data or destination coordinates.
   // Reserve before each provider call; failed calls consume this conservative budget.
   await quota(env,'global:ors:day',limit(env.ORS_DAILY_LIMIT,400,400),86400);
   await quota(env,'global:ors:minute',limit(env.ORS_MINUTE_LIMIT,15,15),60);
   const response=await fetch(ORS_ENDPOINT,{method:'POST',headers:{Authorization:env.ORS_API_KEY!,'Content-Type':'application/json',Accept:'application/geo+json'},body:JSON.stringify({coordinates,instructions:false}),signal:AbortSignal.timeout(15000),redirect:'manual'});
   // workerd supports manual/follow; reject redirects without forwarding the key.
   if(response.status>=300&&response.status<400)return unavailable('Routing provider redirected the request. Check the configured official endpoint.');
   if(response.status===429)return unavailable('openrouteservice request quota reached. Try again after the provider limit resets.');
   if(response.status===401||response.status===403)return unavailable('openrouteservice authentication failed or this server key lacks routing access.');
   if(response.status===404||response.status===400)return unavailable('No drivable road route was returned for these pins. Confirm both locations.');
   if(!response.ok)return unavailable('openrouteservice is temporarily unavailable. No distance or fare is shown.');
   const data=JSON.parse(new TextDecoder().decode(await boundedBody(response,2*1024*1024))) as {features?:{geometry?:{type:string;coordinates:number[][]};properties?:{summary?:{distance:number}}}[]};
   const feature=data.features?.[0],geometry=feature?.geometry,meters=feature?.properties?.summary?.distance;
   if(!geometry||geometry.type!=='LineString'||!Array.isArray(geometry.coordinates)||geometry.coordinates.length<2||geometry.coordinates.length>50000||typeof meters!=='number'||!Number.isFinite(meters)||meters<0||geometry.coordinates.some(p=>!Array.isArray(p)||p.length<2||!p.every(Number.isFinite)||Math.abs(p[0])>180||Math.abs(p[1])>90))return unavailable('Routing provider returned an invalid route. No distance or fare is shown.');
   return {roomId:room.id,status:'ok',geometry:geometry as RouteResult['geometry'],roadKm:meters/1000,demoFare:demoFare(meters/1000),profile:'driving-car'} as RouteResult;
  }catch(error){
   // Fixed diagnostic categories only: never log provider bodies, headers or secrets.
   const message=error instanceof Error?error.message:'';
   console.warn('RoomRoute routing failure',error instanceof Error?error.name:'Unknown',/redirect/i.test(message)?'redirect_mode':/json/i.test(message)?'response_json':/certificate|tls|ssl/i.test(message)?'tls':/fetch|connect|network/i.test(message)?'transport':/body|stream/i.test(message)?'response_stream':'other');
   if(error instanceof HttpError&&error.status===429)return unavailable('RoomRoute routing budget reached. Try again after the request limit resets.');
   if(error instanceof HttpError&&error.status===503)return unavailable(error.message);
   return unavailable('Road routing unavailable: provider timeout, connection failure or invalid response. Try again later.');
  }
 })();inFlight.set(key,work);try{return contextualize(await work);}finally{inFlight.delete(key);}
}

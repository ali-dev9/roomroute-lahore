import {demoFare} from '../shared/cost';
import {type Destination,type Room,type RouteResult} from '../shared/model';
import {type Env} from './env';
import {quota} from './security';
const inFlight=new Map<string,Promise<RouteResult>>();
// Ephemeral coalescing only. No destination coordinates are stored in D1 or logs.
export async function roadRoute(env:Env,room:Room,destination:Destination):Promise<RouteResult>{
 const unavailable=(reason:string):RouteResult=>({roomId:room.id,status:'unavailable',reason});
 if(!env.ORS_API_KEY)return unavailable('Road routing unavailable — openrouteservice is not configured. No distance or fare has been invented.');
 if(room.property.latitude===null||room.property.longitude===null)return unavailable('Property location is not confirmed');
 const coordinates=[[room.property.longitude,room.property.latitude],[destination.longitude,destination.latitude]];
 // Synchronous, request-lifetime key: async hashing can race a fast provider response.
 const key=JSON.stringify(coordinates);
 const contextualize=(route:RouteResult):RouteResult=>route.status==='ok'?{...route,roomId:room.id,approximate:room.property.pin_status==='area_approximate',label:room.property.pin_status==='area_approximate'?'Route to approximate point; confirm entrance.':room.property.listing_status==='demo'?'Road route to fictional demo point.':'Driving road route to owner supplied point; confirm entrance.'}:{...route,roomId:room.id};
 const existing=inFlight.get(key);if(existing)return contextualize(await existing);
 const work=(async()=>{
  try{
   await quota(env,'global:ors:day',400,86400);await quota(env,'global:ors:minute',15,60);
   const response=await fetch('https://api.openrouteservice.org/v2/directions/driving-car/geojson',{method:'POST',headers:{Authorization:env.ORS_API_KEY!,'Content-Type':'application/json'},body:JSON.stringify({coordinates,instructions:false}),signal:AbortSignal.timeout(15000)});
   if(!response.ok)return unavailable('Routing provider could not return a road route');
   const data=await response.json() as {features?:{geometry:{type:string;coordinates:number[][]};properties:{summary:{distance:number}}}[]};
   const feature=data.features?.[0],km=feature?.properties?.summary?.distance;
   if(!feature||feature.geometry.type!=='LineString'||!Array.isArray(feature.geometry.coordinates)||feature.geometry.coordinates.length<2||!Number.isFinite(km)||km!<0||feature.geometry.coordinates.some(p=>p.length<2||!p.every(Number.isFinite)||Math.abs(p[0])>180||Math.abs(p[1])>90))return unavailable('Routing provider returned an invalid route');
   const approximate=room.property.pin_status==='area_approximate';
   return {roomId:room.id,status:'ok',geometry:feature.geometry as RouteResult['geometry'],roadKm:km!/1000,demoFare:demoFare(km!/1000),profile:'driving-car',approximate,label:approximate?'Route to approximate point; confirm entrance.':room.property.listing_status==='demo'?'Road route to fictional demo point.':'Driving road route to owner supplied point; confirm entrance.'} as RouteResult;
  }catch{return unavailable('Road routing unavailable. Please try again later.');}
 })();inFlight.set(key,work);try{return contextualize(await work);}finally{inFlight.delete(key);}
}

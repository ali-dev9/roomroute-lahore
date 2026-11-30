import type {RouteResult} from './model';
export const ROUTE_COLORS=['#E7A008','#078C89','#8451B8'];
export const ROUTE_LETTERS=['A','B','C'];
export function routeLayers(routes:RouteResult[],slots:(string|null)[]){
 const groups=new Map<string,RouteResult[]>();
 for(const route of routes)if(route.status==='ok'&&route.geometry&&slots.includes(route.roomId)){
  const key=JSON.stringify(route.geometry.coordinates);if(!groups.has(key))groups.set(key,[]);groups.get(key)!.push(route);
 }
 return [...groups.values()].map(group=>({latlngs:group[0].geometry!.coordinates.map(([lng,lat])=>[lat,lng] as [number,number]),paths:group.map((route,offset)=>{const slot=slots.indexOf(route.roomId);return {roomId:route.roomId,letter:ROUTE_LETTERS[slot],color:ROUTE_COLORS[slot],...(group.length>1?{dashArray:`12 ${12*(group.length-1)}`,dashOffset:String(-12*offset)}:{})};})}));
}

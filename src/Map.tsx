import {useEffect,useRef,useState} from 'react';
import {MapPin,LocateFixed,Info} from 'lucide-react';
import {type Destination,type Property,type Room,type RouteResult,listingLabel,pinLabel} from '../shared/model';
declare global {interface Window {L:any}}
export const COLORS=['#E7A008','#078C89','#8451B8'];
export const LETTERS=['A','B','C'];
const initial:[number,number]=[31.492,74.307];
type Props={destination?:Destination|null;rooms?:Room[];leads?:Property[];slots?:(string|null)[];routes?:RouteResult[];onChoose?:(latitude:number,longitude:number)=>void;onRoom?:(id:string)=>void;point?:{latitude:number;longitude:number}|null;className?:string;interactive?:boolean};
export default function MapView({destination,rooms=[],leads=[],slots=[],routes=[],onChoose,onRoom,point,className='',interactive=true}:Props){
 const div=useRef<HTMLDivElement>(null),map=useRef<any>(null),layers=useRef<any>(null),choose=useRef(onChoose),pickRoom=useRef(onRoom),lastBounds=useRef<[number,number][]>([]),fitMax=useRef(14);choose.current=onChoose;pickRoom.current=onRoom;
 const [ready,setReady]=useState(false),[error,setError]=useState(''),[tilesFailed,setTilesFailed]=useState(false);
 useEffect(()=>{
  let timer:number,tries=0;let disposed=false;
  const start=()=>{
   if(disposed)return;if(!window.L){if(++tries>100){setError('Map library unavailable. Leaflet requires a connection to its configured CDN.');return;}timer=window.setTimeout(start,100);return;}
   const L=window.L;const m=L.map(div.current,{scrollWheelZoom:interactive,dragging:interactive,keyboard:true,zoomControl:interactive}).setView(point?[point.latitude,point.longitude]:initial,12);map.current=m;
   const tile=L.tileLayer(import.meta.env.VITE_TILE_URL||'https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:import.meta.env.VITE_TILE_ATTRIBUTION||'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',maxZoom:19});
   tile.on('tileerror',()=>setTilesFailed(true));tile.on('tileload',()=>setTilesFailed(false));tile.addTo(m);
   layers.current=L.layerGroup().addTo(m);m.on('click',(e:{latlng:{lat:number;lng:number}})=>choose.current?.(e.latlng.lat,e.latlng.lng));
   const observer=new ResizeObserver(()=>{m.invalidateSize();if(div.current?.clientWidth&&div.current.clientHeight&&lastBounds.current.length)m.fitBounds(lastBounds.current,{padding:[35,35],maxZoom:fitMax.current});});observer.observe(div.current!);m._roomrouteObserver=observer;
   setReady(true);
  };start();
  return ()=>{disposed=true;clearTimeout(timer);if(map.current){map.current._roomrouteObserver?.disconnect();map.current.remove();map.current=null;}};
 },[]);
 useEffect(()=>{
  if(!ready||!map.current)return;const L=window.L,m=map.current,g=layers.current;g.clearLayers();const bounds:[number,number][]=[];
  const marker=(lat:number,lng:number,label:string,color:string,approximate:boolean,popup:string,onClick?:()=>void,draggable=false)=>{
   if(approximate)L.circleMarker([lat,lng],{radius:24,weight:1,color,fillOpacity:.07,interactive:false}).addTo(g);
   // Labels are fixed A/B/C glyphs or counts; owner text uses textContent below.
   const el=document.createElement('div');el.className='map-marker';el.style.backgroundColor=color;el.style.color=color===COLORS[0]?'#13243e':'#fff';el.textContent=label;
   const icon=L.divIcon({html:el.outerHTML,className:'marker-shell',iconSize:[36,44],iconAnchor:[18,42]});
   const mk=L.marker([lat,lng],{icon,draggable,keyboard:true,title:popup}).addTo(g);const content=document.createElement('div');content.textContent=popup;mk.bindPopup(content);
   if(onClick)mk.on('click',onClick);if(draggable)mk.on('dragend',()=>{const p=mk.getLatLng();choose.current?.(p.lat,p.lng);});bounds.push([lat,lng]);
  };
  const groups=new Map<string,{property:Property;ids:string[]}>();
  for(const room of rooms){const p=room.property;if(p.latitude===null||p.longitude===null)continue;const key=`${p.latitude},${p.longitude}`;if(!groups.has(key))groups.set(key,{property:p,ids:[]});groups.get(key)!.ids.push(room.id);}
  for(const {property:p,ids} of groups.values()){
   const selected=slots.map((id,i)=>id&&ids.includes(id)?i:-1).filter(i=>i>=0);const idx=selected[0]??-1;
   marker(p.latitude!,p.longitude!,selected.length?selected.map(i=>LETTERS[i]).join('/'):'•',idx>=0?COLORS[idx]:'#64748b',p.pin_status==='area_approximate',`${p.name} · ${listingLabel(p)} · ${pinLabel(p)}`,()=>{if(ids.length===1)pickRoom.current?.(ids[0]);});
  }
  for(const p of leads)if(p.latitude!==null&&p.longitude!==null)marker(p.latitude,p.longitude,'·','#89939d',true,`${p.name} · Researched lead · Approximate area · Room prices not confirmed`);
  const roadGroups=new Map<string,RouteResult[]>();
  for(const route of routes)if(route.status==='ok'&&route.geometry&&slots.indexOf(route.roomId)>=0){const key=JSON.stringify(route.geometry.coordinates);if(!roadGroups.has(key))roadGroups.set(key,[]);roadGroups.get(key)!.push(route);}
  for(const group of roadGroups.values()){const latlngs=group[0].geometry!.coordinates.map(([lng,lat])=>[lat,lng]);L.polyline(latlngs,{color:'#fff',weight:9,opacity:.95}).addTo(g);}
  for(const group of roadGroups.values())group.forEach((route,offset)=>{const idx=slots.indexOf(route.roomId),latlngs=route.geometry!.coordinates.map(([lng,lat])=>[lat,lng]);L.polyline(latlngs,{color:COLORS[idx],weight:5,opacity:1,...(group.length>1?{dashArray:`12 ${12*(group.length-1)}`,dashOffset:String(-12*offset)}:{})}).addTo(g);});
  if(destination)marker(destination.latitude,destination.longitude,'◆','#10284d',false,`${destination.name} · ${destination.pin_status==='user_supplied'?'Your chosen destination':'Destination'}`);
  if(point)marker(point.latitude,point.longitude,'●','#10284d',false,'Your supplied pin — drag to adjust',undefined,true);
  lastBounds.current=bounds;fitMax.current=point&&!rooms.length?16:14;
  if(bounds.length&&div.current?.clientWidth&&div.current.clientHeight)m.fitBounds(bounds,{padding:[35,35],maxZoom:fitMax.current});
 },[ready,destination,rooms,leads,slots,routes,point]);
 return <div className={`map-wrap ${className}`}><div ref={div} className="leaflet-canvas" aria-label={onChoose?'Lahore map. Click to place a pin or pan with arrow keys and select map center.':'Accommodation map; listing information also appears in the room list.'}/>{error?<div className="map-error"><MapPin size={34}/><strong>Map unavailable</strong><p>{error}</p></div>:null}{tilesFailed&&!error?<div className="tile-note"><Info size={15}/> Map tiles unavailable. Pins remain usable.</div>:null}{onChoose&&ready?<button type="button" className="center-pin" onClick={()=>{const p=map.current.getCenter();onChoose(p.lat,p.lng);}}><LocateFixed size={17}/> Use map center as pin</button>:null}</div>;
}

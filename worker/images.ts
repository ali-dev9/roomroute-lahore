import {HttpError,type Env} from './env';
import {isLocal} from './security';
import {imageInfo} from '../shared/image';
const sha1=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',new TextEncoder().encode(s)))).map(v=>v.toString(16).padStart(2,'0')).join('');
async function signed(params:Record<string,string>,env:Env){
 if(!env.CLOUDINARY_CLOUD_NAME||!env.CLOUDINARY_API_KEY||!env.CLOUDINARY_API_SECRET||!/^[a-z0-9_-]+$/i.test(env.CLOUDINARY_CLOUD_NAME))throw new HttpError(503,'Private Cloudinary uploads are not configured');
 const signature=await sha1(Object.keys(params).sort().map(k=>`${k}=${params[k]}`).join('&')+env.CLOUDINARY_API_SECRET);
 return {...params,api_key:env.CLOUDINARY_API_KEY,signature};
}
export interface ImageAdapter {assetFor(key:string):string;put(bytes:Uint8Array,key:string):Promise<{asset:string;mime:string;width:number;height:number;size:number}>;get(asset:string):Promise<Response>;remove(asset:string):Promise<void>}
// Reading reviewed assets never enables uploads. Public illustrations are allowed
// only after the caller has checked an approved photo on a fictional example.
export async function approvedImage(request:Request,env:Env,asset:string,allowPublicIllustration=false){
 if(asset.startsWith('cloudinary-public:')){
  if(!allowPublicIllustration)throw new HttpError(404,'Photo not found');
  if(!env.CLOUDINARY_CLOUD_NAME||!/^[a-z0-9_-]+$/i.test(env.CLOUDINARY_CLOUD_NAME))throw new HttpError(503,'Image delivery is not configured');
  const id=asset.slice('cloudinary-public:'.length);if(!/^[a-zA-Z0-9_/-]+$/.test(id)||id.includes('..'))throw new HttpError(404,'Photo not found');
  const path=id.split('/').map(encodeURIComponent).join('/');
  const response=await fetch(`https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/image/upload/f_jpg,fl_strip_profile/${path}.jpg`,{redirect:'manual',signal:AbortSignal.timeout(15000)});
  if(!response.ok||!response.headers.get('Content-Type')?.startsWith('image/jpeg'))throw new HttpError(502,'Illustrative image delivery failed');
  return new Response(response.body,{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store'}});
 }
 const provider=asset.startsWith('cloudinary:')?'cloudinary':asset.startsWith('local:')?'local':null;
 if(!provider)throw new HttpError(404,'Photo not found');
 return imageAdapter(request,{...env,UPLOAD_PROVIDER:provider}).get(asset);
}
export function imageAdapter(request:Request,env:Env):ImageAdapter {
 if(env.UPLOAD_PROVIDER==='local'&&isLocal(request,env)&&env.LOCAL_UPLOADS&&env.LOCAL_IMAGE_TOKEN){
  const bucket=env.LOCAL_UPLOADS;
  return {
   assetFor:key=>'local:'+key,
   async put(bytes,key){
    const response=await fetch('http://127.0.0.1:8790/normalize',{method:'POST',headers:{'Authorization':'Bearer '+env.LOCAL_IMAGE_TOKEN,'Content-Type':'application/octet-stream'},body:bytes as BodyInit,signal:AbortSignal.timeout(20000)}).catch(()=>{throw new HttpError(503,'Local image processor is unavailable. Start the app with npm run dev.');});
    if(!response.ok)throw new HttpError(422,'Image could not be decoded. Use a valid JPEG, PNG or WebP.');
    const normalized=new Uint8Array(await response.arrayBuffer());const info=imageInfo(normalized);
    await bucket.put(key,normalized,{httpMetadata:{contentType:info.mime}});return {asset:'local:'+key,mime:info.mime,width:info.width,height:info.height,size:normalized.length};
   },
   async get(asset){if(!asset.startsWith('local:'))throw new HttpError(404,'Photo not found');const object=await bucket.get(asset.slice(6));if(!object)throw new HttpError(404,'Photo not found');return new Response(object.body,{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store'}});},
   async remove(asset){if(asset.startsWith('local:'))await bucket.delete(asset.slice(6));}
  };
 }
 if(env.UPLOAD_PROVIDER!=='cloudinary')throw new HttpError(503,'Private image storage is not configured');
 if(!env.CLOUDINARY_CLOUD_NAME||!env.CLOUDINARY_API_KEY||!env.CLOUDINARY_API_SECRET||!/^[a-z0-9_-]+$/i.test(env.CLOUDINARY_CLOUD_NAME))throw new HttpError(503,'Private Cloudinary uploads are not configured');
 return {
  assetFor:key=>'cloudinary:roomroute/pending/'+key.replace(/\.jpg$/,''),
  async put(bytes,key){
   imageInfo(bytes);
   const publicId='roomroute/pending/'+key.replace(/\.jpg$/,'');
   const params=await signed({public_id:publicId,type:'authenticated',timestamp:String(Math.floor(Date.now()/1000)),overwrite:'false',transformation:'q_85,f_jpg,fl_strip_profile'},env);
   const form=new FormData();for(const [k,v] of Object.entries(params))form.set(k,v);form.set('file',new Blob([bytes as BlobPart]),'upload');
   const r=await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,{method:'POST',body:form,signal:AbortSignal.timeout(30000)});
   const d=await r.json() as {public_id:string;secure_url:string;format:string;resource_type:string;type:string;width:number;height:number;bytes:number};
   if(!r.ok||d.type!=='authenticated'||d.resource_type!=='image'||d.public_id!==publicId||d.format!=='jpg'||!Number.isInteger(d.width)||!Number.isInteger(d.height)||!Number.isInteger(d.bytes)||d.width<=0||d.height<=0||d.bytes<=0||d.width>12000||d.height>12000||d.width*d.height>20000000||d.bytes>5242880)throw new HttpError(502,'Image provider could not confirm private normalized storage');
   return {asset:'cloudinary:'+publicId,mime:'image/jpeg',width:d.width,height:d.height,size:d.bytes};
  },
  async get(asset){
   if(!asset.startsWith('cloudinary:roomroute/pending/'))throw new HttpError(404,'Photo not found');
   const params=await signed({public_id:asset.slice(11),format:'jpg',type:'authenticated',timestamp:String(Math.floor(Date.now()/1000)),expires_at:String(Math.floor(Date.now()/1000)+60)},env);
   const r=await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/download?`+new URLSearchParams(params),{redirect:'follow',signal:AbortSignal.timeout(15000)});
   if(!r.ok||!r.headers.get('Content-Type')?.startsWith('image/'))throw new HttpError(502,'Private image delivery failed');return new Response(r.body,{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store'}});
  },
  async remove(asset){if(!asset.startsWith('cloudinary:'))return;const params=await signed({public_id:asset.slice(11),type:'authenticated',timestamp:String(Math.floor(Date.now()/1000)),invalidate:'true'},env);const r=await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/destroy`,{method:'POST',body:new URLSearchParams(params),signal:AbortSignal.timeout(10000)});if(!r.ok)throw new HttpError(502,'Private asset cleanup failed');}
 };
}

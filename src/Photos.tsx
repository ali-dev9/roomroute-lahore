import {useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {type Photo} from '../shared/model';
import {orderedPhotos,photoCaption} from '../shared/photos';
import {PhotoPlaceholder} from './components';

export function ListingPhoto({photos}:{photos:Photo[]}){
 const photo=orderedPhotos(photos)[0];const [failed,setFailed]=useState(false);
 if(!photo||failed)return null;
 return <figure className="listing-photo"><img src={photo.image_url} alt={photo.alt_text} loading="lazy" onError={()=>setFailed(true)}/><figcaption>{photoCaption(photo.image_origin||'unknown')}</figcaption></figure>;
}
export default function PhotoGallery({photos:input}:{photos:Photo[]}){
 const photos=orderedPhotos(input),[active,setActive]=useState(''),[failed,setFailed]=useState<string[]>([]);
 if(!photos.length)return <div className="property-gallery detail-gallery"><PhotoPlaceholder/></div>;
 const index=Math.max(0,photos.findIndex(p=>p.id===active)),photo=photos[index];
 const move=(offset:number)=>setActive(photos[(index+offset+photos.length)%photos.length].id);
 return <section className="property-gallery detail-gallery" aria-label="Property image gallery"><figure className="gallery-feature"><div className="gallery-main">{failed.includes(photo.id)?<PhotoPlaceholder/>:<img src={photo.image_url} alt={photo.alt_text} onError={()=>setFailed(all=>[...all,photo.id])}/>}{photos.length>1?<><button className="gallery-prev" aria-label="Previous photo" onClick={()=>move(-1)}><ChevronLeft/></button><button className="gallery-next" aria-label="Next photo" onClick={()=>move(1)}><ChevronRight/></button></>:null}</div><figcaption aria-live="polite">{photoCaption(photo.image_origin||'unknown')}</figcaption></figure><div className="gallery-all-thumbnails">{photos.map((p,i)=><button key={p.id} className={i===index?'active':''} aria-label={`View ${p.is_cover?'main photo':'additional photo '+i}`} aria-pressed={i===index} onClick={()=>setActive(p.id)}><img src={p.image_url} alt={p.alt_text} loading="lazy"/><span>{p.is_cover?'Main photo':`Photo ${i+1}`}{p.image_origin==='gemini_ai'?' · Illustration':''}</span></button>)}</div></section>;
}

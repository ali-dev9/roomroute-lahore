import type {Photo} from './model';
export const GEMINI_DISCLOSURE='Illustrative image generated using Google Gemini AI. It does not show the actual property.';
export type ImageOrigin='owner_supplied'|'gemini_ai'|'unknown';
export const photoCaption=(origin:ImageOrigin)=>origin==='gemini_ai'?GEMINI_DISCLOSURE:origin==='owner_supplied'?'Owner-supplied photograph. Publication review does not independently verify the property.':'Image source not confirmed. Do not treat this as a verified property photograph.';
export const photoAltText=(origin:ImageOrigin,category:string,propertyName:string)=>origin==='gemini_ai'?GEMINI_DISCLOSURE:origin==='owner_supplied'?`Owner supplied ${category.replaceAll('_',' ')} of ${propertyName}`:'Image source not confirmed';
export const orderedPhotos=(photos:Photo[])=>[...photos].sort((a,b)=>b.is_cover-a.is_cover||a.sort_order-b.sort_order||a.id.localeCompare(b.id));

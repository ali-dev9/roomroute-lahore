export class ApiError extends Error {constructor(message:string,public status:number,public details?:{path:string;message:string}[]){super(message);}}
export async function api<T>(path:string,options:RequestInit={}):Promise<T>{
 const response=await fetch('/api'+path,options);
 const data=await response.json().catch(()=>({error:'Backend returned an unreadable response'}));
 if(!response.ok)throw new ApiError(data.error||'Request failed',response.status,data.details);
 return data;
}
export const post=<T>(path:string,body:unknown,signal?:AbortSignal,headers:Record<string,string>={})=>api<T>(path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body),signal});
export interface Config {mode:string;readOnly:boolean;demoData:boolean;submissionsEnabled:boolean;uploadProvider:string;routeProvider:string;turnstileSiteKey:string|null;localAdminAvailable:boolean}

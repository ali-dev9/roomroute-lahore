export interface Env {
 DB:D1Database; ASSETS:Fetcher; LOCAL_UPLOADS?:R2Bucket;
 APP_ENV:string; APP_ORIGIN:string; PUBLIC_DEMO_DATA:string; SUBMISSIONS_ENABLED:string; UPLOAD_PROVIDER:string;
 LOCAL_TEST_IDENTITY?:string; LOCAL_IMAGE_TOKEN?:string; ORS_API_KEY?:string; CLOUDINARY_CLOUD_NAME?:string; CLOUDINARY_API_KEY?:string; CLOUDINARY_API_SECRET?:string;
 TURNSTILE_SECRET_KEY?:string; TURNSTILE_SITE_KEY?:string; TURNSTILE_HOSTNAME?:string;
 ADMIN_ISSUER?:string; ADMIN_AUDIENCE?:string; ADMIN_ALLOWLIST?:string; RATE_LIMIT_SALT?:string;
 TILE_ORIGIN?:string;
 PUBLIC_READ_ONLY?:string;
 ROUTING_ENABLED?:string; ORS_DAILY_LIMIT?:string; ORS_MINUTE_LIMIT?:string;
 PUBLIC_ONBOARDING_VERIFIED?:string;
 PUBLIC_RATE_LIMITER?:{limit(options:{key:string}):Promise<{success:boolean}>};
}
declare global {const __LOCAL_DEV__:boolean;}
export class HttpError extends Error {constructor(public status:number,message:string,public details?:unknown){super(message);}}
export const fail=(status:number,message:string):never=>{throw new HttpError(status,message);};
export const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});

// The small, documented Cloudflare API surface used by this application.
// These are type declarations only; Wrangler supplies the actual D1/R2 runtime.
// Kept local because runtime type generation itself starts workerd on this host.
interface D1Result<T=Record<string,unknown>> {results:T[];success:boolean;meta:{changes:number;[key:string]:unknown}}
interface D1PreparedStatement {bind(...values:unknown[]):D1PreparedStatement;first<T=Record<string,unknown>>(column?:string):Promise<T|null>;all<T=Record<string,unknown>>():Promise<D1Result<T>>;run<T=Record<string,unknown>>():Promise<D1Result<T>>}
interface D1Database {prepare(sql:string):D1PreparedStatement;batch<T=Record<string,unknown>>(statements:D1PreparedStatement[]):Promise<D1Result<T>[]>}
interface R2ObjectBody {body:ReadableStream<Uint8Array>}
interface R2Bucket {put(key:string,value:Uint8Array|ArrayBuffer|ReadableStream,options?:{httpMetadata?:{contentType?:string}}):Promise<unknown>;get(key:string):Promise<R2ObjectBody|null>;delete(key:string):Promise<void>}
interface Fetcher {fetch(request:Request):Promise<Response>}
interface ExportedHandler<E> {fetch(request:Request,env:E,ctx?:unknown):Response|Promise<Response>}

import {createServer} from 'node:http'
import {execFile} from 'node:child_process'
import {readFileSync,readdirSync} from 'node:fs'
import {isIP} from 'node:net'
import {db,origin,hosted,port,context} from './db.mjs'
import {current,account,fail,invitation,rate} from './auth.mjs'
import {push,drain} from './push.mjs'
import * as shop from './api/shop/route'
import * as media from './api/media/route'

if(process.argv.includes('--recuperar')){
 const row=db.prepare("SELECT id FROM accounts WHERE role='owner'").get()
 if(row&&origin)console.log('Abre en privado este enlace de un solo uso en 15 minutos.\n'+invitation(row.id,900000))
 else console.log('Falta configurar la tienda.')
 db.close()
 process.exit(0)
}
const types={woff2:'font/woff2',css:'text/css',js:'text/javascript',webp:'image/webp',png:'image/png',webmanifest:'application/manifest+json'}
const files=new Map()
for(const filename of readdirSync('web')){
 const mime=types[filename.split('.').pop()]
 if(typeof mime==='string')files.set('/'+filename,{mime,bytes:readFileSync('web/'+filename)})
}
function html(admin){
 return '<!doctype html><html lang="es-BO"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0a2460"><title>RDR Bolivia · '+(admin?'Administración':'Catálogo')+'</title><link rel="icon" href="/icon-192.png"><link rel="stylesheet" href="/app.css">'+(admin?'<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-180.png"><meta name="robots" content="noindex,nofollow">':'')+'</head><body><div id="app"></div><noscript>Activa JavaScript para abrir RDR.</noscript><script type="module" src="/app.js"></script></body></html>'
}
const api=new Map([['/api/auth',account],['/api/push',push],['/api/shop',r=>shop[r.method](r)],['/api/media',r=>media[r.method](r)]])
async function handle(r){
 const path=new URL(r.url,'http://rdr.invalid').pathname
 if(path==='/salud'&&r.method==='GET'){
   db.prepare('SELECT 1 FROM shops LIMIT 1').get()
   return Response.json({ok:true})
 }
 if(!origin)return fail('Configura el dominio HTTPS de la tienda y reinicia el servicio.',503)
 if(r.headers.host!==new URL(origin).host)return fail('Usa el dominio principal de RDR.',421)
 if(r.method==='GET'||r.method==='HEAD'){
   if(['/', '/admin','/admin/'].includes(path))return new Response(html(path!=='/'),{headers:{'content-type':'text/html;charset=utf-8'}})
   const file=files.get(path)
   if(file)return new Response(file.bytes,{headers:{'content-type':file.mime,'cache-control':/\.(webp|png|woff2)$/.test(path)?'public,max-age=86400':'no-cache'}})
 }else if(r.method!=='POST')return fail('Método inválido.',405)
 const handler=api.get(path)
 if(!handler||r.method==='HEAD')return fail('No encontrado.',404)
 const forwarded=(r.headers['x-real-ip']||'').trim()
 const ip=process.env.RAILWAY_ENVIRONMENT_ID&&isIP(forwarded)?forwarded:r.socket.remoteAddress
 const headers=new Headers()
 for(const name of ['content-type','cookie','x-rdr'])if(r.headers[name])headers.set(name,r.headers[name])
 headers.set('x-app-address',ip)
 let body
 if(r.method==='POST'){
   if(r.headers.origin!==origin||headers.get('x-rdr')!=='1')return fail('Origen no autorizado.',403)
   if(path!=='/api/media'&&!headers.get('content-type')?.startsWith('application/json'))return fail('Contenido inválido.',415)
   if(rate('post:'+ip,600,60000))return fail('Inténtalo de nuevo en un minuto.',429)
   const cap=path==='/api/media'?3145728:60000
   if(Number(r.headers['content-length'])>cap)return fail('Archivo demasiado grande.',413)
   let len=0
   const parts=[]
   for await(const part of r){len+=part.length;if(len>cap)return fail('Archivo demasiado grande.',413);parts.push(part)}
   body=Buffer.concat(parts);headers.set('content-length',String(len))
 }
 const req=new Request(origin+path+new URL(r.url,origin).search,{method:r.method,headers,body})
 return context.run({...current(req),ip},()=>handler(req))
}
const server=createServer({requestTimeout:30000,headersTimeout:15000},async(r,res)=>{
 res.setHeader('cache-control','no-store, private')
 res.setHeader('x-content-type-options','nosniff')
 res.setHeader('x-frame-options','DENY')
 res.setHeader('referrer-policy','no-referrer')
 res.setHeader('content-security-policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'")
 if(hosted)res.setHeader('strict-transport-security','max-age=15552000')
 try{
   let ret
   try{ret=await handle(r)}catch(e){
    if(e instanceof SyntaxError)ret=fail('Solicitud inválida.')
    else if(e.message==='overload')ret=fail('Vuelve a intentarlo en unos segundos.',429)
    else{console.error('Fallo de solicitud',e.name,e.code||'');ret=fail('Error de servicio. Inténtalo nuevamente.',500)}
   }
   res.statusCode=ret.status
   ret.headers.forEach((v,k)=>res.setHeader(k,v))
   res.end(r.method==='HEAD'?undefined:Buffer.from(await ret.arrayBuffer()))
 }catch{res.destroy()}
})
server.listen(port,hosted?'0.0.0.0':'127.0.0.1',()=>{
 console.log(origin?'Panel de RDR en '+origin+'/admin':'Asigna un dominio HTTPS al servicio.')
 if(!hosted&&process.platform==='win32'&&process.argv.includes('--abrir'))execFile('rundll32.exe',['url.dll,FileProtocolHandler',origin+'/admin'])
})
const timer=setInterval(()=>drain().catch(()=>console.error('No se pudo procesar la cola de avisos.')),2000)
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{clearInterval(timer);server.close(()=>process.exit(0))})

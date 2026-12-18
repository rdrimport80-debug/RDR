import { env } from '../../db.mjs'
import { access } from '../authz'
export const dynamic='force-dynamic'
export async function GET(req:Request){
  const id=new URL(req.url).searchParams.get('id')||''
  if(!/^[0-9a-f-]{36}$/.test(id)) return new Response(null,{status:400})
  const file=await env.BUCKET!.get(id)
  if(!file)return new Response(null,{status:404})
  return new Response(file.body as any,{headers:{'content-type':file.httpMetadata?.contentType||'image/webp','cache-control':'public,max-age=31536000,immutable','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox"}})
}
export async function POST(req:Request){
  const {user,admin}=await access()
  if(!user||!admin||req.headers.get('x-rdr')!=='1')return Response.json({error:'Inicia sesión para subir imágenes.'},{status:401})
  const type=req.headers.get('content-type')||''
  const size=Number(req.headers.get('content-length'))
  const bad=()=>Response.json({error:'Sube una imagen PNG, JPG o WebP de hasta 3 MB.'},{status:400})
  if(size>3145728||!['image/png','image/jpeg','image/webp'].includes(type))return bad()
  const bytes=await req.arrayBuffer()
  if(bytes.byteLength>3145728||bytes.byteLength<12)return bad()
  const b=new Uint8Array(bytes)
  const signature=String.fromCharCode(...b.subarray(0,12))
  if(!(type==='image/webp'&&signature.startsWith('RIFF')&&signature.slice(8)==='WEBP'||type==='image/jpeg'&&b[0]===255&&b[1]===216&&b[2]===255||type==='image/png'&&signature.startsWith('\x89PNG\r\n\x1a\n')))return bad()
  const db=env.DB!
  const count=await db.prepare('SELECT count(*) n FROM media WHERE owner=? AND created>?').bind(user.userId,Date.now()-3600000).first<number>('n')
  if(Number(count)>100)return Response.json({error:'Límite de imágenes alcanzado. Prueba en una hora.'},{status:429})
  const id=crypto.randomUUID()
  await env.BUCKET!.put(id,bytes,{httpMetadata:{contentType:type}})
  await db.prepare('INSERT INTO media (id,owner,created) VALUES (?,?,?)').bind(id,user.userId,Date.now()).run()
  return Response.json({url:'/api/media?id='+id})
}

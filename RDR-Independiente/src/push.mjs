import webpush from 'web-push'
import {context,db,origin,hosted,transaction} from './db.mjs'
import {ok,fail,denied,rate} from './auth.mjs'
import {ECDH} from 'node:crypto'

function keys(){
 const row=db.prepare("SELECT value FROM config WHERE name='push'").get()
 if(row)return JSON.parse(row.value)
 const pair=webpush.generateVAPIDKeys()
 db.prepare("INSERT INTO config VALUES('push',?)").run(JSON.stringify(pair))
 return pair
}
function normalized(sub){
 try{
   const {endpoint,keys:{auth,p256dh}}=sub
   if(typeof endpoint!=='string'||endpoint.length>2048)return
   const u=new URL(endpoint)
   if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.href!==endpoint)return
   if(!['fcm.googleapis.com','updates.push.services.mozilla.com','push.services.mozilla.com','web.push.apple.com'].includes(u.hostname)&&!u.hostname.endsWith('.push.apple.com')&&!u.hostname.endsWith('.notify.windows.com'))return
   if(!/^[A-Za-z0-9_-]{22}$/.test(auth)||!/^[A-Za-z0-9_-]{87}$/.test(p256dh))return
   ECDH.convertKey(Buffer.from(p256dh,'base64url'),'prime256v1')
   return {endpoint,keys:{auth,p256dh}}
 }catch{return}
}
async function deliver(record,orderId){
 const tag=orderId?'rdr-'+orderId.slice(0,12):'rdr-prueba'
 const payload=JSON.stringify({title:orderId?'RDR · Nuevo pedido':'RDR · Aviso de prueba',body:orderId?'Abre Pedidos para ver los detalles.':'Este dispositivo puede recibir avisos de la tienda.',tag})
 const {publicKey,privateKey}=keys()
 let result='Enviado'
 try{
   await webpush.sendNotification(JSON.parse(record.sub),payload,{vapidDetails:{publicKey,privateKey,subject:hosted?origin:'mailto:rdr@example.invalid'},TTL:3600,timeout:8000})
 }catch(e){
   if([404,410].includes(e.statusCode)){
     db.prepare('DELETE FROM devices WHERE endpoint=? AND sub=?').run(record.endpoint,record.sub)
     return true
   }
   result='Falló el envío'
 }
 db.prepare('UPDATE devices SET lastResult=? WHERE endpoint=? AND sub=?').run(result,record.endpoint,record.sub)
 return result==='Enviado'
}
let working=false
export async function drain(){
 if(working||!origin)return
 working=true
 try{
  db.prepare('DELETE FROM outbox WHERE EXISTS (SELECT 1 FROM orders WHERE id=outbox.orderId AND (created<? OR status=?))').run(Date.now()-3600000,'Cancelado')
  const rows=db.prepare('SELECT o.*,d.endpoint,d.sub FROM outbox o JOIN devices d ON d.endpoint=o.device WHERE o.next<=? ORDER BY o.next,o.id LIMIT 8').all(Date.now())
  await Promise.all(rows.map(async row=>{
   const done=await deliver(row,row.orderId)
   if(done||row.attempts>=7)db.prepare('DELETE FROM outbox WHERE id=? AND orderId=?').run(row.id,row.orderId)
   else db.prepare('UPDATE outbox SET next=?,attempts=attempts+1 WHERE id=? AND orderId=?').run(Date.now()+10000*(2**row.attempts),row.id,row.orderId)
  }))
 }finally{working=false}
}
export async function push(req){
 const {user}=context.getStore()
 if(!user)return denied()
 const id=user.userId
 const b=req.method==='POST'?await req.json():{action:'status'}
 const ep=String(b.endpoint||'')
 const find=()=>db.prepare('SELECT * FROM devices WHERE account=? AND endpoint=?').get(id,ep)
 if(b.action==='subscribe'){
   const sub=normalized(b.subscription)
   if(!sub||ep!==sub.endpoint)return fail('El servicio de avisos de este navegador no es compatible.')
   if(!find()&&db.prepare('SELECT count(*) AS n FROM devices WHERE account=?').get(id).n>=15)return fail('Retira un dispositivo antes de añadir otro.')
   transaction(()=>{
    db.prepare('DELETE FROM devices WHERE endpoint=? AND account<>?').run(ep,id)
    db.prepare('INSERT INTO devices(endpoint,account,sub,created) VALUES(?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET sub=excluded.sub').run(ep,id,JSON.stringify(sub),Date.now())
   })
 }else if(b.action==='unsubscribe')db.prepare('DELETE FROM devices WHERE endpoint=? AND account=?').run(ep,id)
 else if(b.action==='clear')db.prepare('DELETE FROM devices WHERE account=?').run(id)
 else if(b.action==='test'){
    const device=find()
    if(!device)return fail('Activa primero los avisos.')
    if(rate('push:'+id,8,60000))return fail('Espera un minuto.')
    if(!await deliver(device)||!find())return fail('No se pudo enviar la prueba. Vuelve a activar este dispositivo.')
 }else if(b.action!=='status')return fail('Acción inválida.')
 const device=find()
 return ok({key:keys().publicKey,active:!!device,last:device?.lastResult,count:db.prepare('SELECT count(*) AS n FROM devices WHERE account=?').get(id).n})
}

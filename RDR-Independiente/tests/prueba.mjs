import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {randomBytes,createECDH,randomUUID} from 'node:crypto'
import {readFileSync,rmSync,mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'rdr-test-'))
const socket=createServer().listen(0,'127.0.0.1')
await once(socket,'listening')
const port=socket.address().port
socket.close()
const url='http://127.0.0.1:'+port
const token=()=>randomBytes(24).toString('hex')
const env={PATH:process.env.PATH,SystemRoot:process.env.SystemRoot||'',PORT:String(port),RDR_DATA_DIR:dir}
let child,events=0
async function start(extra={}){
 child=spawn(process.execPath,['--import','./tests/transporte.mjs','server.mjs'],{env:{...env,...extra},stdio:['ignore','pipe','inherit']})
 child.stdout.on('data',chunk=>{events+=chunk.toString().split('PRUEBA-AVISO').length-1})
 for(let attempt=0;attempt<100;attempt++){
  if(child.exitCode!==null)throw Error('No se pudo iniciar el servidor')
  if(await fetch(url+'/salud').then(r=>r.ok).catch(()=>false))return
  await sleep(40)
 }
 throw Error('No respondió el servidor de prueba')
}
async function stop(){
 if(child?.exitCode===null&&!child.killed){child.kill('SIGTERM');await once(child,'exit')}
}
async function api(path,body,cookie='',overrides={}){
 const file=Buffer.isBuffer(body)
 const r=await fetch(url+'/api/'+path,{method:body?'POST':'GET',headers:{cookie,origin:url,'x-rdr':'1','content-type':file?'image/webp':'application/json',...overrides},body:file?body:JSON.stringify(body)})
 const data=await r.json()
 return {code:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],...data}
}
const auth=(b,c)=>api('auth',b,c),shop=(b,c)=>api('shop',b,c)
const check=(r,code=200)=>{assert.equal(r.code,code,r.error||'Respuesta incorrecta');return r}
const owner={email:'owner@example.invalid',password:token()},admin={email:'admin@example.invalid',password:token()}
const img=readFileSync('web/calc0.webp')
const getKey=()=>{const k=createECDH('prime256v1');return {p256dh:k.generateKeys().toString('base64url'),auth:randomBytes(16).toString('base64url')}}
try{
 await start()
 assert.equal((await auth()).setup,true)
 check(await api('auth',{action:'setup',...owner},'',{origin:'https://ejemplo.invalid'}),403)
 const session=check(await auth({action:'setup',...owner})).cookie
 assert.ok(session)
 check(await auth({action:'setup',...admin}),403)
 check(await auth({action:'login',email:owner.email,password:token()}),401)
 check(await shop({action:'orders'}),403)
 check(await shop({action:'product'}),403)
 check(await shop({action:'store'}),403)
 check(await api('media',img),401)
 check(await api('push'),401)
 const link=check(await auth({action:'invite',email:admin.email},session)).link
 const activate={action:'activate',token:link.split('=')[1],...admin}
 const second=check(await auth(activate)).cookie
 check(await auth(activate),403)
 check(await auth({action:'team'},second),403)
 check(await auth({action:'team'}),403)
 const secondId=(await auth({action:'team'},session)).people.find(a=>a.email===admin.email).id
 const conf=check(await shop(undefined,second))
 assert.equal(conf.admin,true)
 assert.equal(conf.owner,false)
 const media=check(await api('media',img,second)).url
 assert.ok(img.equals(Buffer.from(await (await fetch(url+media)).arrayBuffer())))
 check(await shop({action:'publish',online:true,revision:conf.store.revision},session),400)
 const data={...conf.store,managers:['70000001'],points:[{name:'Tienda',address:'Dirección de prueba',map:'',hours:''}],bank:'Banco de prueba',holder:'Solo pruebas',qr:media,phone:'70000000',fee:1900,localFee:1500}
 check(await shop({action:'store',data,revision:conf.store.revision},second))
 for(const [price,stock] of [[550000,200],[550001,5],[549999,5],[100,1]]){
  check(await shop({action:'product',data:{name:'Prueba '+price,description:'Temporal',price,stock,sku:'',visible:true,image:media,photos:[],category:'Otros'}},second))
 }
 const pre=await shop(undefined,session)
 assert.equal((await shop()).products.length,0)
 check(await shop({action:'publish',online:true,revision:pre.store.revision},session))
 const catalog=check(await shop())
 assert.equal(catalog.products.length,4)
 assert.equal(catalog.store.qr,'')
 assert.equal(catalog.store.managers,undefined)
 assert.equal(catalog.admin,false)
 const buyer={name:'Prueba',phone:'70000000',mode:'pickup',point:0,place:'',city:'La Paz',department:'La Paz',address:'',extra:''}
 function order(price=550000,opts={}){
  const item=catalog.products.find(x=>x.price===price)
  return {action:'checkout',items:[{id:item.id,qty:1,price}],buyer:{...buyer,...opts},version:catalog.store.revision,receipt:randomUUID()}
 }
 const local={mode:'local',address:'Calle de prueba',place:'Depósito'}
 check(await shop(order(549999,local)),400)
 check(await shop(order(550000,local)),400)
 const purchase=order(550001,local)
 const a=check(await shop(purchase)).orders[0]
 assert.equal(a.total,551501)
 assert.equal(a.paid,false)
 assert.equal(a.store.qr,media)
 assert.equal(a.store.managers,undefined)
 check(await shop(order(549999,{mode:'national',address:'Terminal'})),400)
 const duplicate=order(549999,{mode:'national',city:'Sucre',department:'Chuquisaca',address:'Terminal'})
 const receipts=await Promise.all(Array.from({length:10},()=>shop(duplicate)))
 assert.equal(new Set(receipts.map(r=>check(r).orders[0].id)).size,1)
 assert.equal(receipts[0].orders[0].total,551899)
 check(await shop({action:'report',id:a.id,receipt:purchase.receipt,note:'Ref. de prueba'}))
 const receipt=check(await shop({action:'receipts',keys:[purchase.receipt]})).orders[0]
 assert.equal(receipt.note,'Ref. de prueba')
 assert.equal(receipt.paid,false)
 assert.equal((await shop({action:'receipts',keys:[randomUUID()]})).orders.length,0)
 console.log('OK · Acceso, permisos, QR, regla de Bs 5.500, envío nacional y 10 reintentos de una misma compra.')
 const startTime=performance.now()
 for(let batch=0;batch<5;batch++){
   const orders=await Promise.all(Array.from({length:20},(_,i)=>shop(order(550000,{phone:String(71000000+batch*20+i)}))))
   orders.forEach(r=>check(r))
 }
 const elapsed=Math.round(performance.now()-startTime)
 assert.equal((await shop()).products.find(p=>p.price===550000).stock,100)
 const full=check(await shop({action:'orders'},second))
 const all=full.orders
 assert.ok(full.cursor>0)
 assert.equal(check(await shop({action:'orders',since:full.cursor},second)).orders.length,0)
 assert.equal(all.length,102)
 assert.equal(new Set(all.map(o=>o.id)).size,102)
 console.log('OK · 100 pedidos en 5 tandas de 20 simultáneos en localhost en '+elapsed+' ms, stock consistente.')
 const race=await Promise.all(Array.from({length:10},(_,i)=>shop(order(100,{phone:String(72000000+i)}))))
 assert.equal(race.filter(r=>r.code===200).length,1)
 assert.equal(race.filter(r=>r.code===409).length,9)
 const single=race.find(r=>r.code===200).orders[0]
 const cancel={action:'update',id:single.id,revision:single.revision,paid:false,status:'Cancelado'}
 check(await shop(cancel,second))
 check(await shop(cancel,second),409)
 const changed=check(await shop({action:'orders',since:full.cursor},second)).orders
 assert.equal(changed.length,1)
 assert.equal(changed[0].status,'Cancelado')
 assert.equal((await shop()).products.find(p=>p.price===100).stock,1)
 console.log('OK · 10 intentos por la última unidad, solo uno aceptado. Cancelación repone una unidad.')
 const ep='https://fcm.googleapis.com/fcm/send/prueba-'+token()
 const push=(body)=>api('push',{endpoint:ep,...body},second)
 check(await push({action:'subscribe',subscription:{endpoint:ep,keys:getKey()}}))
 check(await push({action:'test'}))
 assert.equal((await push({action:'status'})).active,true)
 const onceOnly=order()
 check(await shop(onceOnly))
 check(await shop(onceOnly))
 for(let i=0;i<60&&events<2;i++)await sleep(100)
 assert.equal(events,2)
 await stop()
 await start()
 const saved=check(await shop({action:'orders'},session)).orders
 assert.equal(saved.length,104)
 assert.equal((await shop()).products.find(x=>x.price===550000).stock,99)
 check(await auth({action:'revoke',id:secondId},session))
 check(await shop({action:'orders'},second),403)
 check(await push({action:'status'}),401)
 check(await auth({action:'logout'},session))
 check(await shop({action:'orders'},session),403)
 check(await auth({action:'login',...owner}))
 console.log('OK · 104 pedidos conservados después del reinicio. Aviso cifrado con transporte simulado, revocación y cierre de sesión.')
 await stop()
 const key=token()
 await start({RDR_HOSTED:'1',RDR_ORIGIN:'https://127.0.0.1:'+port,RDR_SETUP_KEY:key,RDR_DATA_DIR:join(dir,'hosted')})
 const postSetup=k=>api('auth',{action:'setup',...owner,key:k},'',{origin:'https://127.0.0.1:'+port})
 check(await postSetup('invalido'),403)
 assert.ok(check(await postSetup(key)).cookie.startsWith('__Host-rdr='))
 console.log('OK · El servidor configurado en modo público requiere clave para crear al propietario.')
}finally{await stop();rmSync(dir,{recursive:true,force:true})}

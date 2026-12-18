// Solo en las pruebas. La aplicación genera y cifra el mensaje completo sin enviarlo a Internet.
import https from 'node:https'
import {EventEmitter} from 'node:events'
import assert from 'node:assert/strict'
https.request=function(options,ready){
 assert.equal(options.hostname,'fcm.googleapis.com')
 assert.ok(options.headers.Authorization.toLowerCase().startsWith('vapid '))
 const req=new EventEmitter()
 let sent=false
 req.write=bytes=>{sent=true;assert.ok(bytes.length>100);assert.ok(!bytes.toString().includes('Nuevo pedido'))}
 req.end=()=>{
   assert.ok(sent)
   const res=new EventEmitter()
   res.statusCode=201;res.headers={}
   ready(res);res.emit('end')
   console.log('PRUEBA-AVISO')
 }
 return req
}

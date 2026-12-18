import {env,db} from '../../db.mjs'
import {z} from 'zod'
import {access,display,digest} from '../authz'
import {departments,statuses,cost,baseStore,feeFor,localAllowed,pickupLabel,checklist,type Order,type Product,type Store,type Line} from '../../models'
import {notify,ready} from './alerts'
export const dynamic='force-dynamic'
const uuid=z.string().uuid()
const str=(n:number,min=0)=>z.string().trim().max(n).min(min)
const phone=z.string().regex(/^[67]\d{7}$/)
const image=z.string().regex(/^\/api\/media\?id=[a-f0-9-]{36}$/)
const maybeImage=z.union([image,z.literal('')])
const link=z.string().trim().max(1000).url().refine(v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}})
const tariff=z.number().int().min(0).max(5000000).nullable()
const settingsSchema=z.object({
 title:str(65,2),subtitle:str(150),cover:maybeImage,
 phone:z.union([phone,z.literal('')]),
 phones:z.array(z.object({label:str(42,1),phone:str(8).regex(/^\d{7,8}$/),wa:z.boolean()})).max(12),
 networks:z.array(z.object({network:str(35,1),url:link})).max(12),
 points:z.array(z.object({name:str(70,2),address:str(180,3),map:z.union([link,z.literal('')]),hours:str(100)})).max(20),
 fee:tariff,localFee:tariff,bank:str(60),holder:str(85),qr:maybeImage,
 managers:z.array(phone).max(8),editors:z.array(z.string().trim().toLowerCase().email().max(254)).max(15)
})
const productSchema=z.object({name:str(85,2),description:str(1200),image,photos:z.array(image).max(5),price:z.number().int().min(1).max(100000000),category:str(42,1).refine(c=>c!=='Todos'),sku:str(42)})
const customer=z.object({name:str(80,2),phone,mode:z.enum(['pickup','national','local']),department:str(24),city:str(75),address:str(250),extra:str(300),point:z.number().int(),place:str(12)})
const checkout=z.object({receipt:uuid,buyer:customer,version:uuid,items:z.array(z.object({id:uuid,qty:z.number().int().min(1).max(9999),price:z.number().int()})).min(1).max(40)})
const json=(obj:unknown,status=200)=>Response.json(obj,{status,headers:{'cache-control':'no-store, private'}})
const error=(msg:string,status=400)=>json({error:msg},status)
const stale=()=>error('Hubo cambios. Actualiza los datos y vuelve a intentarlo.',409)
const denied=()=>error('Acceso reservado al equipo autorizado de RDR.',403)
const random=()=>crypto.randomUUID()
type Row=Record<string,any>
function product(r:Row):Product{return {...JSON.parse(r.info),shop:r.shop,id:r.id,stock:r.stock,revision:r.revision,visible:r.visible===1}}
function order(r:Row):Order{return {...JSON.parse(r.info),id:r.id,shop:r.shop,created:r.created,status:r.status,paid:!!r.paid,note:r.note,notice:r.notice,revision:r.revision}}
const stmt=(sql:string,...args:any[])=>env.DB!.prepare(sql).bind(...args)
const rows=async (sql:string,...args:any[])=>(await stmt(sql,...args).all<Row>()).results
const inventory=async(admin=false)=>(await rows('SELECT * FROM products WHERE shop=? AND visible>=? ORDER BY created DESC','rdr',admin?0:1)).map(product)
export async function GET(){
 const {user,settings,owner,admin}=await access()
 const closed=!admin&&!settings.online
 return json({store:closed?display(baseStore):display(settings,admin,owner),products:closed?[]:await inventory(admin),signed:!!user,admin,owner,automatic:admin&&ready()})
}
async function place(req:Request,input:z.infer<typeof checkout>){
 const {items,buyer}=input
 const receipt=await digest(input.receipt),id=await digest(receipt+':rdr')
 const prev=await stmt('SELECT * FROM orders WHERE id=?',id).first<Row>()
 if(prev)return json({orders:[order(prev)]})
 const {settings:s}=await access()
 if(!s.online)return error('RDR aún no está recibiendo pedidos.',409)
 if(!s.qr||!s.phone||input.version!==s.revision)return stale()
 const now=Date.now(),fingerprint=await digest((req.headers.get('x-app-address')||'local')+':'+buyer.phone)
 const n=await stmt('SELECT COUNT(*) n FROM orders WHERE fingerprint=? AND created>?',fingerprint,now-600000).first<number>('n')
 if(Number(n)>=12)return error('Demasiados pedidos recientes. Espera unos minutos.',429)
 const found=await rows('SELECT * FROM products WHERE shop=? AND visible=1 AND id IN ('+items.map(()=>'?').join(',')+')','rdr',...items.map(i=>i.id))
 if(found.length!==items.length)return stale()
 const lines:Line[]=[],ops:ReturnType<typeof stmt>[]=[]
 for(const r of found){
   const p=product(r),i=items.find(i=>i.id===p.id)!
   if(i.price!==p.price||i.qty>p.stock)return error('Revisa el precio y el stock de '+p.name+'.',409)
   lines.push({id:p.id,name:p.name,sku:p.sku,image:p.image,price:p.price,qty:i.qty})
   // Abort the entire batch through the stock constraint if the quote is stale.
   ops.push(stmt('UPDATE products SET stock=CASE WHEN revision=? AND visible=1 AND EXISTS(SELECT 1 FROM shops WHERE id=? AND revision=?) THEN stock-? ELSE -1 END,revision=? WHERE id=?',p.revision,'rdr',s.revision,i.qty,random(),p.id))
 }
 const subtotal=cost(lines)
 if(buyer.mode==='pickup'){
   const point=s.points[buyer.point]
   if(!point)return error('Elige un punto de recojo disponible.')
   Object.assign(buyer,{department:'La Paz',city:'La Paz',address:pickupLabel(point),place:''})
 }else if(buyer.mode==='national'){
   if(!departments.includes(buyer.department)||buyer.city.length<2||buyer.address.length<3)return error('Selecciona un departamento distinto de La Paz, la localidad y la agencia o dirección.')
   Object.assign(buyer,{point:-1,place:''})
 }else{
   if(!localAllowed(subtotal))return error('La entrega en La Paz requiere más de Bs 5.500 en mercadería.')
   if(buyer.department!=='La Paz'||buyer.city!=='La Paz'||!['Tienda','Depósito'].includes(buyer.place)||buyer.address.length<3)return error('Indica la dirección de tu tienda o depósito en la ciudad de La Paz.')
   buyer.point=-1
 }
 const shipping=feeFor(s,buyer.mode)
 const receiptStore={...baseStore,phone:s.phone,qr:s.qr,bank:s.bank,holder:s.holder}
 const info={store:display(receiptStore,false,false,true),items:lines,buyer,shipping,total:subtotal+(shipping??0)}
 const revision=random()
 ops.push(stmt('INSERT INTO orders (id,shop,receipt,info,created,status,revision,fingerprint) VALUES (?,?,?,?,?,?,?,?)',id,'rdr',receipt,JSON.stringify(info),now,statuses[0],revision,fingerprint))
 ops.push(stmt('INSERT INTO outbox(device,orderId,next) SELECT endpoint,?,? FROM devices',id,now))
 try{await env.DB!.batch(ops)}catch{
   const existing=await stmt('SELECT * FROM orders WHERE id=?',id).first<Row>()
   if(existing)return json({orders:[order(existing)]})
   return stale()
 }
 const o:Order={...info,id,shop:'rdr',created:now,status:statuses[0],paid:false,note:'',notice:'manual',revision}
 try{o.notice=await notify(s,o);await stmt('UPDATE orders SET notice=? WHERE id=?',o.notice,id).run()}catch{o.notice='failed'}
 return json({orders:[o]})
}
export async function POST(req:Request){
 if(req.headers.get('x-rdr')!=='1'||!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>60000)return denied()
 try{
    const body=await req.json() as Row
    const action=body.action
    if(action==='checkout')return await place(req,checkout.parse(body))
    if(action==='receipts'){
      const keys=z.array(uuid).max(40).parse(body.keys)
      if(!keys.length)return json({orders:[]})
      const hashes=keys.map(digest)
      return json({orders:(await rows('SELECT * FROM orders WHERE shop=? AND receipt IN ('+hashes.map(()=>'?').join(',')+') ORDER BY created DESC','rdr',...hashes)).map(order)})
    }
    if(action==='report'){
      const hash=await digest(uuid.parse(body.receipt))
      const note=str(90,1).parse(body.note)
      const result=await stmt("UPDATE orders SET note=?,revision=? WHERE id=? AND receipt=? AND paid=0 AND status!='Cancelado'",note,random(),str(64,64).parse(body.id),hash).run()
      return result.meta.changes?json({ok:true}):stale()
    }
    const {user,admin,owner,settings:s}=await access()
    if(!admin||!user)return denied()
    const id='rdr'
    const mediaOK=async (path:string)=>!!await stmt('SELECT id FROM media WHERE id=?',path.split('=')[1]).first()
    if(!s.revision&&owner){
      const rev=random()
      const init=await stmt('INSERT OR IGNORE INTO shops (id,owner,info,revision,created) VALUES (?,?,?,?,?)',id,user.userId,JSON.stringify(baseStore),rev,Date.now()).run()
      if(!init.meta.changes){
        if(action==='init')return json({ok:true})
        return stale()
      }
      s.revision=rev
    }
    if(action==='init')return json({ok:true})
    if(action==='store'||action==='publish'){
      if(body.revision!==s.revision)return stale()
      if(!owner&&body.data?.editors!==undefined)return denied()
      const patch=action==='store'?body.data:{}
      const info=settingsSchema.parse({...s,...patch,editors:owner?(patch.editors??s.editors):s.editors})
      if(info.qr&&(!info.bank||!info.holder||!await mediaOK(info.qr)))return error('Verifica el QR, el banco y el titular.')
      if(info.cover&&!await mediaOK(info.cover))return error('Verifica la imagen de portada.')
      if(info.phones.some(p=>p.wa&&!phone.safeParse(p.phone).success))return error('Los números de WhatsApp deben ser celulares de 8 dígitos.')
      const online=action==='publish'?z.boolean().parse(body.online):s.online
      if(online){
        if(!info.phone||!info.qr||!info.points.length)return error('Completa el WhatsApp, los puntos de recojo y el QR antes de activar la tienda.')
        if(action==='publish'&&!checklist({...s,...info},await inventory()).every(t=>t.ok))return error('Agrega un producto visible con stock antes de activar la tienda.')
      }
      const r=await stmt('UPDATE shops SET info=?,revision=? WHERE id=? AND revision=?',JSON.stringify({...info,online}),random(),id,s.revision).run()
      return r.meta.changes?json({ok:true}):stale()
    }
    if(action==='product'){
      const p=productSchema.parse(body.data),stock=z.number().int().min(0).max(9999999).parse(body.data.stock)
      const visible=z.boolean().parse(body.data.visible)?1:0
      for(const url of [p.image,...p.photos])if(!await mediaOK(url))return error('Elige una foto del producto.')
      const r=body.data.id?await stmt('UPDATE products SET info=?,stock=?,visible=?,revision=? WHERE id=? AND shop=? AND revision=? AND visible>=0',JSON.stringify(p),stock,visible,random(),uuid.parse(body.data.id),id,uuid.parse(body.data.revision)).run():
        await stmt('INSERT INTO products (id,shop,info,stock,visible,revision,created) VALUES (?,?,?,?,?,?,?)',random(),id,JSON.stringify(p),stock,visible,random(),Date.now()).run()
      return r.meta.changes?json({ok:true}):stale()
    }
    if(action==='remove'){
      const r=await stmt('UPDATE products SET visible=-1,revision=? WHERE shop=? AND id=? AND revision=?',random(),id,uuid.parse(body.id),uuid.parse(body.revision)).run()
      return r.meta.changes?json({ok:true}):stale()
    }
    if(action==='orders'){
      const since=z.number().int().min(0).safe().parse(body.since??0)
      const cursor=db.prepare('SELECT coalesce(max(seq),0) AS value FROM order_changes').get().value
      const reset=!since||since>cursor
      const list=reset?db.prepare('SELECT * FROM orders WHERE shop=? ORDER BY created DESC').all(id):db.prepare('SELECT o.* FROM order_changes c JOIN orders o ON c.orderId=o.id WHERE c.seq>? AND o.shop=? ORDER BY o.created DESC').all(since,id)
      return json({orders:list.map(row=>{const o=order(row);return {...o,store:{id:o.store.id,name:o.store.name}}}),cursor,reset})
    }
    if(action==='update'){
      const status=str(30).refine(v=>statuses.includes(v)).parse(body.status)
      const paid=z.boolean().parse(body.paid)
      const r=await stmt('SELECT * FROM orders WHERE shop=? AND id=?',id,str(64,64).parse(body.id)).first<Row>()
      if(!r||r.revision!==uuid.parse(body.revision)||r.status==='Cancelado')return stale()
      if(status==='Cancelado'&&(paid||r.paid))return error('Antes de cancelar, registra la devolución del pago.')
      const revision=random()
      const ops=[stmt('UPDATE orders SET status=?,paid=?,revision=? WHERE id=? AND revision=? AND shop=?',status,paid?1:0,revision,r.id,r.revision,id)]
      if(status==='Cancelado')for(const i of order(r).items){
        ops.push(stmt('UPDATE products SET stock=stock+?,revision=? WHERE id=? AND shop=? AND EXISTS(SELECT 1 FROM orders WHERE id=? AND revision=?)',i.qty,random(),i.id,id,r.id,revision))
      }
      const result=await env.DB!.batch(ops)
      return result[0].meta.changes?json({ok:true}):stale()
    }
    return error('Acción desconocida.')
  }catch(e){
    if(e instanceof z.ZodError)return error('Revisa los campos. Usa números locales sin prefijo, enlaces https completos y correos válidos.')
    return error('No se pudo guardar. Comprueba tu conexión y vuelve a intentarlo.',500)
  }
}

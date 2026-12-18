'use client'
import {useState} from 'react'
import {Download,MessageCircle} from 'lucide-react'
import {statuses,units,format,summary,short,destination,type Order} from './models'
import {Select,dateOf,OrderInfo} from './ui'
function exportOrders(orders:Order[]){
 const data=[['Pedido','Fecha','Cliente','Celular','Entrega','Notas','Productos','Unidades','Envío Bs','Total Bs','Estado','Pago','Referencia'],...orders.map(o=>[short(o),dateOf(o.created),o.buyer.name,o.buyer.phone,destination(o.buyer),o.buyer.extra,summary(o),units(o.items),o.shipping===null?'Por coordinar':o.shipping/100,o.total/100,o.status,o.paid?'Pagado':'Sin cobro',o.note])]
 const content=data.map(row=>row.map(val=>'"'+String(val).replace(/^[\s]*[=+@-]/,"'$&").replace(/"/g,'""')+'"').join(';')).join('\r\n')
 const url=URL.createObjectURL(new Blob(['\ufeff'+content],{type:'text/csv;charset=utf-8;'}))
 const a=document.createElement('a');a.href=url;a.download='Pedidos-RDR.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)
}
export function Preparation({orders}:{orders:Order[]}){
 const pending=orders.filter(o=>o.status==='Pendiente'||o.status==='En preparación')
 if(!pending.length)return null
 const amounts=new Map<string,{name:string;qty:number}>()
 for(const o of pending)for(const i of o.items){
   const prev=amounts.get(i.id)
   amounts.set(i.id,{name:i.name,qty:i.qty+(prev?.qty||0)})
 }
 return <details className="box preparation">
  <summary>Lista para preparar · {pending.reduce((n,o)=>n+units(o.items),0)} uds.</summary>
  <div className="stack smallGap divide"><small>Incluye pedidos pendientes y en preparación de esta selección. Revisa el pago de cada pedido antes de despachar.</small>
  {[...amounts].map(([id,i])=><div key={id} className="row apart"><span>{i.name}</span><strong>× {i.qty}</strong></div>)}</div>
 </details>
}
export function Summary({orders}:{orders:Order[]}){
 const valid=orders.filter(o=>o.status!=='Cancelado')
 const sum=(list:Order[])=>list.reduce((n,o)=>n+o.total,0)
 const per=new Map<string,{name:string;n:number;total:number}>()
 for(const o of valid)for(const i of o.items){
   const x=per.get(i.id)||{name:i.name,n:0,total:0};x.n+=i.qty;x.total+=i.price*i.qty;per.set(i.id,x)
 }
 return <div className="stack"><div className="row apart wrap"><h3>Resumen de ventas</h3><button className="btn outline compact" disabled={!orders.length} onClick={()=>exportOrders(orders)}><Download size={17}/> Exportar CSV</button></div>
  <div className="two stats">{[['Pedidos activos y entregados',valid.length],['Unidades pedidas',valid.reduce((n,o)=>n+units(o.items),0)],['Cobrado',format(sum(valid.filter(o=>o.paid)))],['Por cobrar',format(sum(valid.filter(o=>!o.paid)))]].map(([k,v])=><div key={k}><small>{k}</small><h2>{v}</h2></div>)}</div>
  <div className="row apart"><strong>Total registrado</strong><strong>{format(sum(valid))}</strong></div>
  <small className="muted">Incluye {format(valid.reduce((n,o)=>n+(o.shipping??0),0))} de envíos con tarifa. Se excluyen los fletes por coordinar y los pedidos cancelados.</small>
  <h3>Unidades por producto</h3>
  {[...per.values()].sort((a,b)=>b.n-a.n).map((p,i)=><div className="row apart" key={i}><span>{p.n} × {p.name}</span><b>{format(p.total)}</b></div>)}
  {!valid.length&&<p className="muted">Aquí verás el detalle de las ventas cuando entren pedidos.</p>}
 </div>
}
export function OrderRow({o,busy,update}:{o:Order;busy:boolean;update:(o:Order)=>void}){
 const [cancel,setCancel]=useState(false),[verify,setVerify]=useState(false)
 return <details className="box order"><summary><div className="row apart"><b>{short(o)} · {o.buyer.name}</b><b>{format(o.total)}</b></div>
  <div className="small muted">{dateOf(o.created)} · {units(o.items)} uds. · {o.buyer.mode==='pickup'?'Recojo':o.buyer.mode==='local'?'La Paz · '+o.buyer.place:o.buyer.department}</div>
  <div className="row wrap"><span className="tag">{o.status}</span>{o.status!=='Cancelado'&&<span className={'tag '+(o.paid?'':'amber')}>{o.paid?'Pagado':o.note?'Verificar pago':'Sin cobro'}</span>}<span className="link small push">Ver detalle</span></div></summary>
  <div className="stack divide"><OrderInfo o={o}/>
   {o.shop!=='demo'&&<><a className="link row" href={'https://wa.me/591'+o.buyer.phone} target="_blank" rel="noopener noreferrer"><MessageCircle size={17}/> {o.buyer.phone}</a>
   <small className="muted">Aviso por WhatsApp · {({accepted:'aceptado por WhatsApp',partial:'aceptado solo para algunos números',failed:'falló el aviso automático',manual:'manual'})[o.notice]}</small></>}
   {o.note&&<div className="hint">Referencia de pago · {o.note}</div>}
   {o.status!=='Cancelado'&&<>
    <label>Estado del pedido<Select disabled={busy} value={o.status} onChange={e=>update({...o,status:e.target.value})}>{statuses.slice(0,4).map(s=><option key={s}>{s}</option>)}</Select></label>
    {verify?<div className="stack smallGap"><p>{o.paid?'¿El pago fue devuelto o se registró por error?':'Confirma en tu banco que recibiste '+format(o.total)+' antes de marcarlo como pagado.'}</p>
    <div className="row"><button className="btn outline compact" onClick={()=>setVerify(false)}>Volver</button><button className="btn primary compact" disabled={busy} onClick={()=>{update({...o,paid:!o.paid});setVerify(false)}}>{o.paid?'Quitar cobro':'Confirmar cobro'}</button></div></div>:
    <button className="btn outline" onClick={()=>setVerify(true)}>{o.paid?'Revertir cobro':'Marcar como pagado'}</button>}
    {!o.paid&&(cancel?<div className="stack smallGap"><p>El pedido se cancelará y las unidades volverán al inventario.</p><div className="row"><button className="btn outline compact" onClick={()=>setCancel(false)}>Volver</button><button className="btn danger compact" disabled={busy} onClick={()=>update({...o,status:'Cancelado'})}>Confirmar cancelación</button></div></div>:<button className="link red" onClick={()=>setCancel(true)}>Cancelar pedido</button>)}
   </>}
  </div>
 </details>
}

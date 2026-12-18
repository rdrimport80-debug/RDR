'use client'
import {useState,type FormEvent} from 'react'
import {Truck,MapPin,Store as Shop,QrCode,MessageCircle,Phone,Globe,Warehouse} from 'lucide-react'
import {type Method,type Store,type Customer,type Line,format,feeFor,feeLabel,departments,localAllowed,cost,pickupLabel,units} from './models'
import {Select,Spinner,ErrorMsg,field} from './ui'
export function Locations({s}:{s:Store}){
 return <div className="stack smallGap">{s.points.map((p,i)=><div key={i} className="box stack smallGap">
  <b className="row"><MapPin size={17}/>{p.name}</b><span>{p.address}</span>{p.hours&&<span className="muted">{p.hours}</span>}
  {p.map&&<a target="_blank" rel="noopener noreferrer" className="link" href={p.map}>Ver ubicación en el mapa</a>}
 </div>)}{!s.points.length&&<p className="muted">Aún no hay puntos de recojo registrados.</p>}</div>
}
export function Contact({s}:{s:Store}){
 return <div className="stack"><h3>Atención al cliente</h3>{s.phone&&<a className="btn primary" target="_blank" rel="noopener noreferrer" href={'https://wa.me/591'+s.phone}><MessageCircle size={19}/>WhatsApp de ventas · {s.phone}</a>}
 {s.phones.map((p,i)=><div className="box row apart wrap" key={i}><b>{p.label}</b><a className="link row" href={'tel:+591'+p.phone}><Phone size={17}/>{p.phone}</a>{p.wa&&<a href={'https://wa.me/591'+p.phone} className="link" rel="noopener noreferrer" target="_blank">WhatsApp</a>}</div>)}
 {!!s.networks.length&&<><h3>Redes sociales</h3><div className="row wrap">{s.networks.map((p,i)=><a className="btn outline compact" key={i} rel="noopener noreferrer" target="_blank" href={p.url}><Globe size={16}/>{p.network}</a>)}</div></>}
 <h3>Puntos de recojo</h3><Locations s={s}/></div>
}
export function DeliveryInfo({s}:{s:Store}){
 return <div className="stack"><h3 className="row"><Shop size={21}/>Recojo sin costo</h3>
 <p>Elige un punto de recojo para cualquier monto de compra.</p><Locations s={s}/>
 <h3 className="row"><Truck size={21}/>Envío nacional</h3>
 <p>Enviamos a los otros ocho departamentos de Bolivia sin mínimo de compra. Indica tu ciudad y la dirección o agencia de transporte al finalizar el pedido.</p>
 <small className="muted">Flete nacional · {feeLabel(s.fee)}</small>
 <h3 className="row"><Warehouse size={21}/>Entrega en la ciudad de La Paz</h3><p>Si el valor de la mercadería supera <b>Bs 5.500</b>, puedes pedir que la llevemos a tu tienda o depósito en La Paz. El flete no cuenta para alcanzar ese monto.</p>
 <small className="muted">Entrega local · {feeLabel(s.localFee)}</small>
 <h3 className="row"><QrCode size={21}/>Pago por QR</h3><p>Al confirmar la compra aparecerán el importe y el QR de RDR. Comprueba el titular antes de pagar y registra tu referencia bancaria.</p></div>
}
export function Checkout({s,lines,preview,submit,busy,error,back}:{s:Store;lines:Line[];preview:boolean;submit:(b:Customer)=>void;busy:boolean;error:string;back:()=>void}){
 const [mode,setMode]=useState<Method>(s.points.length?'pickup':'national')
 const [point,setPoint]=useState(0)
 const subtotal=cost(lines),canLocal=localAllowed(subtotal),fee=feeFor(s,mode)
 if(!lines.length)return <div className="panelBody stack"><p>Los productos ya no están disponibles.</p><button className="btn primary" onClick={back}>Revisar carrito</button></div>
 function checkout(e:FormEvent<HTMLFormElement>){
   e.preventDefault()
   const d=new FormData(e.currentTarget)
   const isLocal=mode==='local'
   submit({name:field(d,'name'),phone:field(d,'phone'),mode,point:mode==='pickup'?point:-1,department:mode==='national'?field(d,'department'):'La Paz',city:mode==='national'?field(d,'city'):'La Paz',address:mode==='pickup'?pickupLabel(s.points[point]):field(d,'address'),place:isLocal?field(d,'place'):'',extra:field(d,'extra')})
 }
 return <form className="panelBody stack form" onSubmit={checkout}>
  {preview&&<div className="hint">Vista previa. Usa datos de prueba. Esta compra no se cobrará ni se enviará.</div>}
  <label>Nombre completo<input name="name" required minLength={2} maxLength={80} autoComplete={preview?'off':'name'} defaultValue={preview?'Cliente de prueba':''} placeholder="Nombre y apellido"/></label>
  <label>WhatsApp (+591)<input name="phone" type="tel" required pattern="[67][0-9]{7}" title="Escribe un celular de 8 dígitos" placeholder="7XXXXXXX" defaultValue={preview?'70000000':''}/></label>
  <h3>¿Cómo quieres recibir tu pedido?</h3>
  <div className="deliveryModes stack smallGap">{([['pickup','Recojo en punto autorizado',MapPin],['national','Envío a otro departamento',Truck],['local','Tienda o depósito en La Paz',Warehouse]] as const).map(([id,title,Icon])=>
    <button type="button" key={id} className={'deliveryOpt row '+(mode===id?'chosen':'')} aria-pressed={mode===id} disabled={id==='local'&&!canLocal||id==='pickup'&&!s.points.length} onClick={()=>setMode(id)}><Icon size={20}/><span className="grow">{title}<small>{id==='local'&&!canLocal?'Solo para mercadería de más de Bs 5.500':id==='pickup'&&!s.points.length?'Sin puntos registrados':feeLabel(feeFor(s,id))}</small></span><i/></button>
  )}</div>
  {mode==='pickup'?<div className="stack smallGap">
    <label>Punto de recojo<Select value={point} onChange={e=>setPoint(Number(e.target.value))}>{s.points.map((p,i)=><option value={i} key={i}>{p.name}</option>)}</Select></label>
    {!!s.points[point]&&<Locations s={{...s,points:[s.points[point]]}}/>}
  </div>:mode==='national'?<div className="stack" key="national">
    <label>Departamento<Select name="department" defaultValue="" required><option value="" disabled>Selecciona tu departamento</option>{departments.map(d=><option key={d}>{d}</option>)}</Select></label>
    <label>Ciudad o localidad<input name="city" maxLength={75} minLength={2} required/></label>
    <label>Dirección o agencia de transporte<input name="address" maxLength={250} minLength={3} required placeholder="Zona, calle, número o agencia"/></label>
  </div>:<div className="stack" key="local"><label>Lugar de entrega en la ciudad de La Paz<Select name="place"><option>Tienda</option><option>Depósito</option></Select></label>
   <label>Dirección del negocio<input name="address" minLength={3} maxLength={250} required placeholder="Zona, calle, número y referencia"/></label></div>}
  <label>Notas del pedido (opcional)<textarea rows={2} maxLength={300} name="extra" placeholder="Referencias, colores o detalles adicionales"/></label>
  <div className="stack divide smallGap">
   <div className="row apart"><span>Mercadería · {units(lines)} uds.</span><b>{format(subtotal)}</b></div>
   <div className="row apart"><span>{mode==='pickup'?'Recojo':'Flete'}</span><span>{feeLabel(fee)}</span></div>
   {fee===null&&<small className="muted">Coordina el flete con RDR. Este pago cubre solo la mercadería.</small>}
   <div className="row apart total"><b>Total a pagar por QR</b><b>{format(subtotal+(fee||0))}</b></div>
  </div>
  <ErrorMsg error={error}/>
  <button disabled={busy||mode==='local'&&!canLocal||mode==='pickup'&&!s.points[point]} className="btn primary">{busy?<Spinner/>:preview?'Simular pedido':'Confirmar pedido y ver QR'}</button>
  <button type="button" className="link" disabled={busy} onClick={back}>Volver al carrito</button>
 </form>
}

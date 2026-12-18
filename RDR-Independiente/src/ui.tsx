'use client'
import {useEffect,useRef,useState,type ReactNode} from 'react'
import {X,ChevronDown,Minus,Plus,Trash2,ImagePlus,Check,MessageCircle} from 'lucide-react'
import {short,summary,destination,format,feeLabel, type Order} from './models'
export async function api(data?:any) {
  const r=await fetch('/api/shop',data?{method:'POST',headers:{'Content-Type':'application/json','X-RDR':'1'},body:JSON.stringify(data)}:{cache:'no-store'})
  if(!r.headers.get('content-type')?.includes('json'))throw Error('No se pudo abrir la tienda. Inténtalo de nuevo.')
  const v:any=await r.json()
  if(r.status===403&&location.pathname.startsWith('/admin'))location.reload()
  if(!r.ok)throw Error(v.error||'No se pudo completar la operación.')
  return v
}
export function read<T>(key:string,fallback:T):T{try{return JSON.parse(localStorage.getItem('rdr.'+key)||'null')??fallback}catch{return fallback}}
export function save(key:string,val:any){try{localStorage.setItem('rdr.'+key,JSON.stringify(val))}catch{}}
export function Modal({title,children,close,wide=false,drawer=false}:{title:string;children:ReactNode;close:()=>void;wide?:boolean;drawer?:boolean}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const prev=document.body.style.overflow
    document.body.style.overflow='hidden'
    const d=ref.current!
    d.showModal()
    return ()=>{d.close();document.body.style.overflow=prev}
  },[])
  return <dialog className={drawer?'drawer':wide?'wide':''} ref={ref} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}} aria-label={title}>
    <section className="paper"><div className="panelTitle row apart"><h2>{title}</h2><button className="iconBtn" aria-label="Cerrar" onClick={close}><X/></button></div>
    {children}</section></dialog>
}
export function Select(p:React.SelectHTMLAttributes<HTMLSelectElement>){return <span className="select"><select {...p}/><ChevronDown size={17}/></span>}
export function Quantity({n,set,max=9999,remove=false}:{n:number;set:(n:number)=>void;max?:number;remove?:boolean}){return <div className="qty row">
  <button type="button" aria-label={n===1&&remove?'Quitar':'Restar'} disabled={n<=1&&!remove} onClick={()=>set(n-1)}>{n===1&&remove?<Trash2 size={16}/>:<Minus size={17}/>}</button>
  <input aria-label="Cantidad" key={n} inputMode="numeric" type="text" defaultValue={n} onFocus={e=>e.target.select()} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}}} onBlur={e=>{const v=Number(e.currentTarget.value);const valid=Number.isInteger(v)&&v>0?Math.min(v,max,9999):n;e.currentTarget.value=String(valid);if(valid!==n&&valid>0)set(valid)}}/><button type="button" aria-label="Sumar" disabled={n>=Math.min(max,9999)} onClick={()=>set(n+1)}><Plus size={17}/></button>
</div>}
export function Empty({icon,heading,children}:{icon:ReactNode;heading:string;children?:ReactNode}){return <div className="empty"><div>{icon}</div><h3>{heading}</h3>{children}</div>}
export function ErrorMsg({error}:{error:string}){return error?<div role="alert" className="error">{error}</div>:null}
export function Spinner(){return <span aria-label="Cargando" className="spinner"/>}
export const cents=(v:FormDataEntryValue|null)=>Math.round(Number(v)*100)
export const field=(d:FormData,name:string)=>String(d.get(name)||'').trim()
export function MediaPicker({value,set,qr=false,busy,label}:{label?:string;value:string;set:(x:string)=>void;qr?:boolean;busy:(x:boolean)=>void}){
 const [wait,setWait]=useState(false),[err,setErr]=useState('')
 async function upload(f:File){
   setWait(true);busy(true);setErr('')
   try{
     if(f.size>16000000)throw Error('Elige una foto de menos de 16 MB.')
     const bitmap=await createImageBitmap(f)
     const ratio=Math.min(1,1500/Math.max(bitmap.width,bitmap.height))
     const c=document.createElement('canvas')
     c.width=Math.round(bitmap.width*ratio);c.height=Math.round(bitmap.height*ratio)
     const ctx=c.getContext('2d')!
     ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bitmap,0,0,c.width,c.height);bitmap.close()
     const blob=await new Promise<Blob|null>(res=>c.toBlob(res,qr?'image/png':'image/webp',0.92))
     if(!blob)throw Error('No se pudo procesar la imagen.')
     const r=await fetch('/api/media',{method:'POST',headers:{'X-RDR':'1','Content-Type':blob.type},body:blob})
     const data:any=await r.json()
     if(!r.ok)throw Error(data.error)
     set(data.url)
   }catch(e){setErr((e as Error).message||'No se pudo cargar la imagen.')}finally{busy(false);setWait(false)}
 }
 return <div><label className="upload">{value?<img alt={qr?'QR bancario':'Producto'} src={value}/>:<ImagePlus/>}{wait?'Subiendo…':value?'Cambiar imagen':qr?'Subir imagen del QR':label||'Subir foto del producto'}
   <input disabled={wait} type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];if(f)upload(f);e.target.value=''}}/></label>
   {value&&<button className="link small" type="button" onClick={()=>set('')}>Quitar imagen</button>}
   <ErrorMsg error={err}/></div>
}
export const dateOf=(t:number)=>new Date(t).toLocaleString('es-BO',{timeZone:'America/La_Paz',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
export function OrderInfo({o}:{o:Order}){return <div className="stack smallGap">
  {o.items.map(i=><div className="row apart" key={i.id}><span>{i.qty} × {i.name} {i.sku&&<small className="muted">· {i.sku}</small>}</span><strong>{format(i.price*i.qty)}</strong></div>)}
  {o.buyer.mode!=='pickup'&&<div className="row apart"><span>Envío</span><span>{feeLabel(o.shipping)}</span></div>}
  <div className="muted small">{destination(o.buyer)}</div>
  {o.buyer.extra&&<div className="small">Nota del cliente · {o.buyer.extra}</div>}
</div>}
export function Payment({o,onReport}:{o:Order;onReport:(s:string)=>Promise<void>}){
 const [err,setErr]=useState(''),[busy,setBusy]=useState(false)
 const s=o.store, demo=o.shop==='demo'
 const message='Hola, hice el pedido '+short(o)+' en '+s.name+'. '+summary(o)+'. Total '+format(o.total)+(o.shipping===null?' más envío por coordinar':'')+'. '+destination(o.buyer)+'. '+(o.note?'Referencia de pago: '+o.note+'. ':'')+'¿Me confirman la recepción?'
 return <section className="stack box">
  <div><div className="row apart"><b>{s.name}</b><span className="small muted">{short(o)}</span></div><p className="small muted">{dateOf(o.created)} · {o.status}</p></div>
  <OrderInfo o={o}/>
  <div className="row apart total"><b>{o.shipping===null?'Total sin envío':'Total'}</b><b>{format(o.total)}</b></div>
  {o.status==='Cancelado'?<div className="hint">Este pedido está cancelado.</div>:o.paid?<div className="hint row"><Check size={18}/> Pago confirmado por la tienda</div>:demo?<div className="hint">Prueba de entrega. No se registró una venta ni se descontó inventario. Los clientes verán aquí el QR configurado al activar la tienda.</div>:<>
    {s.qr?<div className="pay"><h3>Paga con QR</h3><img src={s.qr} alt={'QR de '+s.holder}/><b>{s.bank} · {s.holder}</b>
    <p className="muted small">Verifica el titular y coloca el importe de {format(o.total)} en tu app bancaria.</p><a className="link" href={s.qr} download={'QR-'+s.name}>Descargar QR</a></div>:<div className="hint">La tienda aún no cargó su QR. Coordina el pago por WhatsApp.</div>}
    {o.note?<div className="hint">Referencia {o.note} · Pendiente de verificación por la tienda</div>:<form className="stack smallGap" onSubmit={async e=>{e.preventDefault();const value=field(new FormData(e.currentTarget),'ref');setBusy(true);try{await onReport(value)}catch(e){setErr((e as Error).message)}finally{setBusy(false)}}}>
      <label>Si ya pagaste, anota tu referencia<input name="ref" placeholder="Número de operación" required maxLength={90}/></label>
      <button className="btn outline" disabled={busy}>Informar pago</button><ErrorMsg error={err}/>
    </form>}
  </>}
  {!demo&&o.status!=='Cancelado'&&<><a className="btn primary" href={'https://wa.me/591'+s.phone+'?text='+encodeURIComponent(message)} target="_blank" rel="noopener noreferrer"><MessageCircle size={19}/> {o.notice==='accepted'?'Contactar por WhatsApp':'Avisar por WhatsApp'}</a>
  <small className="muted">{o.notice==='accepted'?'WhatsApp aceptó el aviso automático.':'Abre WhatsApp y pulsa enviar para avisar a la tienda.'}</small></>}
 </section>
}

export function Logo(){return <span className="logoCrop"><img src="/rdr-logo.webp" alt="RDR Bolivia"/></span>}

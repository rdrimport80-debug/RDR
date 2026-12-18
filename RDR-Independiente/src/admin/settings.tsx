'use client'
import {useState,type FormEvent} from 'react'
import {Check,Plus,Trash2,ImagePlus,QrCode,MapPin,Globe} from 'lucide-react'
import {type Store,type Product,type Snapshot,checklist,categories} from '../models'
import {ErrorMsg,MediaPicker,Select,Spinner,Modal,cents,field} from '../ui'
type Action=(body:any,msg?:string)=>Promise<boolean>
type Props={data:Snapshot;section:string;act:Action;busy:boolean;go:(name:string)=>void}
function Remove({onClick}:{onClick:()=>void}){return <button type="button" className="iconBtn red" onClick={onClick} aria-label="Quitar"><Trash2 size={17}/></button>}
function More({name,click}:{name:string;click:()=>void}){return <button className="btn outline compact more" type="button" onClick={click}><Plus size={17}/>{name}</button>}
function Fee({label,value,onChange}:{label:string;value:number|null;onChange:(v:number|null)=>void}){
 return <label>{label}<input type="number" step=".01" min="0" max="50000" defaultValue={value===null?'':value/100} onChange={e=>onChange(e.target.value===''?null:Math.round(Number(e.target.value)*100))} placeholder="Por coordinar"/></label>
}
export function Settings({data,section,act,busy,go}:Props){
 const [s,set]=useState(data.store),[upload,setUpload]=useState(false)
 const patch=(v:Partial<Store>)=>set(cur=>({...cur,...v}))
 const [confirm,setConfirm]=useState(false),[copied,setCopied]=useState(false)
 const [managers,setManagers]=useState(s.managers?.join(', ')||'')
 const checklistItems=checklist(s,data.products)
 const isPublish=section==='publish'
 async function submit(e:FormEvent){
   e.preventDefault()
   if(isPublish){setConfirm(true);return}
   const d:Partial<Store>={...s,managers:[...new Set(managers.split(/[\s,;]+/).filter(Boolean))]}
   delete d.editors
   await act({action:'store',revision:s.revision,data:d},'Cambios guardados')
 }
 return <form onSubmit={submit} className="stack form setup">
 {section==='brand'&&<>
  <section className="surface stack">
   <h3>Portada del catálogo</h3>
   <label>Título<input required minLength={2} maxLength={65} value={s.title} onChange={e=>patch({title:e.target.value})}/></label>
   <label>Mensaje de bienvenida<textarea rows={2} maxLength={150} value={s.subtitle} onChange={e=>patch({subtitle:e.target.value})}/></label>
   <div className="brandPreview"><img src={s.cover||'/rdr-cover.webp'} alt="Portada"/><div><h2>{s.title}</h2><p>{s.subtitle}</p></div></div>
   <MediaPicker label="Cambiar imagen de portada" busy={setUpload} set={cover=>patch({cover})} value={s.cover}/>
   <small className="muted">Elige una imagen horizontal con el producto a la derecha. Al quitarla se usa la portada azul de RDR.</small>
  </section>
 </>}
 {section==='payment'&&<section className="surface stack">
   <h3 className="row"><QrCode size={22}/>Pago mediante QR</h3>
   <p className="muted">Sube el QR de cobro sin monto fijo que te da el banco. El cliente verá el titular y el importe exacto de su pedido.</p>
   <MediaPicker qr busy={setUpload} set={qr=>patch({qr})} value={s.qr}/>
   <div className="two"><label>Banco<input required={!!s.qr} value={s.bank} onChange={e=>patch({bank:e.target.value})} maxLength={60} placeholder="Nombre del banco"/></label><label>Titular de la cuenta<input required={!!s.qr} value={s.holder} onChange={e=>patch({holder:e.target.value})} maxLength={85} placeholder="Como figura en el QR"/></label></div>
   <div className="hint">Comprueba el QR con tu app bancaria antes de activar la tienda. Si vence, reemplázalo aquí. Para confirmar cada cobro, revisa el abono en el banco y luego marca el pedido como pagado.</div>
 </section>}
 {section==='delivery'&&<>
  <section className="surface stack">
    <div><h3>Puntos de recojo</h3><p className="muted">Los clientes pueden elegir cualquiera de estos puntos sin mínimo de compra.</p></div>
    {s.points.map((p,i)=>{
     const change=(v:Partial<typeof p>)=>patch({points:s.points.map((x,j)=>i===j?{...p,...v}:x)})
     return <div className="stack box" key={i}><div className="row apart"><b className="row"><MapPin size={19}/>{p.name||'Nuevo punto de recojo'}</b><Remove onClick={()=>patch({points:s.points.filter((_,j)=>j!==i)})}/></div>
     <div className="two"><label>Nombre<input required minLength={2} maxLength={70} value={p.name} onChange={e=>change({name:e.target.value})} placeholder="Ej. Tienda central"/></label><label>Horario<input maxLength={100} value={p.hours} onChange={e=>change({hours:e.target.value})} placeholder="Días y horas de atención"/></label></div>
     <label>Dirección completa<input required minLength={3} maxLength={180} value={p.address} onChange={e=>change({address:e.target.value})} placeholder="Ciudad, zona, calle y número"/></label>
     <label>Enlace al mapa (opcional)<input type="url" pattern="https://.+" maxLength={1000} placeholder="https://maps.app.goo.gl/…" value={p.map} onChange={e=>change({map:e.target.value})}/></label></div>
    })}
    {s.points.length<20&&<More name="Añadir punto de recojo" click={()=>patch({points:[...s.points,{name:'',address:'',hours:'',map:''}]})}/>}
  </section>
  <section className="surface stack">
    <h3>Envíos y tarifas</h3>
    <p>La entrega a tienda o depósito de la ciudad de La Paz se habilita al superar <b>Bs 5.500</b> en mercadería. El recojo y el envío a los otros ocho departamentos están disponibles para cualquier monto.</p>
    <div className="two"><Fee label="Envío nacional (Bs)" value={s.fee} onChange={fee=>patch({fee})}/><Fee label="Entrega en La Paz (Bs)" value={s.localFee} onChange={localFee=>patch({localFee})}/></div>
    <small className="muted">Deja el campo vacío para coordinar el flete por separado. Escribe 0 si el envío es gratuito o indica una tarifa fija por pedido.</small>
  </section>
 </>}
 {section==='contact'&&<>
  <section className="surface stack">
   <h3>Teléfonos públicos</h3>
   <label>WhatsApp de ventas (+591)<input type="tel" pattern="[67][0-9]{7}" title="Celular de ocho dígitos, sin +591" maxLength={8} value={s.phone} placeholder="Celular de 8 dígitos" onChange={e=>patch({phone:e.target.value})}/></label>
   {s.phones.map((p,i)=>{
     const change=(v:Partial<typeof p>)=>patch({phones:s.phones.map((x,j)=>i===j?{...p,...v}:x)})
     return <div className="box stack" key={i}><div className="two"><label>Área o sucursal<input required value={p.label} maxLength={42} onChange={e=>change({label:e.target.value})} placeholder="Ej. Despachos"/></label><label>Número (+591)<input type="tel" required pattern={p.wa?'[67][0-9]{7}':'[0-9]{7,8}'} value={p.phone} maxLength={8} onChange={e=>change({phone:e.target.value})}/></label></div>
     <div className="row apart"><label className="row check"><input type="checkbox" checked={p.wa} onChange={e=>change({wa:e.target.checked})}/>Tiene WhatsApp</label><Remove onClick={()=>patch({phones:s.phones.filter((_,j)=>i!==j)})}/></div></div>
   })}
   {s.phones.length<12&&<More name="Añadir teléfono" click={()=>patch({phones:[...s.phones,{label:'',phone:'',wa:true}]})}/>}
  </section>
  <section className="surface stack"><h3>Redes sociales</h3>
   {s.networks.map((p,i)=>{
     const change=(v:Partial<typeof p>)=>patch({networks:s.networks.map((x,j)=>i===j?{...p,...v}:x)})
     return <div key={i} className="networkRow"><label>Red social<Select value={p.network} onChange={e=>change({network:e.target.value})}>{['Facebook','Instagram','TikTok','YouTube','WhatsApp','Telegram','Sitio web','Otra red'].map(n=><option key={n}>{n}</option>)}</Select></label>
     <label>Enlace al perfil<input required type="url" pattern="https://.+" maxLength={1000} placeholder="https://…" value={p.url} onChange={e=>change({url:e.target.value})}/></label>
     <Remove onClick={()=>patch({networks:s.networks.filter((_,j)=>i!==j)})}/></div>
   })}
   {s.networks.length<12&&<More name="Añadir red social" click={()=>patch({networks:[...s.networks,{network:'Facebook',url:''}]})}/>}
  </section>
  <section className="surface stack">
    <h3>Avisos privados de pedidos</h3>
    <label>Celulares de los responsables<input type="text" value={managers} onChange={e=>setManagers(e.target.value)} placeholder="Números de 8 dígitos separados por comas"/></label>
    <small className="muted">Hasta 8 responsables que aceptaron recibir avisos. Estos números no se muestran al cliente.</small>
    <div className="hint">{data.automatic?'Solo los destinos autorizados en la integración recibirán avisos automáticos.':'El envío automático todavía requiere la conexión de WhatsApp Business. Mientras tanto, el cliente puede enviar el pedido al WhatsApp de ventas desde el comprobante.'}</div>
  </section>
 </>}
 {isPublish&&<>
    <section className="surface stack"><div className="row apart wrap"><h3>Recepción de pedidos</h3><span className={'tag '+(!s.online?'amber':'')}>{s.online?'Activada':'Desactivada'}</span></div>
    <p className="muted">Revisa los requisitos para que tus clientes puedan comprar. Solo se mostrarán los productos visibles de tu inventario.</p>
    <div>{checklistItems.map(c=><button className="checkItem" type="button" key={c.id} onClick={()=>go(c.id)}><span className={'roundCheck '+(c.ok?'complete':'')}>{c.ok&&<Check size={15}/>}</span><span className="grow">{c.text}</span><span className="link small">{c.ok?'Editar':'Completar'}</span></button>)}</div>
    {confirm?<div className="stack box"><p>{s.online?'Se pausarán las compras nuevas. Los pedidos registrados se conservarán.':'Quienes tengan acceso al sitio podrán ver los datos públicos de RDR y hacer pedidos reales. Verifica el QR y los precios.'}</p>
    <div className="row wrap"><button className="btn outline" type="button" onClick={()=>setConfirm(false)}>Cancelar</button><button className="btn primary" type="button" disabled={busy} onClick={()=>act({action:'publish',revision:s.revision,online:!s.online},s.online?'Tienda pausada':'Tienda activada')}>Confirmar {s.online?'pausa':'activación'}</button></div></div>:
    <button className={'btn '+(s.online?'outline':'primary')} disabled={busy||(!s.online&&!checklistItems.every(c=>c.ok))}>{s.online?'Pausar tienda':'Activar tienda'}</button>}
    </section>
    <section className="surface stack"><h3 className="row"><Globe size={20}/>Acceso público al enlace</h3>
    <p>{location.protocol==='https:'?'Al activar la tienda, cualquier persona con el enlace podrá comprar sin crear una cuenta.':'Estás usando una copia local. Para recibir pedidos desde otros dispositivos, instala la tienda en un servidor con HTTPS.'}</p>
    <p className="muted small">Una vez abierto el acceso, comprueba el catálogo en una ventana privada antes de compartirlo. La administración seguirá protegida.</p>
    <div className="row wrap"><a href="/" className="btn outline">Ver catálogo</a><button type="button" className="link" onClick={async()=>{try{await navigator.clipboard.writeText(location.origin+'/');setCopied(true)}catch{window.prompt('Enlace del catálogo',location.origin+'/')}}}>{copied?'Enlace copiado':'Copiar enlace del catálogo'}</button></div>
    </section>
 </>}
 {!isPublish&&<div className="row end stickSave"><button className="btn primary" disabled={busy||upload}>{busy?<Spinner/>:'Guardar cambios'}</button></div>}
 </form>
}
export function EditProduct({p,data,act,busy,close,err}:{p:Product;data:Snapshot;act:Action;busy:boolean;close:()=>void;err:string}){
 const [photos,set]=useState([p.image,...p.photos]),[upload,setUpload]=useState(false)
 const [category,change]=useState(p.category)
 const options=Array.from(new Set([...data.products.map(x=>x.category),...categories]))
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  const d=new FormData(e.currentTarget)
  const final=photos.filter(Boolean)
  if(await act({action:'product',data:{...p,description:field(d,'description'),name:field(d,'name'),sku:field(d,'sku'),price:cents(d.get('price')),stock:Number(d.get('stock')),category:field(d,'category'),image:final[0],photos:final.slice(1),visible:d.has('visible')}},'Producto guardado'))close()
 }
 return <Modal title={p.id?'Editar producto':'Nuevo producto'} wide close={()=>{if(!busy&&!upload)close()}}>
  <form className="stack panelBody form" onSubmit={submit}>
   <div className="stack smallGap"><b>Fotos del producto</b><span className="muted small">La primera foto será la portada. Puedes añadir hasta 6 fotos.</span>
    <div className="galleryEdit">{photos.map((url,i)=><div key={i} className="picker"><MediaPicker label={i>0?'Otra foto':'Subir foto'} value={url} set={v=>set(old=>{const next=old.map((x,j)=>j===i?v:x).filter(Boolean);return next.length?next:['']})} busy={setUpload}/>{i>0&&url&&<button type="button" className="link small" onClick={()=>set([url,...photos.filter((_,j)=>i!==j)])}>Hacer portada</button>}</div>)}
    {photos.every(Boolean)&&photos.length<6&&<button type="button" className="upload morePic" disabled={upload} onClick={()=>set([...photos,''])}><ImagePlus size={23}/>Otra foto</button>}</div>
   </div>
   <div className="two"><label>Nombre del producto<input name="name" required minLength={2} maxLength={85} placeholder="Ej. Calculadora científica" defaultValue={p.name}/></label>
   <label>Código o modelo (opcional)<input name="sku" maxLength={42} defaultValue={p.sku} placeholder="Código interno"/></label></div>
   <div className="two"><label>Precio unitario (Bs)<input name="price" type="number" min=".01" step=".01" max="1000000" required defaultValue={p.price?p.price/100:''}/></label>
   <label>Stock disponible<input name="stock" type="number" min="0" max="9999999" required defaultValue={p.stock}/></label></div>
   <label>Categoría<Select name={category==='custom'?'choice':'category'} value={category} onChange={e=>change(e.target.value)}>{options.map(c=><option key={c}>{c}</option>)}<option value="custom">Crear categoría…</option></Select></label>
   {category==='custom'&&<label>Nueva categoría<input required maxLength={42} name="category" placeholder="Nombre de la categoría"/></label>}
   <label>Descripción<textarea name="description" maxLength={1200} defaultValue={p.description} rows={3} placeholder="Características, medidas, presentación o contenido"/></label>
   <label className="row check"><input type="checkbox" name="visible" defaultChecked={p.visible}/>Mostrar en el catálogo</label>
   <ErrorMsg error={err}/>
   <div className="row end"><button type="button" className="btn outline" disabled={busy||upload} onClick={close}>Cancelar</button><button className="btn primary" disabled={busy||upload||!photos.some(Boolean)}>{busy?<Spinner/>:'Guardar producto'}</button></div>
  </form></Modal>
}

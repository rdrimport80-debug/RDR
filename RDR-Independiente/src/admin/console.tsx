'use client'
import {useState,useEffect,useRef} from 'react'
import {Team,Devices,Exit} from './account'
import {Bell,LayoutDashboard,Package,Boxes,ClipboardList,Wallet,Image,Truck,Contact,Users,Globe,QrCode,ExternalLink,Menu,X,Lock,Check,Plus,Search,RefreshCw,Pencil,Trash2,ShoppingBag,ChevronRight,Banknote} from 'lucide-react'
import {type Snapshot,type Product,type Order,format,checklist,short,statuses,summary} from '../models'
import {api,Logo,Select,Spinner,Empty,ErrorMsg,Modal,dateOf} from '../ui'
import {EditProduct,Settings} from './settings'
import {OrderRow,Preparation,Summary} from '../merchant'
const tabs=[
 ['home','Resumen',LayoutDashboard],['products','Productos',Boxes],['orders','Pedidos',ClipboardList],['accounts','Cuentas',Wallet],
 ['brand','Portada',Image],['payment','Pago con QR',QrCode],['delivery','Entregas y recojo',Truck],['contact','Contacto y redes',Contact],['team','Equipo',Users],['devices','Avisos y cuenta',Bell],['publish','Publicación',Globe]
] as const
const descriptions:Record<string,string>={
 devices:'Configura los avisos de este dispositivo y protege tu acceso.',home:'Gestiona el catálogo y las ventas de RDR.',products:'Edita tus precios, fotos y unidades disponibles.',orders:'Organiza la preparación y la entrega de cada pedido.',accounts:'Revisa los cobros y las unidades pedidas.',brand:'Personaliza la bienvenida a tu tienda.',payment:'Configura el pago que verán tus clientes.',delivery:'Indica dónde recoger los pedidos y cómo se calcula el flete.',contact:'Elige cómo se podrán comunicar contigo.',team:'Gestiona quién puede editar esta tienda.',publish:'Prepara el catálogo y controla cuándo recibes pedidos.'
}
const initialProduct:Product={id:'',shop:'rdr',name:'',sku:'',image:'',photos:[],category:'Calculadoras',price:0,stock:1,revision:'',visible:true,description:''}
export default function Console({user}:{user:{email:string}}){
 const [data,setData]=useState<Snapshot|null>(null),[orders,setOrders]=useState<Order[]>([])
 const [section,setSection]=useState('home'),[menu,setMenu]=useState(false),[edit,setEdit]=useState<Product|null>(null),[remove,setRemove]=useState<Product|null>(null)
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[q,setQ]=useState(''),[filter,setFilter]=useState('')
 const cursor=useRef(0),seq=useRef(0)
 const [limit,more]=useState(40)
 useEffect(()=>{more(40)},[filter,q,section])
 async function readOrders(){
   const call=++seq.current
   const v=await api({action:'orders',since:cursor.current})
   if(call!==seq.current)return
   cursor.current=v.cursor
   if(v.reset)setOrders(v.orders)
   else if(v.orders.length)setOrders(old=>{
     const changed=new Set(v.orders.map((o:Order)=>o.id))
     return [...v.orders,...old.filter(o=>!changed.has(o.id))].sort((a,b)=>b.created-a.created)
   })
 }
 async function reload(){
   let snapshot:Snapshot=await api()
   if(snapshot.admin&&!snapshot.store.revision){await api({action:'init'});snapshot=await api()}
   setData(snapshot)
   if(snapshot.admin)await readOrders()
 }
 function go(id:string){
   if(!tabs.some(t=>t[0]===id))return
   setSection(id);setMenu(false);setError('');setMessage('');setFilter('');setQ('');setEdit(null);setRemove(null)
   if(window.location.hash!=='#'+id)window.history.replaceState(null,'','#'+id)
   window.scrollTo(0,0)
   if(data&&(id==='products'||id==='accounts'||id==='orders'))reload().catch(e=>setError(e.message))
 }
 useEffect(()=>{
   reload().catch(e=>setError(e.message))
   const onhash=()=>go(location.hash.substring(1)||'home')
   if(location.hash)onhash()
   window.addEventListener('hashchange',onhash)
   const viaPush=(e:MessageEvent)=>{if(e.data==='orders'){go('orders');reload().catch(e=>setError(e.message))}}
   navigator.serviceWorker?.addEventListener('message',viaPush)
   return ()=>{window.removeEventListener('hashchange',onhash);navigator.serviceWorker?.removeEventListener('message',viaPush)}
 },[])
 useEffect(()=>{
   if(!data?.admin||!['home','orders','accounts'].includes(section))return
   const t=setInterval(()=>{if(!document.hidden)readOrders().catch(e=>setError(e.message))},30000)
   return ()=>clearInterval(t)
 },[section,data?.admin])
 async function act(body:any,msg='Cambios guardados'){
   setError('');setBusy(true);setMessage('')
   try{
     await api(body);await reload();setMessage(msg)
     return true
   }catch(e){setError((e as Error).message);return false}finally{setBusy(false)}
 }
 if(!data)return <div className="loadPage">{error?<><ErrorMsg error={error}/><button className="btn outline" onClick={()=>location.reload()}>Reintentar</button></>:<Spinner/>}</div>
 if(!data.admin)return <div className="loadPage"><Logo/><h2>Tu sesión finalizó</h2><a className="btn primary" href="/admin">Volver a entrar</a></div>
 const {store:s,products}=data
 const allowed=tabs.filter(([id])=>id!=='team'||data.owner)
 const active=allowed.find(t=>t[0]===section)||tabs[0]
 const view=active[0]
 const tasks=checklist(s,products),done=tasks.filter(x=>x.ok).length
 const activeOrders=orders.filter(o=>o.status!=='Cancelado')
 const filtered=orders.filter(o=>(filter===''||filter===o.status||filter==='Por cobrar'&&o.status!=='Cancelado'&&!o.paid)&&[short(o),o.buyer.name,o.buyer.phone,summary(o)].join(' ').toLowerCase().includes(q.toLowerCase()))
 const matching=products.filter(p=>(!filter||(filter==='on'&&p.visible)||(filter==='off'&&!p.visible)||(filter==='zero'&&!p.stock))&&[p.name,p.sku,p.category].join(' ').toLowerCase().includes(q.toLowerCase()))
 const stats=[['Productos',products.length,Package,'products'],['Pedidos pendientes',orders.filter(o=>o.status==='Pendiente').length,ShoppingBag,'orders'],['Por cobrar',format(activeOrders.filter(o=>!o.paid).reduce((n,o)=>n+o.total,0)),Wallet,'accounts'],['Cobrado',format(activeOrders.filter(o=>o.paid).reduce((n,o)=>n+o.total,0)),Banknote,'accounts']] as const
 const newProduct=()=>{setError('');setMessage('');setEdit(initialProduct)}
 const toolbar=(orders=false)=><div className="row toolbar">
    <label className="search"><Search size={18}/><input type="search" aria-label="Buscar" placeholder={orders?'Nombre, producto o pedido':'Producto, código o categoría'} value={q} onChange={e=>setQ(e.target.value)}/></label>
    <Select aria-label="Filtros" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Todos</option>{orders?[...statuses,'Por cobrar'].map(v=><option key={v}>{v}</option>):<><option value="on">Visibles</option><option value="off">Ocultos</option><option value="zero">Agotados</option></>}</Select>
    <button aria-label="Actualizar" className="iconBtn" onClick={()=>reload().catch(e=>setError(e.message))}><RefreshCw size={18}/></button>
 </div>
 return <div className="dashboard">
  {menu&&<button aria-label="Cerrar menú" className="scrim" onClick={()=>setMenu(false)}/>}
  <aside className={menu?'menuOpen':''}>
   <div className="sideTop row apart"><a href="/" aria-label="RDR"><Logo/></a><button className="iconBtn hideDesktop" onClick={()=>setMenu(false)}><X/></button></div>
   <nav>{allowed.map(([id,title,Icon])=><div key={id}>{(id==='home'||id==='brand')&&<div className="groupLabel">{id==='home'?'Administración':'Mi tienda'}</div>}
    <button className={'sideBtn row '+(id===view?'current':'')} onClick={()=>go(id)}><Icon size={20}/>{title}</button></div>)}<Exit/></nav>
   <div className="sideBottom"><span className="roleAvatar">R</span><div><b>RDR Bolivia</b><p className="muted small">{data.owner?'Propietario':'Administrador'}</p></div></div>
  </aside>
  <div className="dashMain">
   <div className="dashTop row apart"><div className="row"><button className="iconBtn hideDesktop" onClick={()=>setMenu(true)} aria-label="Menú"><Menu/></button><span className="crumb">RDR Bolivia</span><ChevronRight className="crumb" size={15}/><b>{active[1]}</b></div>
    <div className="row"><button className={'statePill '+(s.online?'live':'')} onClick={()=>go('publish')}>{s.online?'Tienda activa':'Borrador'}</button><a href="/" target="_blank" className="btn outline compact"><ExternalLink size={16}/>Ver tienda</a></div>
   </div>
   <main className="dashContent stack">
    <div className="row apart wrap dashTitle"><div><h1>{view==='home'?'Panel de control':active[1]}</h1><p className="muted">{descriptions[view]}</p></div>
     {['home','products'].includes(view)&&<button onClick={newProduct} className="btn primary"><Plus size={19}/>Nuevo producto</button>}
    </div>
    {message&&<div className="hint row apart"><span className="row"><Check size={18}/>{message}</span><button aria-label="Cerrar aviso" onClick={()=>setMessage('')}><X size={16}/></button></div>}
    {error&&!edit&&!remove&&<div className="error row apart wrap"><span role="alert">{error}</span><button type="button" className="link" onClick={()=>location.reload()}>Recargar</button></div>}
    {view==='home'&&<>
     <div className="metrics">{stats.map(([label,val,Icon,id])=><button className="metric surface" key={label} onClick={()=>go(id)}><span className="metricIcon"><Icon size={21}/></span><div><span>{label}</span><strong>{val}</strong></div></button>)}</div>
     <button className="row hint apart" onClick={()=>go('devices')}><span className="row"><Bell size={18}/>Configurar avisos de pedidos en mi teléfono</span><ChevronRight size={17}/></button>
     <div className="overview">
      <section className="surface stack"><div className="row apart"><h3>{s.online?'Configuración de tienda':'Prepara tu tienda'}</h3><span className="countDone">{done} de {tasks.length}</span></div>
      <div className="progress"><div style={{width:100*done/tasks.length+'%'}}/></div>
      <div>{tasks.map(t=><button key={t.id} className="checkItem" onClick={()=>go(t.id)}><span className={'roundCheck '+(t.ok?'complete':'')}>{t.ok&&<Check size={14}/>}</span><span className="grow">{t.text}</span><ChevronRight size={17}/></button>)}</div>
      <button className="btn outline" onClick={()=>go('publish')}><Globe size={18}/>Revisar publicación</button>
      </section>
      <section className="surface stack previewBox"><div className="row apart"><h3>Vista de la tienda</h3><button className="link" onClick={()=>go('brand')}>Editar</button></div>
       <a href="/" target="_blank" className="miniStore">
        <div className="miniNav row apart"><Logo/><span className="row"><Search size={15}/><ShoppingBag size={15}/></span></div>
        <div className="miniHero"><img src={s.cover||'/rdr-cover.webp'} alt=""/><strong>{s.title}</strong></div>
        <div className="miniPics">{products.some(p=>p.visible)?products.filter(p=>p.visible).slice(0,4).map(p=><img key={p.id} src={p.image} alt=""/>):[0,1,2,3].map(i=><img key={i} src={['/calc0.webp','/calc1.webp','/p0.webp','/p1.webp'][i]} alt=""/>)}</div>
       </a><small className="muted">{!products.some(p=>p.visible)?'Las fotos de muestra solo aparecen en la vista previa.':'Así se ve la portada de tu catálogo.'}</small>
      </section>
     </div>
     <section className="surface stack"><div className="row apart"><h3>Últimos pedidos</h3><button className="link" onClick={()=>go('orders')}>Ver todos</button></div>
       {orders.length?orders.slice(0,5).map(o=><button className="row apart recent" key={o.id} onClick={()=>{go('orders');setQ(short(o))}}><b>{short(o)}</b><span className="grow">{o.buyer.name}</span><span className="tag">{o.status}</span><b>{format(o.total)}</b></button>):<div className="noOrders row"><ClipboardList size={22}/>Los pedidos aparecerán aquí cuando recibas tu primera compra.</div>}
     </section>
    </>}
    {view==='products'&&<section className="surface stack inventoryList">{toolbar()}
     {!matching.length?<Empty icon={<Boxes/>} heading={products.length?'No encontramos productos':'Agrega tu primer producto'}><p>{products.length?'Prueba otro filtro.':'Sube una foto y completa el nombre, el precio y el stock.'}</p>{!products.length&&<button className="btn primary" onClick={newProduct}><Plus size={17}/>Añadir producto</button>}</Empty>:
     <div className="stockTable"><div className="stockRow stockHead"><span>Producto</span><span>Precio</span><span>Stock</span><span>Estado</span><span>Acciones</span></div>
      {matching.map(p=><div key={p.id} className="stockRow"><button className="row stockName" onClick={()=>setEdit(p)}><img src={p.image} alt="" className="thumb"/><div><b>{p.name}</b><p className="muted small">{[p.sku,p.category].filter(Boolean).join(' · ')}</p></div></button>
      <b>{format(p.price)}</b><span>{p.stock} uds.</span><span><span className={'tag '+(!p.visible||!p.stock?'amber':'')}>{!p.visible?'Oculto':p.stock?'Visible':'Agotado'}</span></span>
      <div className="row"><button className="iconBtn" aria-label={'Editar '+p.name} onClick={()=>{setError('');setEdit(p)}}><Pencil size={17}/></button><button className="iconBtn red" aria-label={'Retirar '+p.name} onClick={()=>{setError('');setRemove(p)}}><Trash2 size={17}/></button></div></div>)}
     </div>}
    </section>}
    {view==='orders'&&<section className="surface stack">{toolbar(true)}<Preparation orders={filtered}/>
     {filtered.length?filtered.slice(0,limit).map(o=><OrderRow key={o.id} o={o} busy={busy} update={v=>act({action:'update',id:v.id,status:v.status,paid:v.paid,revision:v.revision},'Pedido actualizado')}/>):<Empty icon={<ShoppingBag/>} heading={orders.length?'No hay coincidencias':'Aún no hay pedidos'}><p>Los pedidos entrantes se actualizan cada 30 segundos.</p></Empty>}
     {filtered.length>limit&&<button className="btn outline" onClick={()=>more(x=>x+40)}>Ver más pedidos · {limit} de {filtered.length}</button>}
    </section>}
    {view==='accounts'&&<section className="surface"><Summary orders={orders}/></section>}
    {view==='team'&&data.owner&&<Team/>}
    {view==='devices'&&<Devices email={user.email}/>}
    {!['home','products','orders','accounts','team','devices'].includes(view)&&<Settings key={view+s.revision} section={view} data={data} act={act} busy={busy} go={go}/>}
   </main>
  </div>
  {edit&&<EditProduct p={edit} data={data} act={act} busy={busy} err={error} close={()=>{setEdit(null);setError('')}}/>}
  {remove&&<Modal title="Retirar producto" close={()=>setRemove(null)}><div className="stack panelBody"><p>Se retirará <b>{remove.name}</b> del inventario. Los pedidos anteriores se conservarán. También puedes ocultarlo desde Editar.</p><ErrorMsg error={error}/><div className="row end"><button className="btn outline" onClick={()=>setRemove(null)}>Volver</button><button className="btn danger" disabled={busy} onClick={async()=>{if(await act({action:'remove',id:remove.id,revision:remove.revision},'Producto retirado'))setRemove(null)}}>Retirar</button></div></div></Modal>}
 </div>
}

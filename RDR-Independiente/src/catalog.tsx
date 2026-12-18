'use client'
import {useEffect,useRef,useState} from 'react'
import {Search,ShoppingCart,Heart,Package,Headphones,Watch,House,Backpack,LayoutGrid,Smartphone,Dumbbell,Shapes,SlidersHorizontal,Plus,Truck,MapPin,X,ShoppingBag,ArrowDownWideNarrow,CheckCircle2,Trash2,Calculator,BookOpen,Phone,Settings} from 'lucide-react'
import {baseStore,sampleItems,categories,units,cost,format,feeFor,localAllowed,type Product,type Snapshot,type Order,type Customer} from './models'
import {api,read,save,Modal,Quantity,Empty,Select,Spinner,ErrorMsg,field,Payment,Logo} from './ui'
import {Checkout,DeliveryInfo,Contact} from './delivery'
const icons=[Calculator,Smartphone,Headphones,Watch,Dumbbell,House,Backpack,BookOpen,Shapes]
type Screen=''|'detail'|'filters'|'cart'|'checkout'|'payment'|'orders'|'info'|'contact'
type Cart=Record<string,number>
const noFilters={min:'',max:'',available:false}
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
export default function Catalog(){
 const [data,setData]=useState<Snapshot|null>(null),[failed,setFailed]=useState('')
 const [cart,setCart]=useState<Cart>({}),[likes,setLikes]=useState<string[]>([]),[onlyLikes,setOnlyLikes]=useState(false)
 const [screen,setScreen]=useState<Screen>(''),[selected,select]=useState<Product|null>(null),[qty,setQty]=useState(1),[photo,setPhoto]=useState('')
 const [cat,setCat]=useState('Todos'),[q,setQ]=useState(''),[sort,setSort]=useState('Recomendados'),[filters,setFilters]=useState(noFilters)
 const [history,setHistory]=useState<Order[]>([]),[receipt,setReceipt]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[toast,setToast]=useState('')
 const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
 const attempt=useRef({input:'',token:''})
 function flash(t:string){setToast(t);clearTimeout(timer.current);timer.current=setTimeout(()=>setToast(''),2400)}
 async function refresh(){
   try{const d=await api();setData(d);setFailed('')}catch{setFailed('No se pudo cargar el catálogo.')}
 }
 useEffect(()=>{
   setCart(read('cart',{}));setLikes(read('likes',[]))
   refresh()
   const focus=()=>{if(!document.querySelector('dialog[open]'))refresh()}
   window.addEventListener('focus',focus)
   return ()=>window.removeEventListener('focus',focus)
 },[])
 const s=data?.store||baseStore
 const preview=!!data?.admin&&!s.online
 const demo=preview&&!data?.products.length
 const products=demo?sampleItems:data?.products.filter(p=>p.visible)||[]
 const matching=products.filter(p=>(!onlyLikes||likes.includes(p.id))&&(cat==='Todos'||p.category===cat)&&(!filters.min||p.price>=+filters.min*100)&&(!filters.max||p.price<=+filters.max*100)&&(!filters.available||p.stock>0)&&normalize([p.name,p.sku,p.category,p.description].join(' ')).includes(normalize(q)))
 if(sort==='Menor precio')matching.sort((a,b)=>a.price-b.price)
 if(sort==='Mayor precio')matching.sort((a,b)=>b.price-a.price)
 if(sort==='Nombre A-Z')matching.sort((a,b)=>a.name.localeCompare(b.name,'es'))
 const filterCount=[filters.min||filters.max,filters.available].filter(Boolean).length
 const basket=products.filter(p=>cart[p.id]>0).map(p=>({...p,qty:cart[p.id]}))
 const num=units(basket),total=cost(basket)
 function show(v:Screen){setErr('');setScreen(v)}
 const close=()=>{if(!busy)show('')}
 function updateCart(c:Cart){setCart(c);save('cart',c)}
 function change(p:Product,n:number){
   if(!cart[p.id]&&n>0&&basket.length>=40)return flash('Máximo 40 productos distintos por pedido.')
   if(n>Math.min(p.stock,9999))return flash('No quedan más unidades disponibles')
   const c={...cart};if(n>0)c[p.id]=n;else delete c[p.id];updateCart(c)
 }
 function toggle(id:string){
   const x=likes.includes(id)?likes.filter(v=>v!==id):[...likes,id]
   setLikes(x);save('likes',x)
 }
 function open(p:Product){select(p);setQty(1);setPhoto(p.image);show('detail')}
 function showShop(){
   setFilters(noFilters);setOnlyLikes(false);setQ('');setCat('Todos');setSort('Recomendados');show('')
   window.scrollTo({top:0,behavior:'smooth'})
 }
 async function checkout(buyer:Customer){
   if(busy)return
   if(basket.length>40)return setErr('Se admiten hasta 40 productos distintos por pedido.')
   if(basket.some(p=>p.qty>p.stock))return setErr('Revisa las unidades disponibles en el carrito.')
   if(buyer.mode==='local'&&!localAllowed(total))return setErr('El total de mercadería debe superar Bs 5.500.')
   setErr('');setBusy(true)
   try{
    if(preview){
     const shipping=feeFor(s,buyer.mode)
     const order:Order={id:crypto.randomUUID(),created:Date.now(),items:basket,shop:'demo',buyer,total:total+(shipping||0),shipping,store:s,status:'Pendiente',paid:false,note:'',notice:'manual',revision:'demo'}
     setHistory([order]);setReceipt('')
    }else{
     const items=basket.map(p=>({id:p.id,qty:p.qty,price:p.price}))
     const payload=JSON.stringify({items,buyer})
     const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload)))).join('.')
     const saved=read<any>('pending',null)
     if(saved?.hash===hash&&Date.now()-saved.time<1800000)attempt.current={input:payload,token:saved.token}
     if(attempt.current.input!==payload)attempt.current={input:payload,token:crypto.randomUUID()}
     const key=attempt.current.token
     save('pending',{hash,token:key,time:Date.now()})
     save('keys',[key,...read<string[]>('keys',[]).filter(v=>v!==key)].slice(0,40))
     const result=await api({action:'checkout',buyer,items,version:s.revision,receipt:key})
     save('pending',null)
     setReceipt(key);setHistory(result.orders);attempt.current={input:'',token:''}
     refresh()
    }
    updateCart({});show('payment')
   }catch(e){setErr((e as Error).message);refresh()}finally{setBusy(false)}
 }
 async function showHistory(){
   show('orders');setBusy(true);setReceipt('');setHistory([])
   try{
     const keys=read<string[]>('keys',[])
     setHistory(keys.length?(await api({action:'receipts',keys})).orders:[])
   }catch(e){setErr((e as Error).message)}finally{setBusy(false)}
 }
 async function report(o:Order,note:string){
   let token=receipt
   if(!token){
     for(const key of read<string[]>('keys',[])){
       const hash=async (s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('')
       if(await hash(await hash(key)+':'+o.shop)===o.id){token=key;break}
     }
   }
   await api({action:'report',id:o.id,receipt:token,note})
   setHistory(prev=>prev.map(t=>t.id===o.id?{...t,note}:t))
 }
 function favorite(p:Product){
   const on=likes.includes(p.id)
   return <button className={'heart '+(on?'saved':'')} aria-pressed={on} aria-label={(on?'Quitar de favoritos: ':'Guardar en favoritos: ')+p.name} onClick={()=>toggle(p.id)}><Heart size={19} fill={on?'currentColor':'none'}/></button>
 }
 const listTitle=onlyLikes?'Mis favoritos':q?'Resultados de búsqueda':cat==='Todos'?'Todos los productos':cat
 const search=!!(q||onlyLikes||filterCount||cat!=='Todos')
 const catOptions=['Todos',...Array.from(new Set(products.map(p=>p.category))).sort((a,b)=>(categories.indexOf(a)+10)%10-(categories.indexOf(b)+10)%10)]
 if(!data)return <div className="loadPage"><Logo/>{failed?<><p>{failed}</p><button className="btn primary" onClick={refresh}>Reintentar</button></>:<Spinner/>}</div>
 if(!s.online&&!data.admin)return <div className="loadPage"><Logo/><h1>Estamos preparando el catálogo</h1><p>RDR volverá a recibir pedidos pronto.</p><button className="btn primary" onClick={showHistory}>Mis pedidos</button><a className="link" href="/admin">Administración</a>
 {screen==='orders'&&<Modal drawer title="Mis pedidos" close={close}><div className="stack panelBody">{busy?<Spinner/>:history.length?history.map(o=><Payment o={o} key={o.id} onReport={note=>report(o,note)}/>):'Sin pedidos registrados en este navegador.'}<ErrorMsg error={err}/></div></Modal>}</div>
 return <>
 <div className="topbar"><div className="wrapSite row apart">
   <button className="row" onClick={()=>show('info')}><Truck size={17}/>Envíos nacionales <span>y recojo en La Paz</span></button>
   <div className="row"><button className="row locationBtn" onClick={()=>show('info')}><MapPin size={15}/>Puntos de recojo</button>
   <button className="row" onClick={()=>show('contact')}><Phone size={15}/>Contacto</button>
   {data.admin&&<a href="/admin" className="row panelAccess"><Settings size={15}/>Administrar</a>}</div>
 </div></div>
 <header><div className="wrapSite nav row">
  <button className="brand row" onClick={()=>showShop()} aria-label="RDR, inicio"><Logo/></button>
  <label className="search topSearch"><Search size={21}/><input type="search" placeholder="Buscar productos o códigos" aria-label="Buscar productos" value={q} onChange={e=>setQ(e.target.value)}/></label>
  <div className="navActions row">
   <button className="navLink row" onClick={showHistory} aria-label="Mis pedidos"><Package size={21}/><span>Mis pedidos</span></button>
   <button className={'iconBtn favNav '+(onlyLikes?'saved':'')} onClick={()=>{setOnlyLikes(!onlyLikes);setCat('Todos');setQ('')}} aria-label="Mis favoritos" aria-pressed={onlyLikes}><Heart size={22} fill={onlyLikes?'currentColor':'none'}/>{likes.length>0&&<i/>}</button>
   <button className="cartBtn row" onClick={()=>show('cart')} aria-label={'Carrito, '+num+' unidades'}><ShoppingCart size={20}/><span>Carrito</span><b>{num}</b></button>
  </div>
 </div></header>
 <main className="wrapSite storefront">
  {failed&&<div className="error row apart">{failed}<button className="link" onClick={refresh}>Reintentar</button></div>}
  {!search&&<section className={'rdrHero '+(s.cover?'customCover':'')}>
    <img src={s.cover||'/rdr-cover.webp'} alt="" fetchPriority="high"/>
    <div className="heroCopy"><div className="heroTag">RDR Bolivia</div><h1>{s.title}</h1>{s.subtitle&&<p>{s.subtitle}</p>}
    <button className="btn" onClick={()=>show('info')}><Truck size={18}/>Opciones de entrega</button></div>
  </section>}
  <div className="filterRow row">
   <div className="pills row">{catOptions.map(c=>{const Icon=c==='Todos'?LayoutGrid:icons[categories.indexOf(c)]||Shapes;return <button key={c} className={'row chip '+(cat===c?'on':'')} aria-pressed={cat===c} onClick={()=>setCat(c)}><Icon size={18}/>{c}</button>})}</div>
   <button className={'row chip filterBtn '+(filterCount?'applied':'')} onClick={()=>show('filters')} aria-label="Filtros"><SlidersHorizontal size={18}/><span>Filtros</span>{filterCount>0&&' ('+filterCount+')'}</button>
  </div>
  <div className="row apart catalogHeading"><div className="row wrap"><h2>{listTitle}</h2>{preview&&<a className="tag" href="/admin#publish">{demo?'Productos de muestra':'Vista previa'}</a>}</div>
   <label className="sort row"><ArrowDownWideNarrow size={18}/><Select value={sort} aria-label="Ordenar productos" onChange={e=>setSort(e.target.value)}>{['Recomendados','Menor precio','Mayor precio','Nombre A-Z'].map(s=><option key={s}>{s}</option>)}</Select></label>
  </div>
  {search&&<div className="row clearRow"><span className="muted small">{matching.length} resultados</span><button className="link row" onClick={()=>showShop()}>Limpiar filtros <X size={15}/></button></div>}
  <div className="grid">{matching.map(p=><article key={p.id} className="card">
   <div className="photo"><button className="photoBtn" onClick={()=>open(p)} aria-label={'Ver '+p.name}><img loading="lazy" decoding="async" draggable={false} src={p.image} alt={p.name}/></button>{favorite(p)}{!p.stock&&<span className="sold">Agotado</span>}</div>
   <div className="cardInfo"><button className="pname" onClick={()=>open(p)}>{p.name}</button>
   <div className="vendor">{p.sku||p.category}</div>
   <div className="row apart priceLine"><strong>{format(p.price)}</strong>{cart[p.id]?<Quantity n={cart[p.id]} set={n=>change(p,n)} max={p.stock} remove/>:<button className="add" disabled={!p.stock} onClick={()=>change(p,1)} aria-label={'Añadir al carrito: '+p.name}><Plus size={21}/></button>}</div></div>
  </article>)}</div>
  {!matching.length&&<Empty icon={onlyLikes?<Heart/>:<Search/>} heading={onlyLikes?'Sin favoritos en esta selección':'No encontramos productos'}><p>{onlyLikes?'Pulsa el corazón en un producto para guardarlo.':'Prueba otra búsqueda o quita los filtros.'}</p><button className="btn primary" onClick={()=>showShop()}>Ver catálogo</button></Empty>}
  <footer className="rdrFooter"><div><Logo/><p>La Paz · Bolivia</p></div><div><b>Información</b><button onClick={()=>show('info')}>Pagos y entregas</button><button onClick={showHistory}>Mis pedidos</button><a href="/admin">Administración</a></div>
   <div><b>Contacto</b>{s.phone&&<a href={'https://wa.me/591'+s.phone} rel="noopener noreferrer" target="_blank">WhatsApp · {s.phone}</a>}{s.phones.map((c,i)=><a key={i} href={'tel:+591'+c.phone}>{c.label} · {c.phone}</a>)}<button onClick={()=>show('contact')}>Puntos de recojo</button></div>
   {!!s.networks.length&&<div><b>Redes sociales</b>{s.networks.map((x,i)=><a key={i} href={x.url} rel="noopener noreferrer" target="_blank">{x.network}</a>)}</div>}
  </footer>
 </main>
 {screen==='contact'&&<Modal title="Contacto RDR" drawer close={close}><div className="panelBody"><Contact s={s}/></div></Modal>}
 {screen==='info'&&<Modal title="Pagos y entregas" drawer close={close}><div className="panelBody"><DeliveryInfo s={s}/></div></Modal>}
 {screen==='detail'&&selected&&<Modal title="Detalle del producto" wide close={close}>
   <div className="panelBody detail"><div><div className="photo"><img src={photo} alt={selected.name}/>{favorite(selected)}</div>
   {!!selected.photos.length&&<div className="row thumbRail wrap">{[selected.image,...selected.photos].map((v,i)=><button key={i} className={v===photo?'active':''} onClick={()=>setPhoto(v)}><img alt={'Foto '+(i+1)} src={v}/></button>)}</div>}</div>
   <div className="stack"><span className="muted small">{selected.category} {selected.sku&&' · '+selected.sku}</span><h2>{selected.name}</h2>
   <h2 className="green">{format(selected.price)}</h2><p className="muted">{selected.description}</p>
   <div className="row small muted"><Truck size={19}/> Envío nacional o recojo sin costo</div>
   <div className="row apart wrap"><Quantity n={qty} max={selected.stock-(cart[selected.id]||0)} set={setQty}/><span className="small muted">{selected.stock} disponibles</span></div>
   <button className="btn primary" disabled={qty+(cart[selected.id]||0)>selected.stock} onClick={()=>{change(selected,qty+(cart[selected.id]||0));show('cart')}}><ShoppingCart size={18}/> Agregar al carrito</button>
   </div></div>
 </Modal>}
 {screen==='filters'&&<Modal title="Filtros" drawer close={close}><form className="panelBody stack form" onSubmit={e=>{
   e.preventDefault();const d=new FormData(e.currentTarget),min=field(d,'min'),max=field(d,'max')
   if(min&&max&&Number(min)>Number(max))return setErr('El mínimo no puede superar al máximo.')
   setCat(field(d,'category'));setFilters({min,max,available:d.has('available')});close()
 }}>
  <label>Categoría<Select name="category" defaultValue={cat}>{catOptions.map(c=><option key={c}>{c}</option>)}</Select></label>
  <h3>Precio en bolivianos</h3><div className="two"><label>Mínimo<input type="number" min="0" name="min" step=".01" defaultValue={filters.min} placeholder="Bs 0"/></label><label>Máximo<input type="number" min="0" name="max" step=".01" defaultValue={filters.max} placeholder="Sin límite"/></label></div>
  <label className="row check"><input type="checkbox" name="available" defaultChecked={filters.available}/>Solo productos disponibles</label><ErrorMsg error={err}/>
  <button className="btn primary">Aplicar filtros</button><button type="button" className="link" onClick={()=>showShop()}>Limpiar filtros</button>
 </form></Modal>}
 {screen==='cart'&&<Modal title={'Mi carrito ('+num+')'} drawer close={close}>
  <div className="panelBody stack cartBody">{!num?<Empty icon={<ShoppingBag/>} heading="Tu carrito está vacío"><p>Agrega productos del catálogo para armar tu pedido.</p><button className="btn primary" onClick={close}>Ver productos</button></Empty>:<>
   {basket.map(p=><div className="row line" key={p.id}><img className="thumb" src={p.image} alt=""/><div className="stack smallGap grow"><div className="row apart"><b>{p.name}</b><button className="iconBtn" aria-label={'Eliminar '+p.name} onClick={()=>change(p,0)}><Trash2 size={17}/></button></div>
   <div className="row apart"><Quantity n={p.qty} max={p.stock} set={n=>change(p,n)} remove/><b>{format(p.price*p.qty)}</b></div>
   {p.qty>p.stock&&<small className="red">Disponibles: {p.stock}. Ajusta la cantidad.</small>}</div></div>)}
  <div className="stack cartBottom"><div className="hint row"><Truck size={21}/>{localAllowed(total)?'Puedes solicitar entrega en tu tienda o depósito de La Paz.':'Recojo o envío a otro departamento. Para entrega a tienda o depósito en La Paz, la mercadería debe superar Bs 5.500.'}</div>
   <div className="row apart total"><b>Subtotal</b><b>{format(total)}</b></div>
   <button className="btn primary" disabled={basket.some(p=>p.qty>p.stock)} onClick={()=>show('checkout')}>Continuar compra</button><button className="link" onClick={close}>Seguir comprando</button></div></>}</div>
 </Modal>}
 {screen==='checkout'&&<Modal title="Finalizar compra" drawer close={close}><Checkout s={s} lines={basket} preview={preview} submit={checkout} busy={busy} error={err} back={()=>show('cart')}/></Modal>}
 {(screen==='payment'||screen==='orders')&&<Modal title={screen==='orders'?'Mis pedidos':receipt?'Pedido registrado':'Pedido de prueba'} drawer close={close}><div className="panelBody stack">
  {screen==='payment'?<div className="row green"><CheckCircle2/> {receipt?'RDR recibió tu pedido.':'Simulación completada.'}</div>:<p className="muted small">Pedidos guardados en este dispositivo.</p>}
  {busy?<Spinner/>:!history.length?<Empty icon={<Package/>} heading="Todavía no tienes pedidos"><button className="btn primary" onClick={close}>Explorar productos</button></Empty>:history.map(o=><Payment key={o.id} o={o} onReport={note=>report(o,note)}/>)}
  <ErrorMsg error={err}/>
  {screen==='payment'&&<button className="link" onClick={close}>Volver al catálogo</button>}
 </div></Modal>}
 {toast&&<div className="toast" role="status">{toast}</div>}
 </>
}

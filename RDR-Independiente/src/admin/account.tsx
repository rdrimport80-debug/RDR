import {useEffect,useState} from 'react'
import {Bell,UserPlus,Copy,ShieldCheck,LogOut} from 'lucide-react'
import {ErrorMsg} from '../ui'
export async function request(path:string,body?:any){
 const res=await fetch('/api/'+path,body?{method:'POST',headers:{'x-rdr':'1','content-type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'})
 const data=await res.json()
 if(!res.ok)throw Error(data.error||'No se pudo completar la operación.')
 return data
}
async function getDevice(){return (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()}
export function Exit(){
 async function logout(){
  try{
    const device=await getDevice().catch(()=>null)
    await request('auth',{action:'logout',endpoint:device?.endpoint})
    await device?.unsubscribe().catch(()=>{})
    location.replace('/admin')
  }catch{alert('No se pudo cerrar sesión. Revisa tu conexión y vuelve a intentarlo.')}
 }
 return <button className="sideBtn row" onClick={logout}><LogOut size={19}/>Cerrar sesión</button>
}
export function Team(){
 const [rows,setRows]=useState<any[]>([]),[link,setLink]=useState(''),[error,err]=useState(''),[busy,wait]=useState(false),[copied,copy]=useState(false)
 async function action(action:string,id?:string,email?:string){
   if(action==='revoke'&&!confirm('¿Retirar el acceso y los avisos de esta persona?'))return
   if(action==='reset'&&!confirm('Se cerrarán sus sesiones, se desactivarán sus avisos y se invalidará su contraseña. ¿Crear un nuevo enlace?'))return
   wait(true);err('');setLink('');copy(false)
   try{const d=await request('auth',{action,id,email});setRows(d.people);setLink(d.link||'')}
   catch(e:any){err(e.message)}finally{wait(false)}
 }
 useEffect(()=>{action('team')},[])
 return <div className="stack setup">
 <form className="surface stack" onSubmit={e=>{e.preventDefault();action('invite',undefined,String(new FormData(e.currentTarget).get('email')))}}><h3>Invitar a un administrador</h3>
 <p className="muted">El equipo puede ver pedidos y datos de clientes, modificar productos y precios, cambiar el QR y activar la tienda. Solo el propietario administra los accesos.</p>
 <label>Correo electrónico<input type="email" required name="email" placeholder="nombre@empresa.com" maxLength={200}/></label>
 <div className="row"><button className="btn primary" disabled={busy}><UserPlus size={18}/>Crear enlace privado</button></div>
 <ErrorMsg error={error}/>
 {link&&<div className="stack hint"><p>Comparte este enlace en privado con la persona indicada. Puede usarlo una vez durante 24 horas. No se envía por correo automáticamente.</p>
 <input aria-label="Enlace de activación" readOnly value={link} onFocus={e=>e.target.select()}/>
 <button type="button" className="row link" onClick={async()=>{try{await navigator.clipboard.writeText(link);copy(true)}catch{prompt('Copia el enlace',link)}}}><Copy size={16}/>{copied?'Copiado':'Copiar enlace'}</button></div>}
 </form>
 <section className="surface stack"><h3>Personas con acceso</h3>{rows.map(p=><div className="row apart wrap member" key={p.id}><div><b>{p.email}</b><p className="small muted">{p.role==='owner'?'Propietario':p.active?'Administrador activo':p.expires>Date.now()?'Invitación pendiente':'Invitación vencida'}</p></div>
 {p.role!=='owner'&&<div className="row wrap"><button className="link" disabled={busy} onClick={()=>action('reset',p.id)}>Nuevo enlace</button><button className="red small" disabled={busy} onClick={()=>action('revoke',p.id)}>Retirar acceso</button></div>}</div>)}</section>
 </div>
}
export function Devices({email}:{email:string}){
 const [info,set]=useState<any>({}),[worker,reg]=useState<ServiceWorkerRegistration>(),[message,msg]=useState(''),[error,err]=useState(''),[busy,wait]=useState(false)
 const [changed,note]=useState(''),[problem,warn]=useState('')
 const supported=!!(window.isSecureContext&&'Notification' in window&&'PushManager' in window&&'serviceWorker' in navigator)
 async function update(action:string){
  wait(true);err('');msg('')
  try{
   if(action==='clear'&&!confirm('¿Desactivar los avisos en todos tus dispositivos?'))return
   if(action==='subscribe'&&await Notification.requestPermission()!=='granted')throw Error('Activa el permiso de notificaciones en los ajustes del dispositivo.')
   const sw=worker||await navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready)
   let sub=await sw.pushManager.getSubscription()
   if(action==='subscribe'&&!sub){
    const raw=atob(info.key.replace(/-/g,'+').replace(/_/g,'/'))
    sub=await sw.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))})
   }
   const result=await request('push',{action,endpoint:sub?.endpoint,subscription:sub?.toJSON()})
   set(result);reg(sw)
   if(action==='unsubscribe'||action==='clear')await sub?.unsubscribe()
   if(action==='test')msg('El servicio aceptó la prueba. Comprueba si la recibiste en este dispositivo.')
  }catch(e:any){err(e.message||'No se pudo activar este dispositivo.')}finally{wait(false)}
 }
 useEffect(()=>{if(supported)update('status')},[])
 async function change(e:any){
  e.preventDefault()
  const form=e.currentTarget
  const vals=Object.fromEntries(new FormData(form))
  warn('');note('')
  if(vals.password!==vals.repeat)return warn('Las contraseñas deben coincidir.')
  try{await request('auth',{action:'password',current:vals.current,password:vals.password});note('Contraseña actualizada. Activa otra vez los avisos en tus dispositivos.');form.reset();if(supported)update('status')}
  catch(e:any){warn(e.message)}
 }
 return <div className="stack setup">
 <section className="surface stack">
 <div className="row apart wrap"><h3 className="row"><Bell size={20}/>Avisos de pedidos</h3><span className={'tag '+(info.active?'':'amber')}>{info.active?'Activados':'Sin activar'}</span></div>
 <p>Recibe una alerta cuando se guarde un pedido. Al tocarla podrás abrir la lista de pedidos. Actívala solo en un teléfono personal.</p>
 <div className="hint">En iPhone, abre el panel en Safari, toca Compartir y elige Agregar a pantalla de inicio. Entra desde el nuevo icono y activa los avisos. En Android puedes hacerlo desde Chrome.</div>
 {supported?<><div className="row wrap">
 {info.active?<><button className="btn primary" disabled={busy} onClick={()=>update('test')}>Enviar prueba</button><button className="btn outline" disabled={busy} onClick={()=>update('unsubscribe')}>Desactivar aquí</button></>:<button className="btn primary" disabled={busy||!info.key} onClick={()=>update('subscribe')}>Activar en este dispositivo</button>}
 {info.count>0&&<button className="link" disabled={busy} onClick={()=>update('clear')}>Desactivar en todos ({info.count})</button>}</div>
 {info.last&&<small className="muted">Último intento de envío · {info.last}</small>}</>:<p className="muted">Este navegador aún no permite activar avisos. Abre la tienda por HTTPS en un dispositivo compatible.</p>}
 <ErrorMsg error={error}/>{message&&<div className="hint">{message}</div>}
 <small className="muted">Los avisos son independientes de WhatsApp. Continúan si tu sesión vence. Al pulsar Cerrar sesión se desactivan en este dispositivo.</small>
 </section>
 <form className="surface stack" onSubmit={change}><h3 className="row"><ShieldCheck size={20}/>Mi cuenta</h3><p className="muted member">{email}</p>
 <label>Contraseña actual<input type="password" name="current" autoComplete="current-password" required/></label>
 <label>Contraseña nueva<input type="password" required minLength={12} maxLength={160} name="password" placeholder="Mínimo 12 caracteres" autoComplete="new-password"/></label>
 <label>Repite la contraseña nueva<input type="password" required name="repeat" autoComplete="new-password"/></label>
 <small className="muted">Al guardar, se cerrarán las demás sesiones y se desactivarán tus avisos.</small>
 <ErrorMsg error={problem}/>{changed&&<div className="hint">{changed}</div>}
 <div className="row"><button className="btn outline">Cambiar contraseña</button></div></form></div>
}

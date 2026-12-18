import {createRoot} from 'react-dom/client'
import {useEffect,useState} from 'react'
import {ArrowRight,Eye,EyeOff,LockKeyhole,ArrowLeft} from 'lucide-react'
import {Logo,ErrorMsg,Spinner} from './ui'
import Console from './admin/console'
import {request} from './admin/account'
import Catalog from './catalog'
import './globals.css'
import './rdr.css'
import './login.css'

const activation=location.hash.startsWith('#activar=')?location.hash.slice(9):''
if(activation)history.replaceState(null,'','/admin')
function Admin(){
 const [status,set]=useState<any>(null),[error,err]=useState(''),[busy,wait]=useState(false),[visible,see]=useState(false)
 useEffect(()=>{
  request('auth').then(set).catch(e=>err(e.message))
  const check=()=>{if(!document.hidden&&!activation)request('auth').then(x=>{if(status&&x.user?.userId!==status.user?.userId)location.reload()}).catch(()=>{})}
  document.addEventListener('visibilitychange',check)
  const t=setInterval(check,60000)
  return ()=>{document.removeEventListener('visibilitychange',check);clearInterval(t)}
 },[status?.user?.userId])
 if(!status)return <main className="loadPage">{error?<><ErrorMsg error={error}/><button className="link" onClick={()=>location.reload()}>Reintentar</button></>:<Spinner/>}</main>
 if(status.user&&!activation)return <Console user={status.user}/>
 const setup=status.setup&&!activation,create=!!activation||setup
 const missing=setup&&!status.ready
 async function submit(e:any){
  e.preventDefault()
  const vals=Object.fromEntries(new FormData(e.currentTarget))
  if(create&&vals.password!==vals.repeat)return err('Las contraseñas deben coincidir.')
  wait(true);err('')
  try{
    await request('auth',{action:activation?'activate':setup?'setup':'login',email:vals.email,password:vals.password,key:vals.key,token:activation})
    location.reload()
  }catch(e:any){err(e.message);wait(false)}
 }
 return <main className="loginPage"><div className="loginShell">
   <div className="loginPhoto"><div><p>RDR BOLIVIA</p><h2>Tu tienda<br/>en un solo lugar.</h2></div></div>
   <form className="loginForm stack" onSubmit={submit}>
    <Logo/>
    <header className="stack smallGap"><div className="row small green"><LockKeyhole size={15}/>Acceso privado</div><h1>{activation?'Crea tu contraseña':setup?'Configura RDR':'Iniciar sesión'}</h1>
    <p className="muted">{activation?'Usa el correo que figura en tu invitación.':setup?'Registra la primera cuenta propietaria.':'Ingresa con tu cuenta de administración.'}</p></header>
    {missing?<div className="hint">El responsable del alojamiento debe configurar la clave inicial de RDR.</div>:<>
    {setup&&status.hosted&&<label>Clave inicial de instalación<input type="password" name="key" required autoComplete="off" placeholder="RDR_SETUP_KEY"/></label>}
    <label>Correo electrónico<input type="email" autoComplete="username" placeholder="nombre@empresa.com" name="email" required maxLength={200}/></label>
    <label>Contraseña<span className="passwordField"><input autoComplete={create?'new-password':'current-password'} name="password" required type={visible?'text':'password'} minLength={create?12:1} maxLength={160} placeholder={create?'Mínimo 12 caracteres':'Tu contraseña'}/><button type="button" aria-label={visible?'Ocultar contraseña':'Ver contraseña'} onClick={()=>see(!visible)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button></span></label>
    {create&&<label>Repite tu contraseña<input name="repeat" type="password" autoComplete="new-password" required maxLength={160}/></label>}
    <ErrorMsg error={error}/>
    <button className="btn primary" disabled={busy}>{busy?<Spinner/>:create?'Guardar y entrar':'Entrar al panel'}<ArrowRight size={18}/></button>
    {!create&&<details className="small muted"><summary>¿Olvidaste tu contraseña?</summary><p>Pide un enlace nuevo al propietario de RDR. Si eres el propietario, usa el procedimiento de recuperación de la guía del servidor.</p></details>}
    </>}
    <a href="/" className="row link"><ArrowLeft size={16}/>Ir al catálogo</a>
   </form></div></main>
}
createRoot(document.getElementById('app')!).render(location.pathname.startsWith('/admin')?<Admin/>:<Catalog/>)

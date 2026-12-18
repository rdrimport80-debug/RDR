import {randomBytes,randomUUID,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {z} from 'zod'
import {context,db,origin,hosted,transaction} from './db.mjs'
import {baseStore} from './models'
import {digest} from './api/authz'
const derive=promisify(scrypt)
export const token=()=>randomBytes(32).toString('base64url')
const life=12*60*60
const name=hosted?'__Host-rdr':'rdr-local'
const cookie=(key)=>name+'='+key+'; Path=/; Max-Age='+(key?life:0)+'; SameSite=Strict; HttpOnly'+(hosted?'; Secure':'')
export const ok=(obj={},key)=>Response.json(obj,{headers:key!==undefined?{'set-cookie':cookie(key)}:{}})
export const fail=(why,code=400)=>Response.json({error:why},{status:code})
export const denied=()=>fail('Inicia sesión con una cuenta autorizada.',401)
export const hasOwner=()=>!!db.prepare("SELECT 1 FROM accounts WHERE role='owner'").get()
export const setupReady=()=>!hosted||(process.env.RDR_SETUP_KEY||'').length>=24
export function current(req){
 const raw=(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)
 if(!raw||raw.length!==43)return {}
 const session=digest(raw)
 const user=db.prepare('SELECT a.id AS userId,a.email,a.role FROM accounts a JOIN sessions t ON t.account=a.id WHERE t.hash=? AND t.expires>?').get(session,Date.now())
 return {user,session}
}
const salt=()=>randomBytes(18).toString('hex')
let pending=0
async function hashPass(value,s=salt()){
 if(pending>=3)throw new Error('overload')
 pending++
 try{return s+':'+(await derive(value,s,64,{N:65536,r:8,p:2,maxmem:96*1024*1024})).toString('hex')}finally{pending--}
}
const equal=(a,b)=>timingSafeEqual(Buffer.from(digest(a)),Buffer.from(digest(b)))
async function valid(value,hash){
 const compare=await hashPass(value,hash?.split(':')[0]||salt())
 return !!hash&&equal(hash,compare)
}
const attempts=new Map()
export function rate(key,max,window=900000){
 const now=Date.now()
 if(attempts.size>8000){for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k);if(attempts.size>8000)return true}
 let x=attempts.get(key)
 if(!x||x.until<=now){x={count:0,until:now+window};attempts.set(key,x)}
 return ++x.count>max
}
const slow=()=>fail('Hay demasiados intentos. Vuelve a probar en unos minutos.',429)
function issue(account){
 const value=token()
 db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now())
 db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(value),account,Date.now()+life*1000)
 return ok({ok:true},value)
}
function roster(){
 return db.prepare("SELECT a.id,a.email,a.role,a.hash IS NOT NULL AS active,i.expires FROM accounts a LEFT JOIN invites i ON a.id=i.account ORDER BY a.created").all()
}
const isMail=v=>z.string().max(200).email().safeParse(v).success
const good=p=>typeof p==='string'&&p.length>=12&&p.length<=160&&p.trim().length>=12
const weak=()=>fail('Elige una contraseña de 12 a 160 caracteres.')
export function invitation(id,duration=24*3600000){
 const raw=token()
 db.prepare('INSERT OR REPLACE INTO invites VALUES(?,?,?)').run(digest(raw),id,Date.now()+duration)
 return origin+'/admin#activar='+raw
}
export async function account(req){
 const {user,session,ip}=context.getStore()
 if(req.method==='GET')return ok({user:user||null,setup:!hasOwner(),hosted,ready:setupReady()})
 const b=await req.json()
 const email=String(b.email||'').trim().toLowerCase()
 const pw=typeof b.password==='string'?b.password:''
 if(b.action==='logout'){
   if(session)db.prepare('DELETE FROM sessions WHERE hash=?').run(session)
   if(user&&typeof b.endpoint==='string')db.prepare('DELETE FROM devices WHERE account=? AND endpoint=?').run(user.userId,b.endpoint)
   return ok({ok:true},'')
 }
 if(['setup','activate','login','password'].includes(b.action)){
  if(rate('ip:'+ip,42)||rate('mail:'+ip+':'+email,10))return slow()
  if(b.action==='setup'){
   if(hasOwner()||!setupReady()||(hosted&&!equal(String(b.key||''),process.env.RDR_SETUP_KEY)))return fail('Configuración inicial no disponible o clave incorrecta.',403)
   if(!isMail(email))return fail('Verifica tu correo.')
   if(!good(pw))return weak()
   const hash=await hashPass(pw),id=randomUUID()
   if(hasOwner())return fail('La cuenta propietaria ya existe.',409)
   return transaction(()=>{
     db.prepare("INSERT INTO accounts VALUES(?,?,'owner',?,?)").run(id,email,hash,Date.now())
     db.prepare('INSERT INTO shops (id,owner,info,revision,created) VALUES (?,?,?,?,?)').run('rdr',id,JSON.stringify(baseStore),randomUUID(),Date.now())
     return issue(id)
   })
  }
  if(b.action==='activate'){
   const id=digest(String(b.token||''))
   const find=()=>db.prepare('SELECT a.id AS uid FROM invites i JOIN accounts a ON i.account=a.id WHERE i.hash=? AND a.email=? AND i.expires>?').get(id,email,Date.now())
   if(!find())return fail('El correo o el enlace no coincide, caducó o ya fue usado.',403)
   if(!good(pw))return weak()
   const hash=await hashPass(pw)
   return transaction(()=>{
     const row=find()
     if(!row)return fail('Enlace vencido.',403)
     db.prepare('UPDATE accounts SET hash=? WHERE id=?').run(hash,row.uid)
     for(const table of ['sessions','devices','invites'])db.prepare('DELETE FROM '+table+' WHERE account=?').run(row.uid)
     return issue(row.uid)
   })
  }
  if(b.action==='login'){
   const item=db.prepare('SELECT id,hash FROM accounts WHERE email=?').get(email)
   if(!(await valid(pw,item?.hash))||!db.prepare('SELECT 1 FROM accounts WHERE id=? AND hash=?').get(item.id,item.hash))return fail('Correo o contraseña incorrectos.',401)
   attempts.delete('mail:'+ip+':'+email)
   return issue(item.id)
  }
  if(!user)return denied()
  if(!good(pw))return weak()
  const prev=db.prepare('SELECT hash FROM accounts WHERE id=?').get(user.userId)
  if(!await valid(String(b.current||''),prev?.hash))return fail('La contraseña actual es incorrecta.')
  const hash=await hashPass(pw)
  return transaction(()=>{
   if(!db.prepare('UPDATE accounts SET hash=? WHERE id=? AND hash=?').run(hash,user.userId,prev.hash).changes)return denied()
   for(const table of ['sessions','devices','invites'])db.prepare('DELETE FROM '+table+' WHERE account=?').run(user.userId)
   return issue(user.userId)
  })
 }
 if(!user||user.role!=='owner')return fail('Solo el propietario puede gestionar el equipo.',403)
 if(b.action==='team')return ok({people:roster()})
 if(b.action==='invite'){
   if(!isMail(email))return fail('Verifica el correo.')
   if(db.prepare('SELECT 1 FROM accounts WHERE email=?').get(email))return fail('El correo ya está registrado.')
   const id=randomUUID()
   return transaction(()=>{
     db.prepare("INSERT INTO accounts VALUES(?,?,'admin',NULL,?)").run(id,email,Date.now())
     return ok({people:roster(),link:invitation(id)})
   })
 }
 const target=db.prepare("SELECT * FROM accounts WHERE id=? AND role='admin'").get(String(b.id||''))
 if(!target)return fail('Usuario no disponible.')
 if(b.action==='revoke'){
   db.prepare("DELETE FROM accounts WHERE id=? AND role='admin'").run(target.id)
   return ok({people:roster()})
 }
 if(b.action==='reset'){
   return transaction(()=>{
     db.prepare("UPDATE accounts SET hash=NULL WHERE id=?").run(target.id)
     for(const table of ['sessions','devices'])db.prepare('DELETE FROM '+table+' WHERE account=?').run(target.id)
     const link=invitation(target.id)
     return ok({people:roster(),link})
   })
 }
 return fail('Operación inválida.')
}

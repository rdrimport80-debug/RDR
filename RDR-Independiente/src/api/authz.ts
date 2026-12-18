import {context,db} from '../db.mjs'
import {baseStore,type Store} from '../models'
import {createHash} from 'node:crypto'
export function digest(s:string){return createHash('sha256').update(s).digest('hex')}
export async function access(){
 const user=context.getStore()?.user
 const row=db.prepare("SELECT * FROM shops WHERE id='rdr'").get()
 const settings:Store=row?{...baseStore,...JSON.parse(row.info),id:'rdr',revision:row.revision}:baseStore
 return {user,admin:!!user,owner:user?.role==='owner',settings}
}
export function display(s:Store,admin=false,owner=false,receipt=false):Store{
 const {editors,managers,...pub}=s
 return {...pub,qr:admin||receipt?s.qr:'',bank:admin||receipt?s.bank:'',holder:admin||receipt?s.holder:'',...(admin?{managers}:{})}
}

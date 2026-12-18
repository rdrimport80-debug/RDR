import {short,summary,format, type Store,type Order} from '../../models'
const vars=process.env
export function ready(){
  return !!(vars.WA_TOKEN&&vars.WA_PHONE_ID&&vars.WA_TEMPLATE&&vars.WA_RECIPIENTS)
}
// Only notify numbers explicitly enabled by the platform operator for this shop.
export async function notify(store:Store,o:Order){
  if(!ready())return 'manual'
  const allow=vars.WA_RECIPIENTS.split(',').map(p=>p.trim())
  const targets=[...new Set([store.phone,...(store.managers||[])].filter(Boolean))]
  const authorized=targets.filter(n=>allow.includes(store.id+'='+n))
  if(!authorized.length)return 'manual'
  const params=[short(o),store.name,summary(o).slice(0,450),format(o.total),o.buyer.mode==='pickup'?'Recojo en tienda':o.buyer.mode==='local'?'La Paz · '+o.buyer.place:o.buyer.department+' - '+o.buyer.city]
  const results=await Promise.all(authorized.map(async n=>{
    try{
      const r=await fetch('https://graph.facebook.com/'+(vars.WA_VERSION||'v25.0')+'/'+vars.WA_PHONE_ID+'/messages',{
        method:'POST',signal:AbortSignal.timeout(5500),headers:{'Content-Type':'application/json','Authorization':'Bearer '+vars.WA_TOKEN},
        body:JSON.stringify({messaging_product:'whatsapp',to:'591'+n,type:'template',template:{name:vars.WA_TEMPLATE,language:{code:vars.WA_LANGUAGE||'es'},components:[{type:'body',parameters:params.map(text=>({type:'text',text:text.replace(/\s+/g,' ')}))}]}})
      })
      return r.ok&&!!((await r.json()) as {messages?:{id:string}[]}).messages?.[0]?.id
    }catch{return false}
  }))
  return results.every(Boolean)&&authorized.length===targets.length?'accepted':results.some(Boolean)?'partial':'failed'
}

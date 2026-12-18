self.addEventListener('push',event=>{
 const data=event.data?.json()||{}
 event.waitUntil(self.registration.showNotification(data.title||'RDR',{body:data.body||'Abre el panel para ver tus pedidos.',tag:data.tag,icon:'/icon-192.png',data:{url:'/admin#orders'}}))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const url=new URL('/admin#orders',location.origin).href
  const pages=await clients.matchAll({type:'window',includeUncontrolled:true})
  const page=pages.find(p=>new URL(p.url).pathname==='/admin'&&!p.url.includes('activar='))
  if(page){await page.focus();page.postMessage('orders');return}
  return clients.openWindow(url)
 })())
})

export const departments=['Cochabamba','Santa Cruz','Chuquisaca','Oruro','Potosí','Tarija','Beni','Pando']
export const categories=['Calculadoras','Tecnología','Audio','Relojes','Deportes','Hogar','Accesorios','Papelería','Otros']
export const statuses=['Pendiente','En preparación','Enviado','Entregado','Cancelado']
export const LOCAL_LIMIT=550000
export const localAllowed=(merchandise:number)=>merchandise>LOCAL_LIMIT
export type Point={name:string;address:string;hours:string;map:string}
export type Contact={label:string;phone:string;wa:boolean}
export type Social={network:string;url:string}
export type Store={id:string;name:string;phone:string;title:string;subtitle:string;cover:string;points:Point[];phones:Contact[];networks:Social[];fee:number|null;localFee:number|null;bank:string;holder:string;qr:string;revision:string;managers?:string[];editors?:string[];online:boolean}
export type Product={id:string;shop:string;name:string;price:number;image:string;photos:string[];category:string;description:string;stock:number;revision:string;visible:boolean;sku:string}
export type Line=Pick<Product,'id'|'name'|'price'|'image'|'sku'>&{qty:number}
export type Method='pickup'|'national'|'local'
export type Customer={name:string;phone:string;mode:Method;point:number;place:string;department:string;city:string;address:string;extra:string}
export type Order={id:string;shop:string;buyer:Customer;store:Store;items:Line[];total:number;shipping:number|null;created:number;status:string;note:string;notice:string;paid:boolean;revision:string}
export type Snapshot={store:Store;products:Product[];signed:boolean;admin:boolean;owner:boolean;automatic:boolean}
export const baseStore:Store={id:'rdr',name:'RDR',phone:'',title:'Catálogo RDR',subtitle:'Elige tus productos y arma tu pedido en línea.',cover:'',points:[],phones:[],networks:[],fee:null,localFee:null,bank:'',holder:'',qr:'',revision:'',managers:[],editors:[],online:false}
export const sampleItems:Product[]=([
 ['Calculadora científica','Calculadoras',110,'/calc0.webp'],
 ['Calculadora de escritorio','Calculadoras',85,'/calc1.webp'],
 ['Smartwatch Pulse X','Relojes',349,'/p0.webp'],
 ['Parlante portátil Boom','Audio',195,'/p1.webp'],
 ['Calculadora escolar','Calculadoras',35,'/calc2.webp'],
 ['Consola portátil Retro','Tecnología',279,'/p5.webp'],
 ['Audífonos inalámbricos','Audio',149,'/p3.webp'],
 ['Reloj Classic Verde','Relojes',245,'/p7.webp'],
 ['Vaso térmico Mint','Hogar',129,'/p4.webp'],
 ['Mochila City Negra','Accesorios',185,'/p8.webp']
] as const).map(([name,category,price,image],i)=>({id:'ej'+i,shop:'demo',name,price:price*100,category,description:'Artículo de ejemplo para revisar la tienda. No está a la venta.',stock:300,revision:'demo',image,photos:[],visible:true,sku:''}))
export const format=(cents:number)=>'Bs '+(cents/100).toLocaleString('es-BO',{maximumFractionDigits:2,minimumFractionDigits:cents%100===0?0:2})
export const feeLabel=(cents:number|null)=>cents===null?'Por coordinar':cents===0?'Sin costo':format(cents)
export const feeFor=(s:Store,mode:Method)=>mode==='national'?s.fee:mode==='local'?s.localFee:0
export const units=(items:Line[])=>items.reduce((n,i)=>n+i.qty,0)
export const cost=(items:Line[])=>items.reduce((n,i)=>n+i.qty*i.price,0)
export const summary=(o:Order)=>o.items.map(i=>i.qty+' × '+i.name+(i.sku?' ('+i.sku+')':'')).join(', ')
export const destination=(b:Customer)=>b.mode==='pickup'?'Recojo · '+b.address:b.mode==='local'?'La Paz · '+b.place+' · '+b.address:['Envío nacional',b.department,b.city,b.address].join(' · ')
export const short=(o:Order)=>'#'+o.id.slice(0,8).toUpperCase()
export const pickupLabel=(p:Point)=>[p.name,p.address,p.hours].filter(Boolean).join(' · ')
export const checklist=(s:Store,ps:Product[])=>[
  {id:'products',text:'Publica un producto con stock',ok:ps.some(p=>p.visible&&p.stock>0)},
  {id:'payment',text:'Configura el QR bancario',ok:!!(s.qr&&s.holder&&s.bank)},
  {id:'delivery',text:'Agrega un punto de recojo',ok:s.points.length>0},
  {id:'contact',text:'Registra el WhatsApp de ventas',ok:!!s.phone}
]

import {build} from 'esbuild'
import {readFileSync,writeFileSync,copyFileSync,existsSync,mkdirSync} from 'node:fs'
const options={bundle:true,legalComments:'eof',logLevel:'warning',define:{'process.env.NODE_ENV':'"production"'}}
await build({...options,entryPoints:['src/client.tsx'],platform:'browser',format:'esm',target:'es2020',external:['/*.woff2','/*.webp'],jsx:'automatic',minify:true,outfile:'web/app.js'})
// Usar la API moderna de URL en la copia incluida de web-push (MPL 2.0).
const pushURL={name:'modern-url',setup(b){
 b.onLoad({filter:/web-push-lib[.]js$/},({path})=>{
   const source=readFileSync(path,'utf8').replaceAll('url.parse(','new URL(').replace('httpsOptions.path = urlParts.path;', 'httpsOptions.path = urlParts.pathname + urlParts.search;')
   return {contents:source,loader:'js'}
 })
}}
await build({...options,plugins:[pushURL],entryPoints:['src/server.mjs'],platform:'node',target:'node24',format:'esm',banner:{js:"import {createRequire as loadModule} from 'node:module'; const require=loadModule(import.meta.url);"},loader:{'.sql':'text'},outfile:'server.mjs'})
mkdirSync('licenses',{recursive:true})
for(const name of Object.keys(JSON.parse(readFileSync('package-lock.json')).packages).filter(x=>x&& !x.includes('@esbuild/'))){
 const p=['LICENSE','LICENSE.md','LICENSE.txt','LICENSE-MIT.txt','LICENSE-MIT','license','License','license.md'].find(n=>existsSync(name+'/'+n))
 if(p)copyFileSync(name+'/'+p,'licenses/'+name.slice(13).replaceAll('/','-')+'.txt')
 else if(name!=='node_modules/http_ece')console.warn('Comprobar licencia',name)
}

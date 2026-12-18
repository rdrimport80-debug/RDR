import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,chownSync} from 'node:fs'
import {resolve} from 'node:path'
import {AsyncLocalStorage} from 'node:async_hooks'
import schema from './initial.sql'
export const context=new AsyncLocalStorage()
const cfg=process.env
export const port=Number(cfg.PORT||3100)
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Puerto no válido')
const railway=!!cfg.RAILWAY_ENVIRONMENT_ID
const address=(cfg.RDR_ORIGIN||(cfg.RAILWAY_PUBLIC_DOMAIN?'https://'+cfg.RAILWAY_PUBLIC_DOMAIN:'')).replace(/\/$/,'')
export const hosted=!!address||railway||cfg.RDR_HOSTED==='1'
export const origin=hosted?address:'http://127.0.0.1:'+port
if(address&&(!address.startsWith('https://')||new URL(address).origin!==address))throw Error('RDR_ORIGIN debe ser el origen HTTPS sin ruta.')
if(railway&&!cfg.RAILWAY_VOLUME_MOUNT_PATH)throw Error('Monta un volumen en /data antes de usar RDR en Railway.')
const dir=resolve(cfg.RAILWAY_VOLUME_MOUNT_PATH||cfg.RDR_DATA_DIR||'datos')
mkdirSync(dir,{recursive:true,mode:0o700})
if(cfg.RDR_DROP_ROOT==='1'&&process.getuid?.()===0){
 if(dir!=='/data')throw Error('El contenedor requiere el volumen /data.')
 chownSync(dir,1000,1000)
 process.setgroups([]);process.setgid(1000);process.setuid(1000)
}
export const db=new DatabaseSync(resolve(dir,'tienda.sqlite'))
db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL;')
export function transaction(fn){
 db.exec('BEGIN IMMEDIATE')
 try{const val=fn();db.exec('COMMIT');return val}catch(e){db.exec('ROLLBACK');throw e}
}
if(!db.prepare('PRAGMA user_version').get().user_version)transaction(()=>{
 db.exec(schema)
 db.exec(`
 CREATE TABLE accounts(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,role TEXT CHECK(role IN ('owner','admin')) NOT NULL,hash TEXT,created INTEGER NOT NULL);
 CREATE UNIQUE INDEX single_owner ON accounts(role) WHERE role='owner';
 CREATE TABLE invites(hash TEXT PRIMARY KEY,account TEXT UNIQUE NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,expires INTEGER NOT NULL);
 CREATE TABLE sessions(hash TEXT PRIMARY KEY,account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,expires INTEGER NOT NULL);
 CREATE TABLE files(id TEXT PRIMARY KEY,mime TEXT NOT NULL,bytes BLOB NOT NULL);
 CREATE TABLE config(name TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE devices(endpoint TEXT PRIMARY KEY,account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,sub TEXT NOT NULL,created INTEGER NOT NULL,lastResult TEXT);
 CREATE TABLE outbox(id INTEGER PRIMARY KEY,device TEXT NOT NULL REFERENCES devices(endpoint) ON DELETE CASCADE,orderId TEXT NOT NULL REFERENCES orders(id),attempts INTEGER DEFAULT 0,next INTEGER NOT NULL,UNIQUE(device,orderId));
 PRAGMA user_version=1;`)
})
function query(sql,args){
 const raw=db.prepare(sql)
 return {bind:(...values)=>query(sql,values),all:()=>({results:raw.all(...args)}),first:k=>{const x=raw.get(...args);return k?x?.[k]??null:x??null},run:()=>({meta:raw.run(...args)})}
}
export const env={DB:{prepare:sql=>query(sql,[]),batch:ops=>transaction(()=>ops.map(op=>op.run()))},BUCKET:{
 get(id){const file=db.prepare('SELECT mime,bytes FROM files WHERE id=?').get(id);return file?{body:file.bytes,httpMetadata:{contentType:file.mime}}:null},
 put(id,bytes,options){db.prepare('INSERT INTO files VALUES(?,?,?)').run(id,options.httpMetadata.contentType,new Uint8Array(bytes))}
}}

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { onRequest as studio } from '../functions/api/studio/[[path]].js';
import { onRequest as radar } from '../functions/api/radar/[[path]].js';
const sqlite=new DatabaseSync(':memory:');const db={prepare(sql){let vals=[];return {bind(...v){vals=v;return this},run(){return sqlite.prepare(sql).run(...vals)},first(){return sqlite.prepare(sql).get(...vals)||null},all(){return {results:sqlite.prepare(sql).all(...vals)}}}},batch(stmts){return stmts.map(s=>s.run())}};const key='x'.repeat(40), env={STUDIO_DB:db,STUDIO_ADMIN_KEY:key,ASSETS:{fetch:async()=>new Response('[]')}};
async function call(handler,path,method='GET',data=null,cookie='',admin=false){const url='https://test.local/api/'+path;const headers={Origin:'https://test.local','Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...(admin?{Authorization:'Bearer '+key}:{})};return handler({request:new Request(url,{method,headers,...(method==='POST'?{body:JSON.stringify(data||{})}:{})}),env})}
let r=await call(studio,'studio/admin/setup','POST',{},'',true);assert.equal(r.status,200);
async function newAccount(email,name){let x=await call(studio,'studio/admin/accounts','POST',{email,name,brand:name},'',true);assert.equal(x.status,201);return await x.json()}
const a=await newAccount('a@example.com','Alfa'),b=await newAccount('b@example.com','Beta');
async function login(email,code){const x=await call(studio,'studio/login','POST',{email,code});assert.equal(x.status,200);return x.headers.get('set-cookie').split(';')[0]}
const ca=await login('a@example.com',a.code), cb=await login('b@example.com',b.code);
r=await call(radar,'radar/create','POST',{name:'Alfa',brand:'Alfa',email:'a@example.com',instagram:'@alfa',consent:true},ca);assert.equal(r.status,201);const lead=await r.json();
r=await call(radar,'radar/read','POST',{useAccount:true},ca);assert.equal(r.status,200);assert.equal((await r.json()).result.brand,'Alfa');
r=await call(radar,'radar/read','POST',{useAccount:true},cb);assert.equal(r.status,404);
r=await call(radar,'radar/read','POST',{token:lead.token});assert.equal(r.status,200);
r=await call(studio,'studio/session','GET',null,ca);assert.equal(r.status,200);assert.equal((await r.json()).brand,'Alfa');
r=await call(studio,'studio/admin/report','POST',{id:a.id,title:'Radar aprovado',summary:'Teste'},'',true);assert.equal(r.status,200);
r=await call(studio,'studio/session','GET',null,ca);assert.equal((await r.json()).report.title,'Radar aprovado');r=await call(studio,'studio/session','GET',null,cb);assert.equal((await r.json()).report,null);
console.log('Integração isolada: cadastro, login, vínculo do Radar, bloqueio entre contas e preservação da entrega existente: OK.');

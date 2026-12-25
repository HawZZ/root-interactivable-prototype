'use strict';
const CodeDesk=(()=>{
const check=(ok,msg)=>{if(!ok)throw Error(msg)},copy=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>stable(a)===stable(b);
function stable(value){return JSON.stringify(value,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x)}
const visible=s=>s.batches.filter(b=>s.factories.some(f=>f.id===b.factory&&f.scope));

const now=()=>new Date(Date.now()+28800000).toISOString().slice(0,19).replace('T',' ');
function code(f,n){
 const u=n.toString(36).toUpperCase().padStart(8,'0');
 let v=-1;
 for(const c of '2|B5|'+f+'|'+u){
  v^=c.charCodeAt(0);
  for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0)
 }
 return f+(((~v)>>>0)%1296).toString(36).toUpperCase().padStart(2,'0')+u
}
const valid=t=>typeof t==='string'&&t.includes('{code}')&&!/[{}]/.test(t.replace('{code}',''));
const print=(t,c)=>t.replace('{code}',c);
const perms={'联合演示':'设置 申请 下载 重发 检测 查账 报告','申请人员':'申请','查账人员':'查账','报告人员':'报告','查账与报告':'查账 报告','下载与查账':'下载 查账 报告','已撤权':''};
const can=(s,a)=>perms[s.role]?.split(' ').includes(a);
const access=(s,a,b)=>check(can(s,a)&&(!b||s.factories.some(f=>f.id===b.factory&&f.scope)),'批次不存在或无权访问');
const eligible=s=>s.factories.filter(f=>f.reserved&&f.scope&&f.on&&/^[A-Z0-9]$/.test(f.f)&&s.factories.filter(x=>x.on&&x.f===f.f).length===1);
function format(s,id,name,t,on){
 access(s,'设置');name=name.trim();check(name&&!s.formats.some(f=>f.id!==id&&f.name===name),'格式名称不能为空或重复');
 check(valid(t),'请保留且仅保留一个 {code}，代表完整 11 位编码');
 let f=s.formats.find(x=>x.id===id);
 if(!f){f={id:'M'+(s.formats.length+1),v:0};s.formats.push(f)}
 Object.assign(f,{name,t,on,v:f.v+1,at:now(),by:'演示管理员'});return f
}
function product(s,p){
 access(s,'设置');check(p.name.trim()&&p.id.trim()&&p.sku.trim()&&!s.products.some(x=>x.id===p.id),'请补全资料并使用新产品编码');
 s.products.push({id:p.id,name:p.name,sku:p.sku})
}
const capacity=s=>Math.min(10000,36**8-1-s.seq);
const columns=['批次类型','批次号','产品编码','SKU','工厂码','印刷格式名称','批内序号','完整编码','展示号','印刷内容','校验状态','状态截至时间'];
function recipients(raw){
 check(typeof raw==='string'&&raw.trim(),'请填写工厂邮箱');
 const set=new Map();
 for(const part of raw.split(',')){
  const email=part.trim(),[local]=email.split('@');
  check(email.length<=254&&local.length<=64&&!/^[.]|[.]$|[.][.]/.test(local)&&/^[a-z0-9.!#$%&'*+\/=?^_{}|~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(email),'工厂邮箱格式错误，请用半角逗号分隔有效邮箱，不能留空项');
  if(!set.has(email.toLowerCase()))set.set(email.toLowerCase(),email)
 }
 return [...set.values()]
}
function apply(s,q,mode=''){
 access(s,'申请');
 const id=String(q.batchNo??'').trim(),addresses=recipients(q.emails);
 check(id&&!/[\x00-\x1f]/.test(id),'请填写有效的批次号');
 q={...q,batchNo:id,emails:addresses.join(',')};
 check(!s.batches.some(x=>x.id===id),'批次号不可用，请核对后重新填写');
 let f=eligible(s).find(x=>x.id===q.factory&&x.f===q.f);
 check(f,'工厂编码已变更或不可用，请重新选择 1 位工厂编码');
 let m=s.formats.find(x=>x.id===q.mid&&x.on&&x.v===q.v);
 check(m,'印刷格式已变更，请重新选择并预览');
 let p=s.products.find(x=>x.id===q.pid);
 check(p,'请选择产品');
 check(Number.isInteger(q.n)&&q.n>0&&q.n<=10000,'单批数量须为 1～10,000 的整数');
 check(q.n<=capacity(s),'编码容量不足，当前可申请 '+capacity(s));
 // Build entirely off-state. A failed attempt leaves no rows, batch, mail or consumed sequence.
 const existing=new Set(),texts=new Set();
 for(const batch of s.batches)for(const row of batch.rows){
  existing.add(row.c);texts.add(row.raw)
 }
 let rows=[],seq=s.seq;
 while(rows.length<q.n){
  check(seq<36**8-1,'可用编码不足，未创建批次');
  const c=code(q.f,++seq),raw=print(m.t,c);
  if(existing.has(c)||texts.has(raw))continue;
  rows.push({i:rows.length+1,c,raw});existing.add(c);texts.add(raw);
  check(mode!=='fail','整批生成失败，未创建批次，未发送邮件')
 }
 const b={id,factory:f.id,plant:f.name,q:copy(q),m:copy(m),p:copy(p),n:q.n,at:now(),rows,logs:[],mail:addresses.map(email=>({email,attempts:0}))};
 s.seq=seq;s.batches.unshift(b);
 b.mail.forEach((addr,i)=>sendMail(b,addr,mode==='mail'&&i===0));
 return b
}
function lookup(s,type,id,act){
 let b=s.batches.find(x=>x.id===id);access(s,act,b);
 check(b,'批次不存在或无权访问');check(type==='消耗品','批次类型不符');return b
}
function sendMail(b,m,fail){
 m.at=now();m.attempts++;m.status=fail?'发送失败':'已发送';
 (m.history??=[]).push({at:m.at,status:m.status,reason:fail?'模拟邮件服务投递失败':''});
}
function resend(s,b,m){
 access(s,'重发',b);check(b.mail.includes(m)&&m.status==='发送失败','该地址暂不可重试');sendMail(b,m,false)
}
function mailState(b){
 const sent=b.mail.filter(m=>m.status==='已发送').length;
 return sent===b.mail.length?'已发送':sent?'部分失败':'发送失败'
}
function payload(s,b){
 access(s,'下载',b);
 const at=now();
 return b.rows.map(r=>['消耗品',b.id,b.p.id,b.p.sku,b.q.f,b.m.name,r.i,r.c,r.c.slice(-6),r.raw,r.ok?'已通过 · 禁止重印':'未通过',at])
}
function codeLog(b,i){return b.logs.filter(l=>l.i===i&&!l.retry&&['成功','重复'].includes(l.result))}
function scan(s,b,key,items,caller='甲',type='消耗品'){
 access(s,'检测',b);
 check(b&&s.batches.includes(b)&&type==='消耗品'&&typeof key==='string'&&key.trim()&&Array.isArray(items)&&items.length&&items.every(e=>e&&typeof e.event==='string'&&e.event.trim()&&typeof e.raw==='string'),'请求结构或类型错误');
 let ns=[b.factory,caller],rid=JSON.stringify([...ns,key]),req=s.requests[rid],sig=stable([b.id,type,items]);
 const requestedAt=now();
 const index=new Map(b.rows.map(r=>[r.raw,r]));
 function log(e,result,reason,retry=false){
  const alias=(kind,value)=>{
   const tokens=b.aliases??={},ids=tokens[kind]??={};
   const id=JSON.stringify([caller,value]);
   if(!ids[id]){const count=tokens.next??={};count[kind]=(count[kind]||0)+1;ids[id]=kind+'-'+count[kind]}
   return ids[id]
  }
  b.logs.push({i:e.i,eventRef:alias('E',e.event),requestRef:alias('R',key),at:requestedAt,time:e.time||'',result,reason,retry})
 }
 if(req){
  if(req.sig!==sig){items.forEach(e=>log({...e,i:null},null,'请求内容冲突'));throw Error('请求内容冲突')}
  req.out.forEach(e=>log(e,e.result,'原请求重传',true));
  return req.out.map(e=>({...e,retry:true}))
 }
 const out=[];
 for(const e of items){
  const eid=stable([...ns,e.event]),serial=stable([b.id,type,e]),old=s.events[eid];
  if(old&&old.serial===serial){
   const rec={...old.record,retry:true};
   log(rec,rec.result,'原事件重传',true);out.push(rec);continue
  }
  const row=!old&&e.raw.trim()?index.get(e.raw):null;
  let result,reason='';
  if(old){result='未知';reason='事件内容冲突'}
  else if(!e.raw.trim()){result='未知';reason='无有效扫码原文'}
  else if(!row){result='查不到编码';reason='本批无完全匹配的印刷内容'}
  else if(row.ok){result='重复';reason='该码已校验成功'}
  else result='成功';
  const rec={event:e.event,i:row?.i,time:e.time||'',at:requestedAt,result,reason};
  if(result==='成功')row.ok={at:requestedAt};
  if(!old)s.events[eid]={serial,record:rec};
  log(rec,result,reason);out.push(rec)
 }
 s.requests[rid]={sig,out};return copy(out)
}
const auditTime=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d)?$/.test(x)?x:'—';
function stats(b){return {n:b.n,v:b.rows.filter(r=>r.ok).length}}
function range(q){check(!q.from||!q.to||q.from<=q.to,'请修正起止时间')}
function search(s,b,q={}){
 access(s,'查账',b);range(q);
 return b.rows.filter(r=>(!q.code||[r.c,r.c.slice(-6)].includes(q.code))&&(!q.pass||q.pass===(r.ok?'已通过':'未通过'))&&(!q.from||r.ok?.at>=q.from)&&(!q.to||r.ok?.at<=q.to))
}
function init(seed=true){
 let s={role:'联合演示',user:'演示员',seq:910000,batches:[],formats:[],products:[{id:'B5',sku:'B5-30',name:'智能储奶袋'}],factories:[{id:'FA',name:'示例一厂',f:'A',scope:true,on:true,reserved:true},{id:'F0',name:'示例二厂',f:'0',scope:true,on:true,reserved:true},{id:'FX',name:'传统工厂',f:'1A',scope:true,on:true,reserved:true},{id:'FB',name:'未预留工厂',f:'B',scope:true,on:true,reserved:false}],requests:{},events:{}};
 format(s,'','B5 储奶袋','https://qr.momcozy.com/apps/?t=m&m=B5&d={code}',true);
 format(s,'','直接印码','{code}',true);
 if(seed){
  const b=apply(s,{factory:'FA',f:'A',mid:'M1',v:1,pid:'B5',batchNo:'CP-26001',emails:'print@example.com',n:1000});
  scan(s,b,'首轮',b.rows.slice(0,295).map(({i,raw})=>({event:'试扫-'+i,raw})));
  const again=[{event:'复扫',raw:b.rows[0].raw}];
  scan(s,b,'复检',again);scan(s,b,'复检',again)
 }
 return s
}
function across(s,q){
 access(s,'查账');range(q);
 return visible(s).filter(b=>(!q.pid||q.pid===b.p.id)&&(!q.plant||q.plant===b.factory)).flatMap(b=>search(s,b,q).map(r=>({...r,parent:b})))
}
return {visible,columns,recipients,resend,mailState,across,auditTime,init,code,can,perms,valid,print,eligible,product,format,capacity,apply,lookup,payload,codeLog,scan,stats,search,now,access}
})();
if(typeof module!=='undefined')module.exports=CodeDesk;

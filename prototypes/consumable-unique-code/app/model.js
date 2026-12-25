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
const perms={'联合演示':'设置 申请 下载 重发 检测 核销 查账 报告','申请人员':'申请','查账人员':'查账','报告人员':'报告','查账与报告':'查账 报告','下载与查账':'下载 查账 报告','已撤权':''};
const can=(s,a)=>perms[s.role]?.split(' ').includes(a);
const access=(s,a,b)=>check(can(s,a)&&(!b||s.factories.some(f=>f.id===b.factory&&f.scope)),'批次不存在或无权访问');
const eligible=s=>s.factories.filter(f=>f.scope&&f.on&&/^[A-Z0-9]$/.test(f.f)&&s.factories.filter(x=>x.on&&x.f===f.f).length===1);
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
const columns=['交付单号','批次类型','批次号','产品编码','SKU','工厂码','印刷格式名称','行标识','批内序号','完整编码','展示号','印刷内容','校验状态','状态截至时间'];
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
function apply(s,q,stage='就绪',mailFail=false){
 access(s,'申请');
 const id=String(q.batchNo??'').trim(),addresses=recipients(q.emails);
 check(id&&!/[\x00-\x1f]/.test(id),'请填写有效的批次号');
 q={...q,batchNo:id,emails:addresses.join(',')};
 const prev=s.batches.find(b=>b.q.key===q.key&&b.owner===s.user);
 if(prev){access(s,'申请',prev);check(same(prev.q,q),'提交内容与原申请不一致，请核对后重试');return prev}
 check(!s.batches.some(x=>x.id===id),'批次号不可用，请核对后重新填写');
 let f=eligible(s).find(x=>x.id===q.factory&&x.f===q.f);
 check(f,'工厂编码已变更或不可用，请重新选择 1 位工厂编码');
 let m=s.formats.find(x=>x.id===q.mid&&x.on&&x.v===q.v);
 check(m,'印刷格式已变更，请重新选择并预览');
 let p=s.products.find(x=>x.id===q.pid);
 check(p&&q.key?.trim(),'请选择产品');
 check(Number.isInteger(q.n)&&q.n>0&&q.n<=10000,'单批数量须为 1～10,000 的整数');
 check(q.n<=capacity(s),'编码容量不足，当前可申请 '+capacity(s));
 let b={id,owner:s.user,factory:f.id,plant:f.name,q:copy(q),m:copy(m),p:copy(p),n:q.n,at:now(),stage,rows:[],orders:[],logs:[],reports:[],mail:addresses.map(email=>({email,status:'待发送',attempts:0}))};
 for(let i=1;i<=q.n;i++){let serial=++s.seq;b.rows.push({i,serial,c:code(q.f,serial)})}
 s.batches.unshift(b);
 if(stage==='就绪')dispatch(b,mailFail);
 return b
}
function lookup(s,type,id,act){
 let b=s.batches.find(x=>x.id===id);access(s,act,b);
 check(b,'批次不存在或无权访问');check(type==='消耗品','批次类型不符');return b
}
const ready=b=>check(b.stage==='就绪','批次尚未就绪');
function createDelivery(b,channel,ext){
 let o={id:b.id+'-D'+(b.orders.length+1),at:now(),channel,ext,batch:b.id,ids:b.rows.map(r=>r.i),passed:b.rows.filter(r=>r.ok).map(r=>r.i)};
 b.orders.unshift(o);return o
}
function dispatch(b,fail=false){
 if(b.orders.some(o=>o.channel==='邮箱'))return;
 createDelivery(b,'邮箱','xlsx');
 b.mail.forEach((m,i)=>sendMail(b,m,fail&&i===0))
}
function sendMail(b,m,fail){
 m.at=now();m.attempts++;m.status=fail?'发送失败':'已发送';
 (m.history??=[]).push({at:m.at,status:m.status,reason:fail?'模拟邮件服务投递失败':''});
}
function resend(s,b,m){
 access(s,'重发',b);ready(b);check(!b.broken&&b.mail.includes(m)&&m.status==='发送失败','该地址暂不可重试');sendMail(b,m,false)
}
function mailState(b){
 const sent=b.mail.filter(m=>m.status==='已发送').length;
 return b.stage!=='就绪'?'待发送':sent===b.mail.length?'已发送':sent?'部分失败':'发送失败'
}
function recover(s,b,fail=false){
 access(s,'申请',b);
 if(b.stage!=='就绪'){if(!fail){b.stage='就绪';dispatch(b)}return}
 b.broken=fail
}
function deliver(s,b,ext){
 access(s,'下载',b);ready(b);check(!b.broken,'文件损坏，请重建文件');
 check(['csv','xlsx'].includes(ext),'请选择 CSV 或 XLSX');
 const o=createDelivery(b,'下载',ext);
 return o
}
function payload(s,b,o){
 access(s,'下载',b);ready(b);check(!b.broken&&b.orders.includes(o),'无法读取该文件');
 const passed=new Set(o.passed);
 return b.rows.map(r=>[o.id,'消耗品',b.id,b.p.id,b.p.sku,b.q.f,b.m.name,b.id+'-'+r.i,r.i,r.c,r.c.slice(-6),print(b.m.t,r.c),passed.has(r.i)?'已通过 · 禁止重印':'未通过',o.at])
}
function codeLog(b,i){
 return b.logs.filter(l=>l.i===i && !l.retry && (l.result==='成功'||l.result==='重复'))
}
const slot=(b,item)=>JSON.stringify([b.factory,item]);
function plan(s,b,order,i,item){
 access(s,'检测',b);ready(b);let slotId=slot(b,item);
 check(item.trim()&&b.orders.some(o=>o.id===order&&o.ids.includes(i)),'请核对本批交付单及行号');
 let old=s.plans[slotId],p={batch:b.id,order,i};check(!old||same(old,p),'已有独立排印记录，禁止覆盖');s.plans[slotId]=p
}
function scan(s,b,key,items,caller='甲',stop=Infinity,type='消耗品'){
 access(s,'检测',b);ready(b);
 check(type==='消耗品'&&key.trim()&&Array.isArray(items)&&items.length&&items.every(e=>e&&[e.event,e.item,e.order].every(t=>typeof t==='string'&&t.trim())&&typeof e.raw==='string'&&Number.isInteger(e.i)),'请求结构或类型错误');
 let ns=[b.factory,caller],rid=JSON.stringify([...ns,key]),req=s.requests[rid],sig=stable([b.id,type,items]);
 const requestedAt=now();
 let known;
 function inBatch(raw){
  if(!raw)return false;
  if(!known)known=new Set(b.rows.map(r=>r.c));
  if(known.has(raw))return true;
  const [left,right]=b.m.t.split('{code}');
  if(raw.startsWith(left)&&raw.endsWith(right)&&known.has(raw.slice(left.length,raw.length-right.length)))return true;
  try{return known.has(new URL(raw).searchParams.get('d'))}catch{return false}
 }
 function log(e,result,reason,retry=false){
  const alias=(kind,value)=>{
   const tokens=b.aliases??={},ids=tokens[kind]??={};
   const id=JSON.stringify([caller,value]);
   if(!ids[id]){const count=tokens.next??={};count[kind]=(count[kind]||0)+1;ids[id]=kind+'-'+count[kind]}
   return ids[id]
  }
  
  b.logs.push({i:e.i,eventRef:alias('E',e.event),requestRef:alias('R',key),at:requestedAt,time:e.time||'',result,reason,retry})
 }
 function inspect(e){
  let k=slot(b,e.item),first=s.units[k],p=s.plans[k],r=b.rows[e.i-1],o=b.orders.find(x=>x.id===e.order);
  const validRow=!!(o&&r&&o.ids.includes(e.i));
  const planned=p&&p.batch===b.id&&p.order===e.order&&p.i===e.i;
  const matches=r&&r.c===code(b.q.f,r.serial)&&e.raw===print(b.m.t,r.c);
  // A timestamp correction conflicts with the receipt but adds no new physical observation.
  if(!validRow||!planned||!matches){
   const observation=stable([...ns,b.id,type,e.event,e.item,e.order,e.i,e.raw]);
   const seen=s.doubts??={};
   if(!seen[observation]){
    seen[observation]=true;
    s.holds??={};s.holds[k]=true;if(first&&!first.done)first.hold=true
   }
  }
  return {k,first,r,o,validRow,planned,matches}
 }
 // Reject a changed request without applying any item. Physical doubts still block the exit.
 if(req&&req.sig!==sig){
  items.forEach(e=>{inspect(e);log(e,null,'回调请求冲突')});throw Error('回调请求冲突')
 }
 if(!req)req=s.requests[rid]={sig,out:[],slots:items.map(e=>slot(b,e.item))};
 if(req.out.length===items.length){
  items.forEach((e,i)=>log(e,req.out[i].result,'原请求重试',true));
  return {replay:true,out:copy(req.out)}
 }
 items.slice(0,req.out.length).forEach((e,i)=>log(e,req.out[i].result,'中断恢复',true));
 for(let e of items.slice(req.out.length,stop)){
  let eid=JSON.stringify([...ns,e.event]),serial=stable([b.id,type,e]),old=s.events[eid];
  let {k,first,r,o,validRow,planned,matches}=inspect(e);
  let result='',reason='';
  if(old){
   if(old.serial===serial){log(e,old.record.result,'事件重试',true);req.out.push({...old.record,replay:true});continue}
   result='未知';reason='事件内容冲突，无法确认本次检测'
  }else if(!e.raw.trim()){
   result='未知';reason='实扫内容缺失，无法判定'
  }else if(!matches&&!inBatch(e.raw)){
   result='查不到编码';reason='在当前批次未找到该编码'
  }else if(!validRow||!matches){
   result='未知';reason='编码可查，交付单、预期行或印刷内容无法核实'
  }else if(first&&(first.batch!==b.id||first.i!==e.i)){
   result='重复';reason='同件换码'
  }else if(!planned){
   result='未知';reason='排印记录缺失或不符，无法判定'
  }else if(first||r.ok){result='重复';reason=first?'同件重复':'异件同码'}
  else result='成功';

  let rec={event:e.event,key,item:e.item,i:r?.i,order:o?.id,caller,at:now(),time:e.time||'',result,reason};
  if(result==='成功'){r.ok=rec;s.units[k]={batch:b.id,i:r.i,event:e.event,caller,done:false,hold:!!s.holds?.[k]}}
  if(!old)s.events[eid]={serial,record:rec};
  log(e,result,reason);req.out.push(rec)

 }
 return {replay:false,partial:req.out.length!==items.length,out:copy(req.out)}
}
function gate(s,b,item,caller,event,action='放行'){
 access(s,'核销',b);let u=s.units[slot(b,item)];
 check(u&&u.batch===b.id&&u.caller===caller&&u.event===event,'原成功凭据不匹配');
 check(!u.done,'已放行，禁止再次放行');
 if(action==='隔离'){u.hold=true;return '已隔离'}
 const unfinished=Object.values(s.requests).some(r=>r.slots?.includes(slot(b,item),r.out.length));
 check(!unfinished,'回调尚未处理完成，请先恢复原请求');
 const pending=s.batches.some(x=>x.factory===b.factory&&Object.values(x.drafts||{}).some(list=>list.some(e=>e.item===item)));
 check(!pending,'该件有待提交扫描，请先处理队列');
 if(action==='核清'){u.hold=false;if(s.holds)delete s.holds[slot(b,item)];return '已核清，尚未放行'}
 check(!u.hold&&!s.holds?.[slot(b,item)],'异常未核清，请隔离');u.done=true;return '原件已放行一次'
}
const auditTime=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d)?$/.test(x)?x:'—';
function stats(b,unknown=false){
 return {n:b.n,deliveryUnknown:unknown,v:b.rows.filter(r=>r.ok).length,bad:b.logs.filter(l=>!l.retry&&l.result==='重复').map(l=>l.requestRef+' · '+l.eventRef+' · '+l.reason)}
}
function report(s,b){access(s,'报告',b);let x={...stats(b,b.unknown),aliases:true,at:now(),stage:b.stage};b.reports.unshift(x);return x}
function range(q){check(!q.from||!q.to||q.from<=q.to,'请修正起止时间')}
function search(s,b,q={}){
 access(s,'查账',b);range(q);
 return b.rows.filter(r=>(!q.code||[r.c,r.c.slice(-6)].includes(q.code))&&(!q.pass||q.pass===(r.ok?'已通过':'未通过'))&&(!q.from||r.ok?.at>=q.from)&&(!q.to||r.ok?.at<=q.to))
}
function init(seed=true){
 let s={role:'联合演示',user:'演示员',seq:910000,batches:[],formats:[],products:[{id:'B5',sku:'B5-30',name:'智能储奶袋'}],factories:[{id:'FA',name:'示例一厂',f:'A',scope:true,on:true},{id:'F0',name:'示例二厂',f:'0',scope:true,on:true},{id:'FX',name:'传统工厂',f:'1A',scope:true,on:true}],plans:{},units:{},requests:{},events:{}};
 format(s,'','B5 储奶袋','https://qr.momcozy.com/apps/?t=m&m=B5&d={code}',true);
 format(s,'','直接印码','{code}',true);
 if(seed){
  let b=apply(s,{key:'DEMO',factory:'FA',f:'A',mid:'M1',v:1,pid:'B5',batchNo:'CP-26001',emails:'print@example.com',n:1000}),o=b.orders[0];

  let events=b.rows.slice(0,295).map(({i,c})=>{let item='袋-'+i;plan(s,b,o.id,i,item);return {event:'试扫-'+i,item,i,order:o.id,raw:print(b.m.t,c)}});
  scan(s,b,'首轮',events);for(let e of events)gate(s,b,e.item,'甲',e.event);
  scan(s,b,'复检',[{...events[0],event:'复扫-1'}]);scan(s,b,'复检',[{...events[0],event:'复扫-1'}]);
  report(s,b)
 }
 return s
}
function across(s,q){
 access(s,'查账');range(q);
 return visible(s).filter(b=>b.stage==='就绪'&&(!q.pid||q.pid===b.p.id)&&(!q.plant||q.plant===b.factory)).flatMap(b=>search(s,b,q).map(r=>({...r,parent:b})))
}
return {visible,columns,recipients,resend,mailState,across,auditTime,init,code,can,perms,valid,print,eligible,product,format,capacity,apply,lookup,recover,deliver,payload,codeLog,plan,scan,gate,stats,report,search,now,slot,access}
})();
if(typeof module!=='undefined')module.exports=CodeDesk;

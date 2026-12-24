'use strict';
const CodeDesk=(()=>{
const check=(ok,msg)=>{if(!ok)throw Error(msg)},copy=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>stable(a)===stable(b);
function stable(value){return JSON.stringify(value,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x)}
const visible=s=>s.batches.filter(b=>s.factories.some(f=>f.id===b.factory&&f.scope));
const granted=(s,o)=>!!o&&o.owner===s.user&&(!o.key?can(s,'下载'):can(s,'领取')&&(!s.grants||s.grants.includes(o.id)));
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
const perms={'联合演示':'设置 申请 下载 领取 收妥 检测 核销 查账 报告','申请人员':'申请','查账人员':'查账','报告人员':'报告','查账与报告':'查账 报告','领码与查账':'查账 报告 领取','已撤权':''};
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
const capacity=s=>Math.min(1000,3000-s.batches.reduce((t,b)=>t+b.n,0));
function apply(s,q,stage='就绪'){
 access(s,'申请');let prev=s.batches.find(b=>b.q.key===q.key&&b.owner===s.user);
 if(prev){access(s,'申请',prev);check(same(prev.q,q),'申请编号与原申请内容不一致，请核对原申请');return prev}
 let f=eligible(s).find(x=>x.id===q.factory&&x.f===q.f);
 check(f,'工厂编码已变更或不可用，请重新选择 1 位工厂编码');
 let m=s.formats.find(x=>x.id===q.mid&&x.on&&x.v===q.v);
 check(m,'印刷格式已变更，请重新选择并预览');
 let p=s.products.find(x=>x.id===q.pid);
 check(p&&q.order.trim()&&q.key.trim(),'请选择产品并填写订单号');
 check(Number.isInteger(q.n)&&q.n>0&&q.n<=capacity(s),'数量须为正整数，当前可申请 '+capacity(s));
 let b={id:'CP-'+(26001+s.batches.length),owner:s.user,factory:f.id,plant:f.name,q:copy(q),m:copy(m),p:copy(p),n:q.n,at:now(),stage,rows:[],orders:[],logs:[],reports:[]};
 for(let i=1;i<=q.n;i++){let serial=++s.seq; b.rows.push({i,serial,c:code(q.f,serial)})}
 s.batches.unshift(b);return b
}
function lookup(s,type,id,act){
 let b=s.batches.find(x=>x.id===id);access(s,act,b);
 check(b,'批次不存在或无权访问');check(type==='消耗品','批次类型不符');return b
}
const ready=b=>check(b.stage==='就绪','批次尚未就绪');
const free=b=>b.rows.filter(r=>!r.task&&!r.ok);
function recover(s,b,fail=false){
 access(s,'申请',b);
 if(b.stage!=='就绪'){if(!fail)b.stage='就绪';return}
 b.broken=fail
}
function deliver(s,b,num,key){
 let api=num!=null;access(s,api?'领取':'下载',b);ready(b);
 let rows=b.rows;
 if(api){
  check(key?.trim(),'请输入领取请求号');
  let prior=s.batches.filter(x=>x.factory===b.factory).flatMap(x=>x.orders).find(o=>o.key===key);
  if(prior){check(granted(s,prior)&&prior.batch===b.id&&prior.ids.length===num,'请求冲突或无权恢复');return prior}
  check(!s.grants,'当前仅可恢复获权任务');rows=free(b);check(Number.isInteger(num)&&num>0&&num<=rows.length,'数量无效，当前可领 '+rows.length);rows=rows.slice(0,num)
 }else check(!b.broken,'文件损坏，请重建文件');
 let o={id:b.id+'-D'+(b.orders.length+1),at:now(),key:key||'',owner:s.user,batch:b.id,ids:rows.map(r=>r.i)};
 b.orders.unshift(o);for(let r of rows){if(api)r.task=o.id;r.pending=true}return o
}
function payload(s,b,o){
 access(s,o?.key?'领取':'下载',b);ready(b);check(b.orders.includes(o)&&granted(s,o),'无权读取该任务');
 return o.ids.map(i=>{let r=b.rows[i-1];return [o.id,'消耗品',b.id,b.q.order,b.p.id,b.p.sku,b.q.f,b.m.name,b.id+'-'+i,i,r.c,r.c.slice(-6),print(b.m.t,r.c),r.task?'已领取':'未领取',r.ok?'已通过 · 禁止重印':'未通过',now()]})
}
function ack(s,b,o,ids){
 access(s,'收妥',b);ready(b);
 check(b.orders.includes(o)&&same([...o.ids],[...ids].sort((a,z)=>a-z)),'交付单或行集合不符');
 if(o.got)return 0;o.got=now();let added=0;
 for(let i of ids){let r=b.rows[i-1];if(!r.sent){r.sent=o.got;added++}}return added
}
const slot=(b,item)=>JSON.stringify([b.factory,item]);
function plan(s,b,order,i,item){
 access(s,'检测',b);ready(b);let slotId=slot(b,item);
 check(item.trim()&&b.orders.some(o=>o.id===order&&o.got&&o.ids.includes(i)),'无法排印，请先确认交付和行号');
 let old=s.plans[slotId],p={batch:b.id,order,i};check(!old||same(old,p),'已有独立排印记录，禁止覆盖');s.plans[slotId]=p
}
function scan(s,b,key,items,caller='甲',stop=Infinity,type='消耗品'){
 access(s,'检测',b);ready(b);
 check(type==='消耗品'&&key.trim()&&Array.isArray(items)&&items.length&&items.every(e=>e&&[e.event,e.item,e.order].every(t=>typeof t==='string'&&t.trim())&&typeof e.raw==='string'&&Number.isInteger(e.i)),'请求结构或类型错误');
 let ns=[b.factory,caller],rid=JSON.stringify([...ns,key]),req=s.requests[rid],sig=stable([b.id,type,items]);
 function inspect(e){
  let k=slot(b,e.item),first=s.units[k],p=s.plans[k],r=b.rows[e.i-1],o=b.orders.find(x=>x.id===e.order);
  const received=!!(o?.got&&o.ids.includes(e.i)&&r?.sent);
  const planned=p&&p.batch===b.id&&p.order===e.order&&p.i===e.i;
  const matches=r&&r.c===code(b.q.f,r.serial)&&e.raw===print(b.m.t,r.c);
  // A timestamp correction conflicts with the receipt but adds no new physical observation.
  if(!received||!planned||!matches){
   const observation=stable([...ns,b.id,type,e.event,e.item,e.order,e.i,e.raw]);
   const seen=s.doubts??={};
   if(!seen[observation]){
    seen[observation]=true;
    s.holds??={};s.holds[k]=true;if(first&&!first.done)first.hold=true
   }
  }
  return {k,first,r,o,received,planned,matches}
 }
 // Reject a changed request without applying any item. Physical doubts still block the exit.
 if(req&&req.sig!==sig){
  items.forEach(inspect);throw Error('回调请求冲突')
 }
 if(!req)req=s.requests[rid]={sig,out:[],slots:items.map(e=>slot(b,e.item))};
 if(req.out.length===items.length)return {replay:true,out:copy(req.out)};
 for(let e of items.slice(req.out.length,stop)){
  let eid=JSON.stringify([...ns,e.event]),serial=stable([b.id,type,e]),old=s.events[eid];
  let {k,first,r,o,received,planned,matches}=inspect(e);
  let result='',reason='';
  if(old){
   if(old.serial===serial){req.out.push({...old.record,replay:true});continue}
   result='失败';reason='事件内容冲突'
  }else if(!received){result='失败';reason='无效行或交付尚未确认'}
  else if(first&&(first.batch!==b.id||first.i!==e.i)){
   result='重复';reason='同件换码'
  }else if(!planned){
   result='失败';reason='排印记录缺失或不符'
  }else if(!matches){
   result='失败';reason='实扫与预期不符'
  }else if(first||r.ok){result='重复';reason=first?'同件重复':'异件同码'}
  else result='通过';

  let rec={event:e.event,key,item:e.item,i:r?.i,order:o?.id,caller,at:now(),time:e.time||'',result,reason};
  if(result==='通过'){r.ok=rec;s.units[k]={batch:b.id,i:r.i,event:e.event,caller,done:false,hold:!!s.holds?.[k]}}
  if(!old)s.events[eid]={serial,record:rec};
  // Only local, batch-scoped references enter the ledger and snapshot.
  const alias=(kind,value)=>{
   const tokens=b.aliases??={};
   const ids=tokens[kind]??={};
   const id=JSON.stringify([caller,value]);
   return ids[id]??=(kind+'#'+(Object.keys(ids).length+1))
  }
  b.logs.push({...rec,eventRef:alias('事件',e.event),requestRef:alias('请求',key)});req.out.push(rec)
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
 return {n:b.n,i:unknown?'待核':b.rows.filter(r=>r.sent).length,v:b.rows.filter(r=>r.ok).length,pending:b.orders.filter(o=>!o.got).map(o=>o.id),bad:b.logs.filter(l=>l.result!=='通过').map(l=>(l.eventRef||'事件已遮盖')+' · '+(l.requestRef||'请求已遮盖')+' · '+l.reason)}
}
function report(s,b){access(s,'报告',b);let x={...stats(b,b.unknown),aliases:true,at:now(),stage:b.stage};b.reports.unshift(x);return x}
const status=r=>r.sent?'已签发':r.pending?'待确认':'未签发';
function range(q){check(!q.from||!q.to||q.from<=q.to,'请修正起止时间')}
function search(s,b,q={}){
 access(s,'查账',b);range(q);
 return b.rows.filter(r=>(!q.code||[r.c,r.c.slice(-6)].includes(q.code))&&(!q.issue||q.issue===status(r))&&(!q.pass||q.pass===(r.ok?'已通过':'未通过'))&&(!q.from||r.ok?.at>=q.from)&&(!q.to||r.ok?.at<=q.to))
}
function init(seed=true){
 let s={role:'联合演示',user:'演示员',seq:910000,batches:[],formats:[],products:[{id:'B5',sku:'B5-30',name:'智能储奶袋'}],factories:[{id:'FA',name:'示例一厂',f:'A',scope:true,on:true},{id:'F0',name:'示例二厂',f:'0',scope:true,on:true},{id:'FX',name:'传统工厂',f:'1A',scope:true,on:true}],plans:{},units:{},requests:{},events:{}};
 format(s,'','B5 储奶袋','https://qr.momcozy.com/apps/?t=m&m=B5&d={code}',true);
 format(s,'','直接印码','{code}',true);
 if(seed){
  let b=apply(s,{key:'DEMO',factory:'FA',f:'A',mid:'M1',v:1,pid:'B5',order:'0001208',n:1000}),o=deliver(s,b,300,'JOB-01');
  ack(s,b,o,o.ids);
  let events=b.rows.slice(0,295).map(({i,c})=>{let item='袋-'+i;plan(s,b,o.id,i,item);return {event:'试扫-'+i,item,i,order:o.id,raw:print(b.m.t,c)}});
  scan(s,b,'首轮',events);for(let e of events)gate(s,b,e.item,'甲',e.event);
  report(s,b)
 }
 return s
}
function across(s,q){
 access(s,'查账');range(q);
 return visible(s).filter(b=>b.stage==='就绪'&&(!q.pid||q.pid===b.p.id)&&(!q.plant||q.plant===b.factory)).flatMap(b=>search(s,b,q).map(r=>({...r,parent:b})))
}
return {visible,granted,across,auditTime,init,code,can,perms,valid,print,eligible,product,format,capacity,apply,lookup,recover,deliver,payload,ack,plan,scan,gate,stats,report,search,free,status,now,slot,access}
})();
if(typeof module!=='undefined')module.exports=CodeDesk;

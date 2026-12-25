'use strict';
const M=CodeDesk,$=id=>document.getElementById(id),key='consumable-review-06';
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const names=['批次申请','批次下载管理','印刷格式管理','消耗品核验记录','批次报告','产品配置管理'],icons=['📮','📥','📐','📋','📊','🧩'];
const auth=['申请','下载','设置','查账','报告','设置'];
const can=a=>M.can(s,a), id=()=>Math.random().toString(36).slice(2,10);
let missing='',s=restore(),page=0,b=M.visible(s)[0],view='',offset=0,q={},filter='',statusFilter='',detail=0;
let a={},editor=null,notes=[],text='',bad=false,tm,act={},sim={},last=null,job='',info='',pending='',tip='';
function blank(){a={key:id(),pid:s.products[0].id,kind:'消耗品',factory:'',mid:'',batchNo:'',emails:'',n:3,memo:''}}
blank();
function current(){return b&&M.visible(s).includes(b)&&s.factories.some(f=>f.id===b.factory&&f.scope)}
function restore(){
 try{
  const data=JSON.parse(localStorage.getItem(key)||'null');
  if(!data)return M.init();
  for(const batch of data.batches){
   const passed=new Map(batch.passed),ids=Array.from({length:batch.n},(_,idx)=>idx+1);
   batch.orders.forEach(o=>o.ids=ids);
   for(const snapshot of batch.reports){
    if(snapshot.i==='待核')snapshot.deliveryUnknown=true;
    delete snapshot.i;
   }
   batch.rows=ids.map(i=>({i,serial:batch.base+i,c:M.code(batch.q.f,batch.base+i),ok:passed.get(i),sent:batch.sent,pending:batch.pending}));
  }
  return data
 }catch{return M.init()}
}
function save(){
 try{
  const batches=s.batches.map(({rows,orders,...rest})=>({...rest,base:rows[0].serial-1,sent:rows[0].sent,pending:rows[0].pending,passed:rows.filter(r=>r.ok).map(r=>[r.i,r.ok]),orders:orders.map(({ids,...o})=>o)}));
  localStorage.setItem(key,JSON.stringify({...s,batches}))
 }catch{msg('浏览器存储不足，本次变更只在当前页面有效',true)}
}
function clearNotice(){clearTimeout(tm);$('toast').textContent=''}
function msg(t,err=false){clearTimeout(tm);$('toast').textContent=t;$('toast').className=err?'error':'';tm=setTimeout(()=>$('toast').textContent='',3200)}
function btn(str,fn,cls='',disabled=false){
 let n=id();act[n]=fn;return `<button data-do="${n}" class="${cls}" ${disabled?'disabled':''}>${esc(str)}</button>`
}
function field(label,html,hint=''){return `<label class="field"><span>${label}</span>${html}${hint?'<small>'+esc(hint)+'</small>':''}</label>`}
function inp(k,val='',ph='',type='text'){return `<input id="${k}" type="${type}" placeholder="${esc(ph)}" value="${esc(val)}">`}
function sel(k,ar,v,ph){return `<select id="${k}">${(ph!=null?[['',ph],...ar]:ar).map(x=>{let [i,t]=Array.isArray(x)?x:[x,x];return `<option value="${esc(i)}" ${String(i)===String(v)?'selected':''}>${esc(t)}</option>`}).join('')}</select>`}
const pill=(t,c='')=>`<span class="pill ${c}">${esc(t)}</span>`,row=(...r)=>'<div class="row">'+r.join('')+'</div>',hint=t=>'<div class="hint">'+esc(t)+'</div>',box=(t,c='')=>`<div class="call ${c}">${esc(t)}</div>`;
function table(cols,rows,empty='暂无记录'){
 return `<div class="grid"><table><thead><tr>${cols.split(' ').map(c=>'<th>'+c+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(c=>'<td class="'+(String(c).length>40&&!String(c).includes('<button')?'wrap':'')+'">'+c+'</td>').join('')+'</tr>').join('')}</tbody></table>${rows.length?'':'<div class="empty">'+empty+'</div>'}</div>`
}
function card(title,body,note){
 const n=notes.push([title,note]);
 return `<section id="area${n}" class="card"><div class="head">${title}${btn(n,()=>focusNote(n,true),'mark')}</div><div class="body">${body}</div></section>`
}
function focusNote(n,right){
 document.querySelectorAll('.lit').forEach(e=>e.classList.remove('lit'));
 for(let v of ['area','note'])$(v+n)?.classList.add('lit');
 if(!right)document.body.classList.remove('show');$(right?'note'+n:'area'+n)?.scrollIntoView({block:'center'})
}
function preview(t){return t?`<div class="preview">${M.valid(t)?'示例预览，实际编码将在申请成功后生成<code>'+esc(t)+'</code>示例原始编码　A6A0000JAG1<code>'+esc(M.print(t,'A6A0000JAG1'))+'</code>':'<span class="bad">请保留且仅保留一个 {code}，代表完整 11 位编码</span>'}</div>`:''}
const summary=x=>'<div class="nums">'+['批次数量','校验成功数'].map((t,i)=>`<div><small>${t}</small><b>${[x.n,x.v][i]}</b></div>`).join('')+'</div>'+(x.deliveryUnknown?box('交付数据源异常，交付记录待核','warn'):'');
function choose(x){missing='';b=x;q={};detail=0;offset=0;sim={};job='';last=null;info='';pending='';view=''}
function go(i,x){if(x||x===null)choose(x);page=i;editor=null;view='';text='';detail=0;offset=0;filter='';statusFilter='';window.scrollTo(0,0);draw()}
function next(t){text=t;bad=false;draw();msg(t)}
function application(){
 let ms=s.formats.filter(x=>x.on),fs=M.eligible(s),m=ms.find(x=>x.id===a.mid),other=a.kind!=='消耗品';
 let kind=`<div class="field"><span>产品类型</span><div class="radios">${['吸奶器','WIFI','兑换码','OEM','消耗品'].map(k=>`<label><input name="kind" type="radio" value="${k}" ${a.kind===k?'checked':''}>${k}</label>`).join('')}</div>${hint(other?'原类型仅供对照，未接入原有提交流程。':'非智能产品按批次生成整批编码，无需三元组。')}</div>`;
 let app=kind+(other?field('产品分类',sel('legacy',[],'','-- 请选择产品分类 --'))+field('贴片厂',sel('factory',s.factories.filter(f=>f.scope).map(f=>[f.id,f.name+'（'+f.f+'）']),a.factory,'请选择贴片厂'))+field(a.kind==='吸奶器'?'批次号（吸奶器，支持多批次）':'订单号（'+a.kind+'）',inp('oldOrder')):field('产品',sel('pid',s.products.map(x=>[x.id,x.name+' · '+x.id+' / '+x.sku]),a.pid,'请选择产品'))+
 field('印刷工厂',sel('factory',fs.map(f=>[f.id,f.name+'（'+f.f+'）']),a.factory,'请选择印刷工厂'),fs.length?'仅列出当前可用的一位工厂码。':'暂无可用的 1 位工厂编码，请联系管理员在工厂码管理中配置')+
 field('印刷格式',sel('mid',ms.map(x=>[x.id,x.name]),a.mid,'请选择印刷格式'),ms.length?'':'暂无可用印刷格式，请联系管理员配置并启用')+preview(m?.t)+
 row(field('批次号',inp('batchNo',a.batchNo,'请输入批次号')),field('批次数量 · 1～10,000',inp('n',a.n,'正整数','number').replace('<input','<input min="1" max="10000" step="1"')))+
 field('工厂邮箱',inp('emails',a.emails,'print@example.com, qa@example.com'),'必填，多个地址用半角逗号分隔。整批生成后自动发送 XLSX 附件。')+field('申请备注',inp('memo',a.memo,'选填'))+
 row(btn('提交申请',submit,'primary',!ms.length||!fs.length),btn('清空',()=>{blank();draw()})));
 const selected=M.visible(s).find(x=>x.id===view);
 const history=table('批次号 批次数量 生成状态 邮件状态 申请时间 操作',M.visible(s).map(x=>[
  esc(x.id),x.n,pill(x.stage,x.stage==='就绪'?'green':'red'),mailPill(x),x.at,
  (can('下载')?btn('批次详情',()=>go(1,x),'link'):'')+btn('本批预览',()=>{view=view===x.id?'':x.id;draw()},'link')+
  (x.stage!=='就绪'?btn(x.stage==='生成失败'?'继续生成':'刷新进度',()=>{M.recover(s,x);next('整批就绪，已自动投递')},'link'):'')
 ]));
 return card('申请信息',app,'F02 · 录入唯一批次号，单批 1～10,000 个。工厂码限一位，模板选择后预览。邮箱去重后分别投递整批文件。')+
 card('申请记录',(selected?box(selected.id+' · '+selected.m.name+' · '+selected.stage)+preview(selected.m.t):'')+history,'成功后可从批次详情查看交付进度。同一申请重试不重复建批或投递。生成失败时在原批次继续。')
}
function submit(){
 const f=M.eligible(s).find(x=>x.id===a.factory),m=s.formats.find(x=>x.id===a.mid&&x.on);
 if(!a.factory)throw Error('请选择印刷工厂');
 if(!f||f.f!==a.f){a.factory='';throw Error('工厂编码已变更或不可用，请重新选择 1 位工厂编码')}
 if(!a.mid)throw Error('请选择印刷格式');
 if(!m||m.v!==a.v){a.mid='';throw Error('印刷格式已变更，请重新选择并预览')}
 let x=M.apply(s,{...a,n:Number(a.n)},tip==='fail'?'生成失败':tip==='wait'?'生成中':'就绪',tip==='mail');tip='';blank();if(can('下载'))go(1,x);else{view=x.id;draw()}msg(x.id+' · '+(x.stage==='就绪'?'整批生成完成，邮件'+M.mailState(x):x.stage==='生成中'?'生成中':'生成失败，原批次可恢复'))
}
function formats(){
 if(editor){
  let f=editor;
  return card(f.id?'编辑印刷格式':'新增印刷格式',field('格式名称',inp('fmtName',f.name,'请输入名称'))+field('格式模板',`<textarea id="tpl" rows="3">${esc(f.t)}</textarea>`,'只允许一个 {code}，替换完整 11 位码。')+'<div id="preview">'+preview(f.t)+'</div>'+
 field('启用状态',sel('enabled',['停用','启用'],f.on?'启用':'停用'))+hint('已申请成功的批次将继续使用原印刷格式')+row(btn('保存',()=>{M.format(s,f.id,f.name,f.t,f.on);editor=null;filter='';statusFilter='';next('印刷格式已保存')},'primary'),btn('取消',()=>{editor=null;go(2)})),'F01 · 新增默认停用。格式名称去空格后唯一，模板逐字保留。预览不占号。取消放弃未保存修改。')
 }
 let list=s.formats.filter(f=>f.name.includes(filter)&&(!statusFilter||statusFilter===(f.on?'启用':'停用')));
 return card('印刷格式',row(field('格式名称',inp('filter',filter)),field('启用状态',sel('state',['启用','停用'],statusFilter,'全部')),btn('查询',()=>{filter=$('filter').value;statusFilter=$('state').value;draw()}),btn('新增格式',()=>{editor={name:'',t:'{code}',on:false};draw()},'primary'))+
 table('格式名称 格式模板 状态 更新人 更新时间 操作',list.map(f=>[esc(f.name),esc(f.t),pill(f.on?'启用':'停用',f.on?'green':'quiet'),f.by,f.at,btn('预览',()=>{view=f.id;draw()},'link')+btn('编辑',()=>{editor={...f};draw()},'link')+btn(f.on?'停用':'启用',()=>{if(f.on&&!confirm('已申请成功的批次将继续使用原印刷格式。确认停用？'))return;M.format(s,f.id,f.name,f.t,!f.on);next('状态已更新')},'link')]))+(view?preview(list.find(f=>f.id===view)?.t):''),'F01 · 管理可复用文本模板，不管理协议。停用后只影响新申请，配置权限与申请分离。')
}
function products(){
 return card('产品配置',table('产品编码 产品名称 SKU 分类',s.products.map(p=>[esc(p.id),esc(p.name),esc(p.sku),'消耗品']))+btn('新增产品配置',()=>{editor={kind:'消耗品'};draw()},'primary'),'消耗品免设备字段，既有分类规则保留。')+(editor?card('新增产品配置',field('产品分类',sel('pk',['消耗品','兑换码'],editor.kind))+field('产品编码',inp('pc',editor.pc))+field('产品名称',inp('pn',editor.pn))+field('SKU',inp('sku',editor.sku))+(editor.kind==='消耗品'?'':field('MAC 地址编码 · 必填',inp('mac'))+field('产品 Key · 必填',inp('pkey')))+row(btn('保存产品',()=>{M.product(s,{id:$('pc').value.trim(),name:$('pn').value.trim(),sku:$('sku').value.trim()});editor=null;next('已保存，可在批次申请选择')},'primary',editor.kind!=='消耗品'),btn('取消',()=>go(5))),'必填名称、产品编码及 SKU。演示按 B5 码制，仅更换产品资料。原分类只供对照。'):'')
}
function file(o){
 const data=[M.columns,...M.payload(s,b,o)];
 const name='消耗品唯一编码_'+b.id.replace(/[\\/:*?"<>|]/g,'_')+'.'+o.ext;
 if(o.ext==='csv'){
  const quote=x=>'"'+String(x).replaceAll('"','""')+'"';
  const csv=data.map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));a.download=name;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }else{
  const w=XLSX.utils.book_new(),sheet=XLSX.utils.aoa_to_sheet(data);
  sheet['!cols']=data[0].map((x,i)=>({wch:i===11?74:24}));XLSX.utils.book_append_sheet(w,sheet,'消耗品唯一编码');
  XLSX.writeFile(w,name,{compression:true})
 }
}
function download(ext){
 const d=M.deliver(s,b,ext);
 try{file(d)}catch(err){b.orders.shift();if(!b.orders.some(o=>o.channel==='下载')&&M.mailState(b)==='发送失败')b.rows.forEach(r=>delete r.pending);throw err}
 job=d.id;sim={caller:sim.caller};last=null;next('已发起 '+ext.toUpperCase()+' 整批下载 · '+d.id)
}
function searchBatch(){
 const code=$('findBatch').value.trim();
 if(!code){choose(null);draw();return}
 try{choose(M.lookup(s,'消耗品',code,auth[page]));draw()}
 catch(err){choose(null);missing=code;fail(err,false)}
}
function batchPick(){
 return row(field('批次号',inp('findBatch',missing||b?.id||'','输入完整批次号，如 CP-26001')),btn('查询批次',searchBatch,'primary'),btn(page===3?'全部授权批次':'重置',()=>{choose(null);draw()}))
}
function mailPill(x){
 const v=M.mailState(x);
 return pill(v,v==='已发送'?'green':v.includes('失败')?'red':'quiet')
}
function downloads(){
 if(!current()){
  const rows=missing?[]:M.visible(s);
  return card('批次下载管理',batchPick()+hint('点击批次详情，查看工厂邮箱投递结果或下载整批文件。')+
   table('批次号 产品 批次数量 校验成功数 生成状态 邮件状态 下载状态 操作',rows.map(x=>[esc(x.id),esc(x.p.name),x.n,M.stats(x).v,pill(x.stage),mailPill(x),x.orders.some(o=>o.channel==='下载')?'已下载':'未下载',btn('批次详情',()=>go(1,x),'link')])),'F03 · 按完整批次号查询，在原下载列表新增批次详情入口。只显示当前授权批次。')
 }
 const ok=b.stage==='就绪';
 const top=card('批次详情',row(btn('返回列表',()=>go(1,null)),pill(b.stage,ok?'green':'quiet'),btn('查看核验记录',()=>go(3,b),'',!can('查账')),btn('查看批次报告',()=>go(4,b),'',!can('报告')))+
  '<div class="batchId">'+esc(b.id)+'</div>'+summary(M.stats(b,b.unknown))+
  box([b.p.name+' · '+b.p.id+' / '+b.p.sku,b.plant+'（'+b.q.f+'） · '+b.m.name,b.m.t,'申请时间 '+b.at,b.q.memo||''].filter(Boolean).join('\n')),'F03 · 本批固定工厂码、产品和印刷格式。整批生成成功后自动投递。每个编码首次实扫通过计一次校验成功。');
 if(!ok)return top+card('生成进度',box(b.stage==='生成失败'?'模拟文件生成失败，未投递邮件，请在原批次继续生成。':'整批正在生成，暂不投递或下载。','warn')+btn(b.stage==='生成失败'?'继续生成':'刷新进度',()=>{M.recover(s,b);next('整批就绪，已自动投递')},'primary',!can('申请')),'F02 · 原批次补齐，不另建批次。')
 const files=card('整批下载',row(btn('下载 CSV',()=>download('csv'),'',b.broken),btn('下载 XLSX',()=>download('xlsx'),'primary',b.broken),b.broken?btn('重建文件',()=>{M.recover(s,b);next('重建完成，原码不变')},'',!can('申请')):'')+
  hint('文件包含全批 '+b.n+' 行，按批内序号排列。CSV 导入时请将编码类字段设为文本。')+
  box('已通过的编码禁止重印。请先核对最新核验记录和工厂排印记录。','warn')+
  '<details><summary>文件模板 · 14 列</summary>'+box(M.columns.map((x,i)=>(i+1)+'　'+x).join('\n'))+'</details>','F03 · 两种格式列定义一致。每次下载赋新交付单号，原单重下保留当时状态。');
 const mail=b.orders.find(o=>o.channel==='邮箱');
 const delivery=card('工厂邮箱投递',row(mailPill(b),hint('就绪后自动投递整批 XLSX，原型仅模拟发送。'))+
  table('工厂邮箱 邮件状态 最近发送时间 操作',b.mail.map(m=>[esc(m.email),pill(m.status,m.status==='已发送'?'green':'red'),m.at,m.status==='发送失败'&&can('重发')?btn('重试发送',()=>{M.resend(s,b,m);next('已向该邮箱重新投递原附件')},'link',b.broken):'—']))+
  '<details><summary>投递记录与邮件预览</summary>'+
  box('主题　消耗品唯一编码｜批次 '+b.id+'｜共 '+b.n+' 个\n批次 '+b.id+' 的消耗品唯一编码已生成，共 '+b.n+' 个。请核对附件中的交付单号 '+mail.id+' 和整批行数，确认收妥后按「印刷内容」列排印。请先核对工厂印刷记录，已通过的编码禁止重印。')+
  table('工厂邮箱 尝试 时间 结果 原因',b.mail.flatMap(m=>(m.history||[]).map((h,i)=>[esc(m.email),i+1,h.at,h.status,h.reason||'—'])))+'</details>'+
  row(btn('查看邮件附件',()=>file(mail),'link',b.broken),hint('下载模拟附件，不产生新交付单。')),'F03 · 每个地址分别发送同一附件。失败只重试对应地址，邮件已发送不等于工厂已收妥。');
 return top+files+delivery+card('交付记录',table('交付单号 渠道 格式 行数 生成时间 收妥状态 操作',b.orders.map(o=>[esc(o.id),o.channel,o.ext.toUpperCase(),o.ids.length,o.at,pill(o.got?'已收妥':'待确认',o.got?'green':'quiet'),o.channel==='下载'?btn('重下原单',()=>file(o),'link',b.broken):'—'])),'F03 · 每次交付单独记录，重发和下载不影响校验成功数。收妥、实扫与出口操作见右栏工厂模拟。')
}
function batch(){
 if(page===1)return downloads();
 let pick=batchPick();
 if(missing)return card('批次查询',pick+box('批次不存在或无权访问','warn'),'请核对批次号与授权范围。');
 if(page===3&&!current())return card('按批次查询',pick,'输入批次号拉取整批明细，可切到全部授权批次继续筛选。')+records();
 if(!current())return card('选择批次',pick+box('请输入有权查看的批次号'),'按批次查找，跨厂不可见。');
 const x=M.stats(b,b.unknown);
 let top=card('批次概况',pick+summary(x)+box([b.p.name,b.plant,b.m.name,b.stage].join(' · '))+hint('统计截至 '+M.now()+'（北京时间）。明细筛选不改变整批汇总。'),'F05 · 按完整批次号查本批，展示批次数量和校验成功数，筛选明细不改变汇总。');
 if(page===4)return top+card('批次报告',row(btn('生成批次报告',()=>{M.report(s,b);view=0;next('已生成独立快照')},'primary'),hint('按平台确认时间统计，后续补报不修改历史。'))+
 table('报告序号 统计截止时间 批次数量 校验成功数 操作',b.reports.map((r,i)=>['#'+(b.reports.length-i),r.at,r.n,r.v,btn('查看快照',()=>{view=i;draw()},'link')])),'F05 · 手动生成，不做群推。来源异常时对应指标标待核，保留可确认值。')+
 (b.reports[view]?snapshot(b.reports[view]):'');
 return top+records()
}
function snapshot(r){
 return card('报告快照 · '+b.id,box(b.p.name+' · '+b.plant+' · '+r.stage+'\n生成及统计截止 '+r.at+'（北京时间）')+summary(r)+box('待确认交付　'+(r.deliveryUnknown?'待核':(can('下载')?r.pending.join('、'):r.pending.length+' 单')||'无')+'\n异常记录　'+(r.bad.length&&!r.aliases?'旧记录已遮盖':r.bad.join('、')||'无'))+btn('关闭快照',()=>{view='';draw()}),'同一截止时点的整批集合，异常明细不显示可印文本。')
}
function records(){
 if(b&&b.stage!=='就绪')return card('生成进度',box('整批尚未就绪，暂不展示逐码记录。'),'生成中或失败不提供码单。');
 let rows=b?M.search(s,b,q).map(x=>({...x,parent:b})):M.across(s,q);
 if(b&&((q.plant&&q.plant!==b.factory)||(q.pid&&q.pid!==b.p.id)))rows=[];
 let r=detail&&rows.find(x=>detail===x.i+'@'+x.parent.id);
 function search(){
  const z={code:$('findCode').value.trim(),issue:$('issue').value,pass:$('pass').value,pid:$('pFilter')?.value||'',plant:$('fFilter')?.value||''};
  for(let k of ['from','to']){let t=$(k).value.replace('T',' ');z[k]=t.length===16?t+':00':t}
  try{if(b)M.search(s,b,z);else M.across(s,z)}catch(err){msg(err.message,true);$('rangeError').textContent=err.message;return}
  q=z;offset=0;detail=0;draw()
 }
 const filters=row(field('完整编码或六位展示号',inp('findCode',q.code,'精确匹配')),field('签发状态',sel('issue',['未签发','已签发','待确认'],q.issue,'全部')),field('校验状态',sel('pass',['已通过','未通过'],q.pass,'全部')))+
 (!b?row(field('产品',sel('pFilter',s.products.map(p=>[p.id,p.name]),q.pid,'全部')),field('工厂',sel('fFilter',s.factories.filter(f=>f.scope).map(f=>[f.id,f.name]),q.plant,'全部'))):'')+
 row(...['from','to'].map((k,i)=>field('首次通过'+(i?'截止':'起始'),inp(k,q[k]?.replace(' ','T'),'','datetime-local').replace('<input','<input step="1"'))),btn('查询',search,'primary'),btn('重置筛选',()=>{q={};offset=0;detail=0;draw()}))+'<p id="rangeError" class="bad"></p>';
 const list=table((b?'':'批次号 产品 工厂 ')+'批内序号 编码（遮盖） 展示号 签发状态 校验状态 首次通过时间 操作',rows.slice(offset,offset+10).map(x=>[
  ...(b?[]:[esc(x.parent.id),esc(x.parent.p.name+' · '+x.parent.p.id),esc(x.parent.plant)]),x.i,esc(x.c[0]+'••••'+x.c.slice(-6)),x.c.slice(-6),M.status(x),pill(x.ok?'已通过':'未通过',x.ok?'green':'quiet'),x.ok?.at||'—',
  btn('详情',()=>{detail=x.i+'@'+x.parent.id;draw();$('area3').scrollIntoView({block:'start'})},'link')]),'暂无符合条件的编码');
 const pages=Math.max(1,Math.ceil(rows.length/10));
 function move(n){if(!Number.isInteger(n)||n<1||n>pages)throw Error('请输入有效页码');offset=(n-1)*10;detail=0;draw()}
 const pager='<div class="pager"><span>命中 '+rows.length+' 条</span>'+btn('上一页',()=>move(offset/10),'',!offset)+(offset/10+1)+' / '+pages+btn('下一页',()=>move(offset/10+2),'',offset+10>=rows.length)+(pages>2?inp('pageNo','','页码','number')+btn('跳转',()=>move(Number($('pageNo').value))):'')+'</div>';
 let result=card('编码明细',filters+hint('北京时间，含起止秒。每页 10 条，点击详情查看每次校验请求。')+list+pager,'F05 · 按完整批次号定位，短号同尾分行。每条记录提供交付与校验请求日志，重置筛选保留批次。');
 if(!r)return result;
 const logs=r.parent.logs.filter(l=>l.i===r.i);
 const facts=[r.parent.id+' · 第 '+r.i+' 行 · '+r.parent.p.name+' · '+r.parent.plant,'行标识　'+r.parent.id+'-'+r.i+'　展示号　'+r.c.slice(-6),'首次通过　'+(r.ok?.at||'—'),'交付　'+r.parent.orders.map(o=>(can('下载')?o.id+' ':'')+o.channel+(o.got?' 已收妥':' 待确认')).join('、')];
 return result+card('校验请求日志 · '+logs.length+' 条',box(facts.join('\n'))+
  '<div class="logTable">'+table('请求代号 事件代号 平台请求时间 工厂实扫时间 结果 原因',logs.slice().reverse().map(l=>[l.requestRef,l.eventRef,l.at,esc(M.auditTime(l.time)),pill(l.result,l.result==='通过'?'green':l.result==='失败'?'red':'quiet'),esc(l.reason||'—')]),'该编码暂无校验请求')+'</div>'+
  row(btn('关闭详情',()=>{detail=0;draw();$('area2').scrollIntoView()})),'F05 · 最新请求在前。首次通过只计一次，重复、失败、原请求重试与事件重放分别留痕。仅展示代号，不返回原始编号和可印内容。')
}
function lab(){
 if(!current())return hint('打开批次详情后可模拟收妥和实扫。');
 let o=b.orders.find(x=>x.id===job)||b.orders[0],i=Number(sim.ix||1);
 let out=box(b.id+'　'+b.stage);
 if(b.stage!=='就绪')return out;
 last=b.receipts?.[sim.caller||'甲']||(b.last?.caller===(sim.caller||'甲')?b.last:null);
 if(o){
 out+=field('交付单',sel('job',b.orders.map(x=>[x.id,x.id+' · '+x.channel+' '+x.ext.toUpperCase()+' · '+(x.got?'已收妥':'待确认')]),o.id));
 if(can('收妥'))out+=row(btn(o.got?'重复确认':'确认收妥',()=>{info=M.ack(s,b,o,o.ids)?'已确认整批收妥':'该交付单已确认，无需重复确认';draw()}),btn('模拟缺行',()=>M.ack(s,b,o,o.ids.slice(1))));
 if(can('检测')){
 out+=row(field('批内行号',inp('ix',i,'','number')),field('独立实物号',inp('item',sim.item||b.id+'-袋-'+i)))+row(btn('登记排印',()=>{let line=Number($('ix').value);M.plan(s,b,o.id,line,$('item').value);info='排印已固定 · '+$('item').value+' → 第 '+line+' 行';draw()}),btn('填入模拟扫码',()=>{let i=Number($('ix').value),r=b.rows[i-1];if(!r||!o.ids.includes(i))throw Error('行不属于当前交付单');sim.raw=M.print(b.m.t,r.c);draw()}))+
 field('实扫原文（可改为错码）','<textarea id="raw" rows="2">'+esc(sim.raw??'')+'</textarea>')+
 field('工厂实扫时间（可选）',inp('when',sim.when,'','datetime-local'))+row(field('事件号',inp('event',sim.event||b.id+'-E-'+i)),field('请求号',inp('rid',sim.rid||b.id+'-R-'+i)))+
 row(field('调用方',sel('caller',['甲','乙'],sim.caller||'甲')),btn('追加一件',()=>{let e=readEvent(o);queue().push(e);info='已暂存 '+queue().length+' 件';draw()}))+
 (queue().length?box('本次仅提交队列中 '+queue().length+' 项　'+queue().map(e=>e.event+' · '+e.item+' · '+e.order+' 行 '+e.i).join('、'))+btn('清空队列',()=>{queue().length=0;draw()}):'')+
 row(btn('提交实扫',()=>send(o,false),'primary'),btn('模拟丢回执',()=>send(o,true)),btn('恢复原请求',()=>retry(),'',!b.last))+
 (can('核销')?btn('找回原件凭据',()=>{let item=$('item').value,u=s.units[M.slot(b,item)];if(!u||u.batch!==b.id||u.caller!==$('caller').value||u.event!==$('event').value)throw Error('无权恢复或事件不匹配');sim.ticket={item,event:u.event,caller:u.caller};info='已恢复原件核销状态';draw()}):'')+(sim.ticket?box('原件 '+sim.ticket.item+' · 凭据 '+sim.ticket.event+(s.units[M.slot(b,sim.ticket.item)]?.done?' · 已放行':s.units[M.slot(b,sim.ticket.item)]?.hold?' · 隔离中':' · 待核销'))+row(...['出口一放行','出口二放行','隔离','核清'].map(c=>btn(c,()=>{let e=sim.ticket;if(!e||e.item!==$('item').value||e.event!==$('event').value)throw Error('请先核对原实物及事件');if(c==='核清'&&!confirm('模拟现场已核实原件、仅原码、排印一致且从未放行？'))return;info=M.gate(s,b,e.item,e.caller,e.event,c);draw()}))):'')
 }
 }
 return out
}
function queue(){
 const drafts=b.drafts??={};
 return drafts[sim.caller||'甲']??=[]
}
function readEvent(o){return {i:Number($('ix').value),time:$('when')?.value||'',item:$('item').value,order:o.id,event:$('event').value,raw:$('raw').value}}
function send(o,lost){
 let data={key:$('rid').value,items:queue().length?[...queue()]:[readEvent(o)],caller:$('caller').value,batch:b.id};
 let z=M.scan(s,b,data.key,data.items,data.caller);last=data;b.last=data;(b.receipts??={})[data.caller]=data;queue().length=0;sim.ticket=null;
 if(lost){info='结果未知，暂扣实物。请恢复原请求。';draw()}else response(z)
}
function retry(){
 if(!last||last.batch!==b.id||$('caller').value!==last.caller)throw Error('仅原调用方可恢复本次回执');
 response(M.scan(s,b,last.key,last.items,last.caller))
}
function response(z){
 sim.tickets=z.out.filter(e=>e.result==='通过'&&!e.replay);sim.ticket=sim.tickets[0];if(sim.ticket)Object.assign(sim,{item:sim.ticket.item,event:sim.ticket.event,ix:sim.ticket.i});info=(z.replay?'整单重放 · 不新增\n':'')+['通过','重复','失败','重放'].map((k,i)=>k+' '+z.out.filter(e=>i===3?e.replay:!e.replay&&e.result===k).length).join(' / ')+'\n'+z.out.map((e,i)=>(i+1)+' · '+(e.replay?'重放 ':'')+e.event+' · '+(e.i?'行 '+e.i:'无效行')+' · '+e.result+' '+e.reason).join('\n');draw()
}
function notesHTML(){
 let op=can('检测');
 let rr=`<h2>原型批注</h2><small>V0.6 · 本地模拟 · 不连接生产</small>${notes.map(([title,n],i)=>`<button class="note" id="note${i+1}" data-target="${i+1}"><b>${i+1}　${esc(title)}</b><span>${esc(n)}</span></button>`).join('')}
 <details id="roles" open><summary>评审身份与样本</summary>${row(field('当前权限',sel('role',Object.keys(M.perms),s.role)),btn('恢复示例',()=>{if(!confirm('仅重置本地模拟数据和表单？'))return;s=M.init();choose(M.visible(s)[0]);blank();tip='';go(0)}))}
 ${hint('示例批次共 1,000 个码，校验成功 295 个。单个页面操作，刷新保留已提交数据。')}${s.role==='联合演示'?row(btn(tip==='fail'?'取消失败模拟':'下批生成失败',()=>{tip=tip==='fail'?'':'fail';draw()}),btn(tip==='wait'?'取消生成中':'下批模拟生成中',()=>{tip=tip==='wait'?'':'wait';draw()}),btn(tip==='mail'?'取消邮件失败':'下批首个邮箱失败',()=>{tip=tip==='mail'?'':'mail';draw()}),current()?btn(b.unknown?'还原数据源':'交付源异常',()=>{b.unknown=!b.unknown;draw()}):'',btn(s.factories[1].scope?'撤销二厂范围':'恢复二厂范围',()=>{clearNotice();s.factories[1].scope=!s.factories[1].scope;blank();choose(M.visible(s)[0]);go(page)}),btn('切换一位码可用性',()=>{for(let f of s.factories.slice(0,2))f.on=!f.on;draw()}),page===0?btn('模拟模板变化',()=>{let m=s.formats.find(f=>f.id===a.mid);if(!m)throw Error('请先选择格式');M.format(s,m.id,m.name,m.t+'#v'+m.v,m.on);next('已模拟其他人修改模板，请提交以复核')}):'',current()&&page===1&&b.stage==='就绪'?btn('模拟重建失败',()=>{M.recover(s,b,true);draw()}):''):''}</details>`;
 return rr+(op?`<details id="factoryLab" ${page===1?'open':''}><summary>工厂接口模拟</summary>${hint('收邮件或下载 → 收妥 → 登记排印 → 填入实扫 → 回调 → 核销。多个实物先逐个追加。')}${lab()}${sim.tickets?.length>1?field('选择本次成功凭据',sel('ticket',sim.tickets.map((e,i)=>[i,e.item+' · '+e.event]),sim.tickets.indexOf(sim.ticket))):''}${info?box(info):''}</details>`:'')
}
function draw(){
 let scroll=$('notes').scrollTop,opened=$('factoryLab')?.open;act={};notes=[];
 const link=i=>btn(icons[i]+'  '+names[i],()=>go(i,i===1||i===3?null:(i===4&&!current()?M.visible(s)[0]:undefined)),i===page?'active':'',!can(auth[i]));
 $('nav').innerHTML='<h2>🔄 路特产测平台</h2><div class="off">🏠　首页</div><small>在线工具　 ▾</small><div class="off">🛠️　三元组证书工具</div><div class="off">🔑　License 工具</div><small>产测管理　 ▾</small>'+link(0)+link(1)+'<div class="off">📦　批次管理</div><div class="off">🏭　工厂码管理</div>'+link(2)+link(3)+link(4)+'<small>产品与设备　 ▾</small>'+link(5);
 let ok=can(auth[page]);
 let body=ok?[application,batch,formats,batch,batch,products][page]():box('当前无权查看，已关闭明细与历史回执。','warn');
 $('main').innerHTML='<h1>'+(ok?names[page]:'访问受限')+'</h1><p>'+(['按批次生成唯一编码，整批就绪后自动投递至工厂邮箱','按批次查看生成进度与实际交付记录','维护消耗品批次可选择的印刷内容','输入批次号查询编码明细，查看每个码的校验请求日志','按同一统计截止时间核对批次数量和校验成功数','维护产品资料，供批次申请选用'][page])+'</p>'+(text?box(text,bad?'warn':''):'')+body;
 $('notes').innerHTML=notesHTML();if(opened&&$('factoryLab'))$('factoryLab').open=true;$('notes').scrollTop=scroll;
 $('fold').textContent=innerWidth<=960?(document.body.classList.contains('show')?'返回':'批注'):document.body.classList.contains('shut')?'批注':'收起';
 save()
}
$('fold').onclick=()=>{if(innerWidth<=960){document.body.classList.remove('shut');document.body.classList.toggle('show')}else document.body.classList.toggle('shut');draw()};
document.addEventListener('click',e=>{
 let t=e.target.closest('button');if(!t||t.disabled)return;
 if(t.dataset.target){focusNote(+t.dataset.target,false);return}
 let fn=act[t.dataset.do];if(!fn)return;
 try{clearNotice();text='';info='';fn()}catch(err){fail(err,t.closest('aside'))}
});
function fail(e,side){
 if(side)info=e.message;else{text=e.message;bad=true}
 draw();msg(e.message,true);
 if(page===0&&!side){
  const id=e.message.includes('邮箱')?'emails':e.message.includes('批次号')?'batchNo':/数量|容量/.test(e.message)?'n':e.message.includes('工厂')?'factory':'mid';
  const field=$(id);if(field){field.setAttribute('aria-invalid','true');field.focus()}
 }
}
document.addEventListener('input',e=>{
 let k=e.target.id,v=e.target.value;
 if(['memo','batchNo','emails','n'].includes(k))a[k]=v;
 if(editor&&['pc','pn','sku'].includes(k))editor[k]=v;
 if(k==='fmtName')editor.name=v;
 if(k==='tpl'){editor.t=v;$('preview').innerHTML=preview(v)||box('请保留且仅保留一个 {code}，代表完整 11 位编码','warn')}
 if(['ix','item','raw','event','rid','when'].includes(k))sim[k]=v
});
document.addEventListener('change',e=>{
 let k=e.target.id,v=e.target.value;
 if(e.target.name==='kind'){a.kind=v;a.mid='';a.factory='';a.f='';a.v=0;draw()}
 if(k==='pk'){editor.kind=v;draw()}
 if(k==='enabled')editor.on=v==='启用';
 if(k==='pid'){a.pid=v;if(!M.eligible(s).some(f=>f.id===a.factory))a.factory='';draw()}
 if(k==='factory'&&e.target.tagName==='SELECT'){a.factory=v;a.f=s.factories.find(f=>f.id===v)?.f}
 if(k==='mid'){a.mid=v;a.v=s.formats.find(f=>f.id===v)?.v;draw()}
 if(k==='role'){clearNotice();
  s.role=v;blank();choose(M.visible(s)[0]);tip='';msg('身份已切换');go(auth.findIndex(can)<0?0:auth.findIndex(can))
 }
 
 if(k==='job'){job=v;sim={caller:sim.caller,ix:b.orders.find(x=>x.id===v).ids[0]};last=null;info='';draw()}
 
 if(k==='caller'){sim.caller=v;sim.ticket=null;sim.tickets=[];info='';draw()}
 if(k==='ticket'){sim.ticket=sim.tickets[+v];Object.assign(sim,{item:sim.ticket.item,event:sim.ticket.event,ix:sim.ticket.i});draw()}
 if(k==='ix'){for(let [k1,v1] of Object.entries({item:b.id+'-袋-'+v,raw:'',event:b.id+'-E-'+v,rid:b.id+'-R-'+v}))$(k1).value=sim[k1]=v1}
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='findBatch'){clearNotice();text='';searchBatch();return}if(e.key==='Escape'){if(document.body.classList.contains('show'))document.body.classList.remove('show');else if(editor){editor=null;draw()}else if(detail||view!==''){detail=0;view='';draw()}}});
if(!can(auth[page]))page=Math.max(0,auth.findIndex(can));draw();

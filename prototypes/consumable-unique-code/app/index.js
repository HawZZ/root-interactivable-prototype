'use strict';
const M=CodeDesk,$=id=>document.getElementById(id),key='consumable-review-08';
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const names=['批次申请','批次下载管理','印刷格式管理','消耗品核验记录','批次报告','产品配置管理'],icons=['📮','📥','📐','📋','📊','🧩'];
const auth=['申请','下载','设置','查账','报告','设置'];
const can=a=>M.can(s,a), id=()=>Math.random().toString(36).slice(2,10);
let missing='',s=restore(),page=0,b=M.visible(s)[0],view='',offset=0,q={},filter='',statusFilter='',detail=0;
let a={},editor=null,notes=[],text='',bad=false,tm,act={},sim={},listQuery='',info='',tip='';
function blank(){a={pid:s.products[0].id,kind:'消耗品',factory:'',mid:'',batchNo:'',emails:'',n:3,memo:''}}
blank();
function current(){return b&&M.visible(s).includes(b)&&s.factories.some(f=>f.id===b.factory&&f.scope)}
function restore(){
 try{return JSON.parse(localStorage.getItem(key))||M.init()}catch{return M.init()}
}
function save(){
 try{localStorage.setItem(key,JSON.stringify(s))}catch{msg('浏览器空间不足，本次变更仅在当前页面有效',true)}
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
const summary=x=>'<div class="nums">'+['批次数量','校验成功数'].map((t,i)=>`<div><small>${t}</small><b>${[x.n,x.v][i]}</b></div>`).join('')+'</div>';
function choose(x){missing='';b=x;q={};detail=0;offset=0;sim={};info='';view=''}
function go(i,x){if(i!==1||page!==1)listQuery='';if(x||x===null)choose(x);page=i;editor=null;view='';text='';detail=0;offset=0;filter='';statusFilter='';window.scrollTo(0,0);draw()}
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
 const history=table('批次号 批次数量 邮件状态 申请时间 操作',M.visible(s).map(x=>[
  esc(x.id),x.n,mailPill(x),x.at,
  (can('下载')?btn('批次详情',()=>go(1,x),'link'):'')+btn('本批预览',()=>{view=view===x.id?'':x.id;draw()},'link')
 ]));
 return card('申请信息',app,'F02 · 录入唯一批次号，单批 1～10,000 个。工厂码限一位，模板选择后预览。邮箱去重后分别投递整批文件。')+
 card('申请记录',(selected?box(selected.id+' · '+selected.m.name)+preview(selected.m.t):'')+history,'成功后可从批次详情查看交付进度。只有全批生成成功后才有申请记录。失败不建批。')
}
function submit(){
 const f=M.eligible(s).find(x=>x.id===a.factory),m=s.formats.find(x=>x.id===a.mid&&x.on);
 if(!a.factory)throw Error('请选择印刷工厂');
 if(!f||f.f!==a.f){a.factory='';throw Error('工厂编码已变更或不可用，请重新选择 1 位工厂编码')}
 if(!a.mid)throw Error('请选择印刷格式');
 if(!m||m.v!==a.v){a.mid='';throw Error('印刷格式已变更，请重新选择并预览')}
 const mode=tip;tip='';
 const x=M.apply(s,{...a,n:Number(a.n)},mode);
 blank();listQuery='';
 if(can('下载'))go(1,x);else{view=x.id;draw()}
 msg(x.id+' · 已生成 '+x.n+' 个码，邮件'+M.mailState(x))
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
function file(ext){
 const data=[M.columns,...M.payload(s,b)];
 const name='消耗品唯一编码_'+b.id.replace(/[\\/:*?"<>|]/g,'_')+'.'+ext;
 if(ext==='csv'){
  const quote=x=>'"'+String(x).replaceAll('"','""')+'"';
  const csv=data.map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));a.download=name;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }else{
  const w=XLSX.utils.book_new(),sheet=XLSX.utils.aoa_to_sheet(data);
  sheet['!cols']=data[0].map((x,i)=>({wch:i===9?74:24}));XLSX.utils.book_append_sheet(w,sheet,'消耗品唯一编码');
  XLSX.writeFile(w,name,{compression:true})
 }
}
function download(ext){file(ext);b.downloaded=true;next('已发起 '+ext.toUpperCase()+' 整批下载')}
function searchBatch(){
 const code=$('findBatch').value.trim();
 if(page===1){listQuery=code;choose(null);draw();return}
 if(!code){choose(null);draw();return}
 try{choose(M.lookup(s,'消耗品',code,auth[page]));draw()}
 catch(err){choose(null);missing=code;fail(err,false)}
}
function batchPick(){
 return row(field('批次号',inp('findBatch',page===1?listQuery:missing||b?.id||'','输入完整批次号，如 CP-26001')),btn('查询批次',searchBatch,'primary'),btn(page===3?'全部授权批次':'重置',()=>{listQuery='';choose(null);draw()}))
}
function mailPill(x){
 const v=M.mailState(x);
 return pill(v,v==='已发送'?'green':v.includes('失败')?'red':'quiet')
}
function downloads(){
 if(!current()){
  const rows=M.visible(s).filter(x=>!listQuery||x.id===listQuery);
  return card('批次下载管理',batchPick()+hint('输入完整批次号筛选列表，点击对应行的批次详情。')+
   table('批次号 产品 批次数量 校验成功数 邮件状态 下载状态 操作',rows.map(x=>[esc(x.id),esc(x.p.name),x.n,M.stats(x).v,mailPill(x),x.downloaded?'已下载':'未下载',btn('批次详情',()=>go(1,x),'link')]),'批次不存在或无权访问'),'F03 · 搜索仅筛选列表，返回时保留查询条件。')
 }
 const top=card('批次详情',row(btn('返回列表',()=>go(1,null)),btn('查看核验记录',()=>go(3,b),'',!can('查账')),btn('查看批次报告',()=>go(4,b),'',!can('报告')))+
  '<div class="batchId">'+esc(b.id)+'</div>'+summary(M.stats(b))+
  box([b.p.name+' · '+b.p.id+' / '+b.p.sku,b.plant+'（'+b.q.f+'） · '+b.m.name,b.m.t,'申请时间 '+b.at,b.q.memo||''].filter(Boolean).join('\n')),'F03 · 本批固定工厂码、产品和印刷格式。整批生成成功后自动投递。每个编码首次实扫通过计一次校验成功。');
 const files=card('整批下载',row(btn('下载 CSV',()=>download('csv')),btn('下载 XLSX',()=>download('xlsx'),'primary'))+
  hint('共 '+b.n+' 行。CSV 的批次号和编码类字段请按文本导入。')+
  box('文件包含全批编码，已校验成功的编码请勿重印。','warn')+
  '<details><summary>文件模板 · 12 列</summary>'+box(M.columns.map((x,i)=>(i+1)+'　'+x).join('\n'))+'</details>','F03 · 每次按批次数据导出，校验状态以导出时为准。')
 const delivery=card('工厂邮箱投递',row(mailPill(b),hint('就绪后自动投递整批 XLSX，原型仅模拟发送。'))+
  table('工厂邮箱 邮件状态 最近发送时间 操作',b.mail.map(m=>[esc(m.email),pill(m.status,m.status==='已发送'?'green':'red'),m.at,m.status==='发送失败'&&can('重发')?btn('重试发送',()=>{M.resend(s,b,m);next('已向该邮箱重新投递原附件')} ,'link'):'—']))+
  '<details><summary>投递记录与邮件预览</summary>'+
  box('主题　消耗品唯一编码｜批次 '+b.id+'｜共 '+b.n+' 个\n批次 '+b.id+' 已生成 '+b.n+' 个码，附件为整批 XLSX。请按「印刷内容」列原文印刷，已校验成功的编码请勿重印。')+
  table('工厂邮箱 尝试 时间 结果 原因',b.mail.flatMap(m=>(m.history||[]).map((h,i)=>[esc(m.email),i+1,h.at,h.status,h.reason||'—'])))+'</details>'+
  hint('邮件与下载使用同一批数据。'),'F03 · 自动向每个邮箱投递整批 XLSX，失败只重发对应地址。邮件发送情况独立于校验计数。')
 return top+files+delivery
}
function batch(){
 if(page===1)return downloads();
 let pick=batchPick();
 if(missing)return card('批次查询',pick+box('批次不存在或无权访问','warn'),'请核对批次号与授权范围。');
 if(page===3&&!current())return card('按批次查询',pick,'输入批次号拉取整批明细，可切到全部授权批次继续筛选。')+records();
 if(!current())return card('选择批次',pick+box('请输入有权查看的批次号'),'按批次查找，跨厂不可见。');
 const x=M.stats(b);
 if(page===4)return card('批次报告',pick+box(b.id+' · '+b.p.name+' · '+b.plant)+summary(x)+hint('更新于 '+M.now()+'（北京时间）')+btn('刷新统计',()=>draw()),'F05 · 显示当前整批数量和首次校验成功的不同码数。再次扫码不增加成功数。')
 const top=card('批次概况',pick+summary(x)+box([b.p.name,b.plant,b.m.name].join(' · '))+hint('明细筛选不改变整批汇总。'),'F05 · 本批每个码首次成功才计一次。');
 return top+records()
}
function records(){
 let rows=b?M.search(s,b,q).map(x=>({...x,parent:b})):M.across(s,q);
 if(b&&((q.plant&&q.plant!==b.factory)||(q.pid&&q.pid!==b.p.id)))rows=[];
 let r=detail&&rows.find(x=>detail===x.i+'@'+x.parent.id);
 function search(){
  const z={code:$('findCode').value.trim(),pass:$('pass').value,pid:$('pFilter')?.value||'',plant:$('fFilter')?.value||''};
  for(let k of ['from','to']){let t=$(k).value.replace('T',' ');z[k]=t.length===16?t+':00':t}
  try{if(b)M.search(s,b,z);else M.across(s,z)}catch(err){msg(err.message,true);$('rangeError').textContent=err.message;return}
  q=z;offset=0;detail=0;draw()
 }
 const filters=row(field('完整编码或六位展示号',inp('findCode',q.code,'精确匹配')),field('校验状态',sel('pass',['已通过','未通过'],q.pass,'全部')))+
 (!b?row(field('产品',sel('pFilter',s.products.map(p=>[p.id,p.name]),q.pid,'全部')),field('工厂',sel('fFilter',s.factories.filter(f=>f.scope).map(f=>[f.id,f.name]),q.plant,'全部'))):'')+
 row(...['from','to'].map((k,i)=>field('首次通过'+(i?'截止':'起始'),inp(k,q[k]?.replace(' ','T'),'','datetime-local').replace('<input','<input step="1"'))),btn('查询',search,'primary'),btn('重置筛选',()=>{q={};offset=0;detail=0;draw()}))+'<p id="rangeError" class="bad"></p>';
 const list=table((b?'':'批次号 产品 工厂 ')+'批内序号 编码（遮盖） 展示号 校验状态 首次通过时间 操作',rows.slice(offset,offset+10).map(x=>[
  ...(b?[]:[esc(x.parent.id),esc(x.parent.p.name+' · '+x.parent.p.id),esc(x.parent.plant)]),x.i,esc(x.c[0]+'••••'+x.c.slice(-6)),x.c.slice(-6),pill(x.ok?'已通过':'未通过',x.ok?'green':'quiet'),x.ok?.at||'—',
  btn('详情',()=>{detail=x.i+'@'+x.parent.id;draw();$('area3').scrollIntoView({block:'start'})},'link')]),'暂无符合条件的编码');
 const pages=Math.max(1,Math.ceil(rows.length/10));
 function move(n){if(!Number.isInteger(n)||n<1||n>pages)throw Error('请输入有效页码');offset=(n-1)*10;detail=0;draw()}
 const pager='<div class="pager"><span>命中 '+rows.length+' 条</span>'+btn('上一页',()=>move(offset/10),'',!offset)+(offset/10+1)+' / '+pages+btn('下一页',()=>move(offset/10+2),'',offset+10>=rows.length)+(pages>2?inp('pageNo','','页码','number')+btn('跳转',()=>move(Number($('pageNo').value))):'')+'</div>';
 let result=card('编码明细',filters+hint('北京时间，含起止秒。每页 10 条，点击详情查看成功和重复记录。')+list+pager,'F05 · 按完整批次号定位，短号同尾分行。每个码仅列成功和重复记录，重置筛选保留批次。');
 if(!r)return result;
 const logs=M.codeLog(r.parent,r.i);
 const facts=[r.parent.id+' · 第 '+r.i+' 行 · '+r.parent.p.name+' · '+r.parent.plant,'展示号　'+r.c.slice(-6),'首次成功　'+(r.ok?.at||'—')];
 return result+card('校验请求日志 · '+logs.length+' 条',box(facts.join('\n'))+
  hint('编号已脱敏。一次批量回调共用一个请求业务 ID，每次实扫有独立的扫码事件 ID。')+
  '<div class="logTable">'+table('请求业务&#32;ID 扫码事件&#32;ID 平台请求时间 工厂实扫时间 结果 原因',logs.slice().reverse().map(l=>[esc(l.requestRef),esc(l.eventRef),l.at,esc(M.auditTime(l.time)),pill(l.result,l.result==='成功'?'green':'quiet'),esc(l.reason||'—')]),'暂无成功或重复的校验记录')+'</div>'+
  row(btn('关闭详情',()=>{detail=0;draw();$('area2').scrollIntoView()})),'F05 · 仅展示成功和重复，最新在前。查不到编码、未知仅保留在接口日志。同一事件重试沿用原结果，不追加业务记录。')
}
function lab(){
 if(!current())return hint('打开批次详情后可模拟校验。');
 const queue=sim.queue??=[];
 return box('当前批次　'+b.id)+field('模拟扫码原文',`<textarea rows="3" id="raw" placeholder="粘贴完整印刷内容">${esc(sim.raw||'')}</textarea>`)+
 row(btn('填入未校验码',()=>{let r=b.rows.find(x=>!x.ok&&!queue.includes(x.raw));if(!r)throw Error('没有可用的未校验码');sim.raw=r.raw;draw()}),
 btn('填入已校验码',()=>{let r=b.rows.find(x=>x.ok);if(!r)throw Error('暂无已校验码');sim.raw=r.raw;draw()}))+
 row(btn('追加到批量',()=>{queue.push($('raw').value);sim.raw='';draw()}),
 btn('提交单次校验',()=>submitScan([$('raw').value]),'primary',!!queue.length))+
 (queue.length?box(queue.map((v,j)=>(j+1)+' · '+(v||'空白')).join('\n'))+row(btn('提交批量校验',()=>submitScan(queue),'primary'),btn('清空队列',()=>{queue.length=0;draw()})):'')
}
function submitScan(values){
 const rid='模拟-'+(s.counter=(s.counter||0)+1);
 const out=M.scan(s,b,rid,values.map((raw,j)=>({event:rid+'-'+j,raw})));
 sim.queue=[];
 info=out.map((r,j)=>(j+1)+' · '+r.result+(r.reason?' · '+r.reason:'')).join('\n');draw()
}
function notesHTML(){
 let op=can('检测')&&page===1&&current();
 let rr=`<h2>原型批注</h2><small>V0.8 · 本地模拟 · 不连接生产</small>${notes.map(([title,n],i)=>`<button class="note" id="note${i+1}" data-target="${i+1}"><b>${i+1}　${esc(title)}</b><span>${esc(n)}</span></button>`).join('')}
 <details id="roles" open><summary>评审身份与样本</summary>${row(field('当前权限',sel('role',Object.keys(M.perms),s.role)),btn('重置演示',()=>{if(!confirm('仅重置本地模拟数据和表单？'))return;s=M.init();choose(M.visible(s)[0]);blank();tip='';go(0)}))}
 ${hint('示例批次共 1,000 个码，校验成功 295 个。单个页面操作，刷新保留已提交数据。')}${s.role==='联合演示'?row(btn(tip==='fail'?'取消失败模拟':'下批生成失败',()=>{tip=tip==='fail'?'':'fail';draw()}),btn(tip==='mail'?'取消邮件失败':'下批首个邮箱失败',()=>{tip=tip==='mail'?'':'mail';draw()}),btn(s.factories[1].scope?'撤销二厂范围':'恢复二厂范围',()=>{clearNotice();s.factories[1].scope=!s.factories[1].scope;blank();choose(M.visible(s)[0]);go(page)}),btn('切换一位码可用性',()=>{for(let f of s.factories.slice(0,2))f.on=!f.on;draw()}),page===0?btn('模拟模板变化',()=>{let m=s.formats.find(f=>f.id===a.mid);if(!m)throw Error('请先选择格式');M.format(s,m.id,m.name,m.t+'#v'+m.v,m.on);next('已模拟其他人修改模板，请提交以复核')}):'') :''}</details>`;
 return rr+(op?'<details id="factoryLab" open><summary>工厂校验模拟</summary>'+hint('提交一次即模拟一次独立扫码。可重复提交相同内容，或逐条追加后批量提交。')+lab()+(info?box(info):'')+'</details>':'')
}
function draw(){
 let scroll=$('notes').scrollTop,opened=$('factoryLab')?.open;act={};notes=[];
 const link=i=>btn(icons[i]+'  '+names[i],()=>go(i,i===1||i===3?null:(i===4&&!current()?M.visible(s)[0]:undefined)),i===page?'active':'',!can(auth[i]));
 $('nav').innerHTML='<h2>🔄 路特产测平台</h2><div class="off">🏠　首页</div><small>在线工具　 ▾</small><div class="off">🛠️　三元组证书工具</div><div class="off">🔑　License 工具</div><small>产测管理　 ▾</small>'+link(0)+link(1)+'<div class="off">📦　批次管理</div><div class="off">🏭　工厂码管理</div>'+link(2)+link(3)+link(4)+'<small>产品与设备　 ▾</small>'+link(5);
 let ok=can(auth[page]);
 let body=ok?[application,batch,formats,batch,batch,products][page]():box('当前无权查看，已关闭明细。','warn');
 $('main').innerHTML='<h1>'+(ok?names[page]:'访问受限')+'</h1><p>'+(['按批次生成唯一编码，整批成功后自动投递至工厂邮箱','搜索批次，查看详情并下载整批清单','维护消耗品批次可选择的印刷内容','输入批次号查询编码明细，查看每个码的校验请求日志','按同一统计截止时间核对批次数量和校验成功数','维护产品资料，供批次申请选用'][page])+'</p>'+(text?box(text,bad?'warn':''):'')+body;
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
 if(['raw'].includes(k))sim[k]=v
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
 
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='findBatch'){clearNotice();text='';searchBatch();return}if(e.key==='Escape'){if(document.body.classList.contains('show'))document.body.classList.remove('show');else if(editor){editor=null;draw()}else if(detail||view!==''){detail=0;view='';draw()}}});
if(!can(auth[page]))page=Math.max(0,auth.findIndex(can));draw();

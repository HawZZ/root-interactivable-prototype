'use strict';
const $ = (selector, root=document) => root.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const languageList=[['en','英语'],['fr','法语'],['de','德语'],['es','西班牙语'],['it','意大利语'],['pt','葡萄牙语'],['zh-Hans','简体中文'],['zh-Hant','繁体中文'],['ja','日语'],['ar','阿拉伯语'],['id','印尼语'],['th','泰语'],['ms','马来语'],['vi','越南语'],['ru','俄语'],['fil','菲律宾语'],['ko','韩语'],['nl','荷兰语']];
const labels=Object.fromEntries(languageList), model='V3 Pro', storeKey='iot-language-package-workbench-v1';
const seedPackage=(id,name,version,type,langs,fw,hw,priority)=>({id,model,name,version,type,langs,fw,hw,priority,file:{name:id+'-'+version+'.bin',size:158720+priority*1500,url:'demo://resources/'+id+'/'+version+'.bin',checksum:('713ce5f0'+id.slice(-2).padStart(2,'0')).repeat(7).slice(0,64)}});
const range=(lo,hi,incHi=true)=>({kind:'range',lo,hi,incLo:true,incHi});
function initialState(){
 const packs=[
 seedPackage('LP-01','西欧基础语言包','2.1.0','regional',['fr','de'],[range('1.2','2.0')],null,0),
 seedPackage('LP-02','法语 H2 专用包','1.1.0','single',['fr'],[{kind:'point',value:'1.5'}],['H2'],10),
 seedPackage('LP-03','亚太基础语言包','1.3.0','regional',['ja','zh-Hant','zh-Hans'],[range('1.2','1.5',false),{kind:'point',value:'1.8'}],['H1','H3'],0),
 seedPackage('LP-04','西班牙语资源包','1.0.0','single',['es'],null,null,0),
 seedPackage('LP-05','英语资源包','1.0.0','single',['en'],null,null,0)];
 return {revision:6,history:packs.filter((_,i)=>i!==3).flatMap(p=>p.langs.map(l=>model+'|'+l)),records:packs.map((p,i)=>({id:p.id,live:i<3?p:null,draft:i===3?p:null,archived:i===4?p:null}))};
}
function readState(){try{const raw=localStorage.getItem(storeKey);return raw?JSON.parse(raw):initialState()}catch{return initialState()}}
let state=readState(), view='advanced', language='',statusFilter='',search='', selectedNote='',pendingOff='',currentEdit=null,dirtyQuery=false;
const copy=x=>JSON.parse(JSON.stringify(x));
const presentation=r=>r.draft||r.live||r.archived;
const lives=()=>state.records.filter(r=>r.live).map(r=>r.live);
let formQuery={model,lang:'fr',fw:'1.5',hw:'H2'}, lastResult=null;
const fwText=fw=>fw===null?'不限':(fw||[]).map(Engine.formatFirmware).join(' 或 ')||'待配置';
const fmtSize=n=>n>=1048576?(n/1048576).toFixed(2)+' MB':n>=1024?(n/1024).toFixed(1)+' KB':n+' B';
const lngOptions=()=>languageList.map(([k,v])=>'<option value="'+k+'">'+v+' · '+k+'</option>').join('');
const anchor=i=>'<button class="anchor" aria-label="查看批注 '+i+'" data-jump="'+i+'">'+String(i).padStart(2,'0')+'</button>';
let toastTimer;
function toast(msg){$('#toast').textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').textContent='',2600)}
function commit(next){try{localStorage.setItem(storeKey,JSON.stringify(next))}catch{return '浏览器未能保存这次变更，请检查本地存储。'}state=next;return ''}
function runQuery(){
 return Engine.query(formQuery,{models:[model,'V3'],langs:languageList.map(l=>l[0]),live:lives(),history:state.history,revision:state.revision});
}
const notes={
 list:[['语言包列表','按名称、编号、覆盖语言和状态筛选。覆盖多个语言的同一文件只占一条记录。'],['适配范围','同一包的多个固件条件满足一个即可，硬件条件同时满足才会命中。例如「1.2 ≤ 版本 < 1.5」支持 1.2，不支持 1.5。'],['发布状态与操作','编辑线上包可保存独立草稿。发布或下线会更新配置版本，APP 查询读取最新已发布配置。']],
 query:[['四项请求参数','型号、目标语言、固件和硬件都必填。硬件选“不限”的包也要求设备传入硬件版本。'],['唯一命中结果','模型、语言和两类版本均匹配后，返回优先级数值最高的包。同级冲突在发布时阻止。'],['响应详情','成功时提供包 ID、下载资源、校验值与配置版本。失败返回原因，响应中没有下载地址。']],
 editor:[['包信息与资源','上传演示文件并选择包类型与覆盖语言。单语包仅选一种，大区包至少两种。'],['固件与硬件适配','可添加单个固件版本或版本范围。硬件版本可选「不限」，也可选「指定版本」并逐行添加单个版本。'],['草稿与发布','草稿保存后可继续修改。正式发布时验证文件、版本规则与同级重叠，失败保留编辑内容和当前线上包。']],
 advanced:[['新增入口 · 设备语言包','定位至第 8 张配置卡。前 7 项沿用开发环境 V3 Pro 的顺序和配置状态。点击第 8 张卡右侧箭头，进入语言包配置。']]
};
function showNotes(){
 const ctx=currentEdit?'editor':view;
 const title={list:'新增子页 · 设备语言包',editor:'新增抽屉 · 编辑语言包',advanced:'现状对照 · 高级配置'}[ctx];
 const scope=ctx==='advanced'?'本期在「音源管理」之后追加一张入口卡。其余入口供视觉对照。':'复用高级配置子页的返回路径、表格和右侧抽屉样式。';
 $('#notes').innerHTML='<header><h2>原型批注</h2></header><div class="notes-context">'+title+'</div><p class="review-scope">'+scope+'</p>'+notes[ctx].map(([t,d],i)=>'<button class="note-card" data-pick="'+(i+1)+'"><b><em>'+('0'+(i+1))+'</em>'+t+'</b><small>'+d+'</small></button>').join('')+
 '<div class="review-tools"><strong>接口演示</strong><p>使用当前已发布配置，模拟 APP 的四字段请求。</p><button class="btn" id="openQuery">APP 查询模拟</button></div>'+
 '<details class="note-foot"><summary>现状来源与演示数据</summary><p>2026-12-07 对照 IoT Admin 开发环境 V3 Pro 的高级配置、耗材管理列表及「添加耗材」抽屉。<a href="https://iot-admin-dev.luteos.com/iot-product/detail/2041825749597954050?step=5" target="_blank" rel="noopener">查看现状页</a></p><p>包文件和地址为本地示例。18 种语言中，韩语和荷兰语用于演示补位。固件按点分数字比较。</p></details>';
 selectedNote='';
}
function highlight(num,fromProduct){
 if(fromProduct){$('.shell').classList.remove('hideNotes');$('#toggleNotes').setAttribute('aria-expanded','true')}
 else if(innerWidth<=900){$('.shell').classList.add('hideNotes');$('#toggleNotes').setAttribute('aria-expanded','false')}
 document.querySelectorAll('.lit,.note-card.sel').forEach(e=>e.classList.remove('lit','sel'));
 const target=$('[data-note="'+num+'"]',currentEdit?$('#editorHost'):view==='advanced'?$('#existingCards'):$('#workspace'));
 const card=$('[data-pick="'+num+'"]');card?.classList.add('sel');target?.classList.add('lit');
 if(!fromProduct)target?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});
 selectedNote=num;
}
function render(){
 const overview=view==='advanced';
 $('#existingCards').hidden=!overview;
 $('#workspace').hidden=overview;
 const configured=lives().length>0;$('#entryStatus').textContent=configured?'已配置':'未配置';$('#entryStatus').className='v3-state '+(configured?'v3-done':'v3-undone');
 if(overview){$('#workspace').replaceChildren();showNotes();return}
 $('#workspace').innerHTML='<div class="subcrumb"><button class="linkbtn" id="advanced">‹　返回</button><span>高级配置</span> / <b>设备语言包</b></div><div id="content"></div>';
 listView();
 showNotes();
}
function listView(){
 $('#content').innerHTML='<section class="panel"><div class="filters" data-note="1"><input aria-label="搜索语言包" placeholder="搜索包名称或编号" id="search"><select aria-label="覆盖语言" id="langFilter"><option value="">全部语言</option>'+lngOptions()+'</select><select aria-label="发布状态" id="statusFilter"><option value="">全部状态</option><option>已发布</option><option>草稿</option><option>已下线</option></select>'+anchor(1)+'<div class="grow"></div><button class="btn primary" id="create">新增语言包</button></div><div class="tablewrap"><table><thead><tr><th>语言包 / 包版本</th><th>包类型</th><th>覆盖语言</th><th data-note="2">固件适配 '+anchor(2)+'</th><th>硬件适配</th><th>优先级</th><th>状态</th><th data-note="3">操作 '+anchor(3)+'</th></tr></thead><tbody id="rows"></tbody></table></div><div class="tablefoot" id="count"></div></section>';
 $('#search').value=search;$('#langFilter').value=language;$('#statusFilter').value=statusFilter;tableRows();
}
function tableRows(){
 const sourceByFilter={'已发布':['live'],'草稿':['draft'],'已下线':['archived']};
 const display=state.records.flatMap(r=>{
   const source=(sourceByFilter[statusFilter]||['live','draft','archived']).find(k=>{
     const p=r[k];
     return p && (p.name+' '+p.id).toLowerCase().includes(search.toLowerCase()) && (!language||p.langs.includes(language));
   });
   return source?[{r,p:r[source],source}]:[];
 });
 $('#rows').innerHTML=display.map(({r,p,source})=>{const st=source==='live'?(r.draft?'已发布 · 有草稿':'已发布'):source==='draft'?'草稿':'已下线';return '<tr><td><div class="pkg"><span class="pkg-icon '+(p.type==='single'?'single':'')+'">'+(p.type==='single'?'单':'区')+'</span><div><b>'+esc(p.name||'未命名语言包')+'</b><small class="sub mono">'+esc(p.id)+' · v'+esc(p.version||'—')+'</small></div></div></td><td>'+(p.type==='single'?'单语包':'大区包')+'</td><td>'+p.langs.map(l=>'<span class="pill" title="'+esc(l)+'">'+esc(labels[l]||l)+'</span>').join('')+'</td><td class="mono">'+esc(fwText(p.fw))+'</td><td class="mono">'+esc(p.hw===null?'不限':p.hw.map(v=>'= '+v).join(' 或 ')||'待配置')+'</td><td class="mono">'+esc(p.priority)+'</td><td><span class="status '+(source==='live'?'':source==='draft'?'draft':'off')+'"><i></i>'+st+'</span></td><td class="ops"><button class="linkbtn" data-edit="'+esc(r.id)+'">编辑</button> '+(source==='live'?'<button class="linkbtn" data-off="'+esc(r.id)+'">下线</button>':'')+'</td></tr>'}).join('')||'<tr><td colspan="8" class="empty">没有符合筛选条件的语言包</td></tr>';
 $('#count').textContent='共 '+display.length+' 个语言包';
}
function queryView(){
 $('#queryBody').innerHTML='<div class="query"><form class="panel" id="queryForm" data-note="1"><h2>请求参数</h2><label>产品型号<input id="qmodel" list="models"></label><datalist id="models"><option>V3 Pro</option><option>V3</option></datalist><label>目标语言<input id="qlang" list="qlangs"></label><datalist id="qlangs">'+lngOptions()+'</datalist><label>当前固件版本<input id="qfw" placeholder="例如 1.5"></label><label>当前硬件版本<input id="qhw" placeholder="例如 H2"></label><button type="submit" class="btn primary">模拟查询</button></form><section class="panel" id="result"></section></div>';
 for(const k of ['model','lang','fw','hw'])$('#q'+k).value=formQuery[k];
 // Numbered specification buttons do not submit the request.
 resultView();
}
function resultView(){
 const box=$('#result');if(!box)return;
 const head='<h2 data-note="2">查询结果</h2>';
 if(!lastResult||dirtyQuery){box.innerHTML=head+'<div class="empty-query">点击「模拟查询」，查看当前已发布配置的命中结果。</div><div data-note="3">响应详情</div>';return}
 const r=lastResult,p=r.pkg;
 const row=(k,v)=>'<div class="resultrow"><span>'+k+'</span><span>'+esc(v)+'</span></div>';
 const payload=r.ok?{model:formQuery.model,language:formQuery.lang,packageId:p.id,version:p.version,type:p.type,languages:p.langs,priority:p.priority,matchedRule:r.rule,configVersion:state.revision,downloadUrl:p.file.url,fileSize:p.file.size,checksumAlgorithm:'SHA-256',checksum:p.file.checksum}:{reason:r.reason};
 box.innerHTML=head+'<div class="callout '+(r.ok?'':'failure')+'">'+(r.ok?'✓ 已命中　'+esc(p.name):'未获得可用包　·　'+esc(r.reason))+'</div>'+
 (r.ok?row('选中语言包',p.id+' · v'+p.version)+row('优先级',p.priority)+row('适配包',(r.matching||[p.id]).join('、'))+row('配置版本','r'+state.revision)+row('命中条件',r.rule||fwText(p.fw))+row('文件大小',fmtSize(p.file.size)):'')+
 '<div data-note="3"><details open><summary>模拟接口响应</summary><pre class="payload">'+esc(JSON.stringify(payload,null,2))+'</pre></details></div>';
}
function closeEditor(){currentEdit=null;$('#editorHost').hidden=true;$('#editorHost').replaceChildren();render()}
function openEditor(id){
 const r=state.records.find(x=>x.id===id);
 const num=Math.max(0,...state.records.map(x=>Number(x.id.slice(3))||0))+1;
 const p=r?copy(presentation(r)):{id:'LP-'+String(num).padStart(2,'0'),name:'',model,version:'',type:'single',langs:language?[language]:[],priority:0,fw:null,hw:null,file:null};
 currentEdit=p.id;showNotes();const host=$('#editorHost');host.hidden=false;
 PackageEditor.open(host,{pkg:p,languages:languageList,requireDraft:!!(r?.live&&!r.draft),onAnchor:n=>highlight(n,true),onClose:closeEditor,onSave:pkg=>save(pkg,false),onPublish:pkg=>save(pkg,true)});
}
function save(pkg,publish){
 const next=copy(state);
 let rec=next.records.find(r=>r.id===pkg.id);
 if(!rec){rec={id:pkg.id,live:null,draft:null,archived:null};next.records.push(rec)}
 if(publish){
 const error=Engine.validate(pkg)||Engine.conflict(pkg,lives());if(error)return error;
 if(JSON.stringify(rec.live)!==JSON.stringify(pkg)){next.revision++;rec.live=copy(pkg);next.history=[...new Set([...next.history,...pkg.langs.map(l=>pkg.model+'|'+l)])]}
 rec.draft=null;rec.archived=null;
 }else rec.draft=copy(pkg);
 const err=commit(next);if(err)return err;dirtyQuery=true;closeEditor();toast(publish?'发布成功，查询已使用最新配置':'草稿已保存');return '';
}
function offline(id){
 const next=copy(state),r=next.records.find(r=>r.id===id);if(!r?.live)return;
 r.archived=r.live;r.live=null;next.revision++;const error=commit(next);
 if(error){toast(error);return}dirtyQuery=true;render();toast('语言包已下线');
}
document.addEventListener('click',e=>{
 const el=e.target.closest('button');if(!el)return;
 if(el.id==='advanced'||el.id==='enter'){
   if(currentEdit)closeEditor();
   view=el.id==='enter'?'list':'advanced';render();
   const scroller=$('#productScroll');
   if(scroller)scroller.scrollTop=0;
   return;
 }
 if(el.id==='openQuery'){queryView();$('#queryDialog').showModal();return}
 if(el.id==='closeQuery'){$('#queryDialog').close();return}
 if(el.id==='create'||el.dataset.edit){openEditor(el.dataset.edit);return}
 if(el.dataset.off){const r=state.records.find(x=>x.id===el.dataset.off);pendingOff=r.id;$('#confirmText').textContent='下线「'+r.live.name+'」后，APP 将重新匹配其余已发布语言包。';$('#confirm').showModal();return}
 if(el.id==='takeOffline'||el.id==='cancel'){$('#confirm').close();if(el.id==='takeOffline')offline(pendingOff);pendingOff='';return}
 if(el.dataset.jump){highlight(el.dataset.jump,true);return}
 if(el.dataset.pick){highlight(el.dataset.pick,false);return}
 if(el.id==='toggleNotes'){const hidden=$('.shell').classList.toggle('hideNotes');el.setAttribute('aria-expanded',String(!hidden))}
});
document.addEventListener('input',e=>{
 if(e.target.id==='search'){search=e.target.value;tableRows()}
 if(e.target.closest('#queryForm')&&e.target.id.startsWith('q')){formQuery[e.target.id.slice(1)]=e.target.value;dirtyQuery=true;resultView()}
});
document.addEventListener('change',e=>{
 if(e.target.id==='langFilter'){language=e.target.value;tableRows()}
 if(e.target.id==='statusFilter'){statusFilter=e.target.value;tableRows()}
});
document.addEventListener('submit',e=>{if(e.target.id==='queryForm'){e.preventDefault();lastResult=runQuery();dirtyQuery=false;resultView()}});
window.addEventListener('storage',e=>{if(e.key===storeKey){state=readState();dirtyQuery=true;if(currentEdit)closeEditor();else render();if($('#queryDialog')?.open)resultView();toast('已同步其他窗口的配置')}});
new ResizeObserver(()=>{const w=$('#screen').clientWidth;document.documentElement.style.setProperty('--pane',w+'px');document.documentElement.style.setProperty('--scale',Math.min(1,w/1440))}).observe($('#screen'));
if(innerWidth<=900){$('.shell').classList.add('hideNotes');$('#toggleNotes').setAttribute('aria-expanded','false')}
document.body.insertAdjacentHTML('beforeend','<dialog id="queryDialog" aria-label="APP 查询模拟"><header><div><small>原型工具</small><h2>APP 查询模拟</h2></div><button id="closeQuery" class="btn">关闭</button></header><div id="queryBody"></div></dialog>');
render();

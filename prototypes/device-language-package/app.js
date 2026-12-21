'use strict';
const $ = (selector, root=document) => root.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const languageList=[['en','英语'],['fr','法语'],['de','德语'],['es','西班牙语'],['it','意大利语'],['pt','葡萄牙语'],['zh-Hans','简体中文'],['zh-Hant','繁体中文'],['ja','日语'],['ar','阿拉伯语'],['id','印尼语'],['th','泰语'],['ms','马来语'],['vi','越南语'],['ru','俄语'],['fil','菲律宾语'],['ko','韩语'],['nl','荷兰语']];
const labels=Object.fromEntries(languageList), model='V3 Pro', storeKey='iot-language-package-workbench-r15';
const seedRecords=[
  {
    "id": "LP-01",
    "live": {
      "id": "LP-01",
      "model": "V3 Pro",
      "name": "西欧语言包",
      "version": "2.0",
      "lang": "fr",
      "langs": [
        "fr",
        "de"
      ],
      "fw": [],
      "hw": [],
      "file": {
        "url": "data:application/octet-stream;base64,U2FtcGxlIHJlc291cmNlOiBmciAyLjAK",
        "size": 24,
        "checksum": "3cb48f3bfd8aa8c8906033f5698fa2c15920963ea4e52f48483b012cd346f029"
      }
    }
  },
  {
    "id": "LP-02",
    "live": {
      "id": "LP-02",
      "model": "V3 Pro",
      "name": "西欧语言包",
      "version": "2.0",
      "lang": "de",
      "langs": [
        "fr",
        "de"
      ],
      "fw": [],
      "hw": [],
      "file": {
        "url": "data:application/octet-stream;base64,U2FtcGxlIHJlc291cmNlOiBkZSAyLjAK",
        "size": 24,
        "checksum": "6ac95d2abaf775a73069e03a979d3011c0448c63d1d7fe7fae9dafa0ff527a4e"
      }
    }
  },
  {
    "id": "LP-03",
    "live": {
      "id": "LP-03",
      "model": "V3 Pro",
      "name": "法语语言包",
      "version": "2.10",
      "lang": "fr",
      "langs": [
        "fr"
      ],
      "fw": [
        "≥2",
        "≤4",
        "=7"
      ],
      "hw": [
        "≥2",
        "≤4",
        "=7"
      ],
      "file": {
        "url": "data:application/octet-stream;base64,U2FtcGxlIHJlc291cmNlOiBmciAyLjEwCg==",
        "size": 25,
        "checksum": "cfb55e396d1853a2bd0bb3f7522d59ba949967333b83d6666efd19356a0a4360"
      }
    }
  },
  {
    "id": "LP-04",
    "draft": {
      "id": "LP-04",
      "model": "V3 Pro",
      "name": "西语语言包",
      "version": "1.0",
      "lang": "es",
      "langs": [
        "es"
      ],
      "fw": [],
      "hw": [],
      "file": {
        "url": "data:application/octet-stream;base64,U2FtcGxlIHJlc291cmNlOiBlcyAxLjAK",
        "size": 24,
        "checksum": "0120bf22a31385c0e1bc9a3a03141bb290dda4892eb4721f3fc14e1813480deb"
      }
    }
  },
  {
    "id": "LP-05",
    "archived": {
      "id": "LP-05",
      "model": "V3 Pro",
      "name": "英语语言包",
      "version": "1.0",
      "lang": "en",
      "langs": [
        "en"
      ],
      "fw": [],
      "hw": [],
      "file": {
        "url": "data:application/octet-stream;base64,U2FtcGxlIHJlc291cmNlOiBlbiAxLjAK",
        "size": 24,
        "checksum": "320a2eb66e503cc1d476d61335bfa2e36b01d4733bdc7be2a37fc229f33b0600"
      }
    }
  }
];
function initialState(){return {revision:1,nextId:6,history:['V3 Pro|fr','V3 Pro|de','V3 Pro|en'],firmware:{'1.5':{sync:true,min:'2.5'},'2':{sync:true,min:'2.5'}},records:structuredClone(seedRecords)};}
function readState(){
  try {
    const saved=JSON.parse(localStorage.getItem(storeKey))||initialState();
    // Older demos could store an unpublished edit alongside a published snapshot.
    for(const record of saved.records) if(record.live||record.archived) record.draft=null;
    return saved;
  } catch { return initialState(); }
}
let state=readState(),view='advanced',currentEdit='',language='',search='',statusFilter='',selectedNote='',pendingAction=null;
let formQuery={model,lang:'fr',fw:'1.5',hw:'2',current:'2.0'},lastResult=null;
const lives=()=>state.records.flatMap(r=>r.live?[r.live]:[]);
const lngOptions=()=>languageList.map(([k,v])=>'<option value="'+k+'">'+v+' · '+k+'</option>').join('');
const anchor=n=>'<button type="button" class="anchor" data-jump="'+n+'">'+n+'</button>';
let toastTimer;
function toast(msg){$('#toast').textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').textContent='',2800)}
async function change(fn){
  const run=()=>{const next=readState();fn(next);localStorage.setItem(storeKey,JSON.stringify(next));state=next;lastResult=null;};
  if(navigator.locks)await navigator.locks.request(storeKey,run);else run();
}
const notes={
 advanced:[['设备语言包入口','在音源管理下方进入。固件配置步骤可查看固件的同步开关与最低包版本。']],
 list:[['单语言记录','多语言 ZIP 按语言拆分。可搜索包名称，按语言和状态筛选。'],['设备版本','固件、硬件同时适配。区间含端点，也可另列指定版本。空条件默认不限。'],['发布与替换','未发布草稿可删除并同版重传。下线后从 APP 查询撤出。']],
 editor:[['上传解析','语言、包版本和适配条件来自包内配置。演示样包使用 config.json 和各语言的 .bin 资源。'],['适配范围','固件和硬件条件来自上传文件，详情只读。空条件默认不限。'],['保存和生效','先按语言创建草稿，再单独发布。查询只读取生效配置。']],
 firmware:[['固件配置','这两个字段随设备实际运行固件返回。开启同步时最低语言包版本必填。']]
};
const exceptionNotes = {
  upload: ['上传与解析', [
    ['文件名或压缩包有误', '按 Language_3.0_20261211.zip 命名。文件名不合规、ZIP 损坏、缺少 config.json 或配置无法解析时，显示错误及「未创建记录」，不能创建草稿。损坏或语法错误可能显示解析器原始报错。'],
    ['版本或适配条件无效', '文件名与配置的包版本须数值等价，每段为 0 到 255。固件或硬件范围倒序、只有比较符或含非法版本时，整批不创建。适配条件留空表示不限。'],
    ['声明语言与文件对不上', '语言清单缺失、重复或含未知语言，均阻止整批创建。声明法语却缺少 fr.bin，或 fr.bin 是空文件，会提示「缺少语言资源：fr.bin」。修正 ZIP 后重新上传。'],
    ['文件存在，但语种内容装错', '例如 fr.bin 实际装的是德语。当前原型校验文件存在且非空，无法识别资源内的真实语种，这种情况不会触发上传提示。'],
    ['浏览器演示大小限制', '压缩文件或解压后资源超过 2 MB 时，解析中止。此限制用于浏览器样包演示。']
  ]],
  create: ['创建与替换', [
    ['同语言版本已占用', '点击「创建草稿」时检查。若本产品已有法语 2.0，再上传含法语和德语的 2.0.0，提示法语版本已存在，德语也不会被创建。适配范围不同仍会冲突。'],
    ['发现包内资源或适配范围有误', '从未发布的草稿可删除后同版重传。已发布过的包下线后仍占用原版本号，修正时上传更高版本。']
  ]],
  query: ['APP 查询与安装', [
    ['请求字段有误', '缺少型号、指定语言、固件或硬件版本，或版本格式非法，返回「请求参数错误」。首次安装可留空当前语言包版本。型号不可用、目标语言不支持各有对应原因。'],
    ['该语言没有生效包', '从未发布与全部下线分别返回「当前产品该语言从未发布」和「当前无可用发布包」。两种结果均无下载地址。'],
    ['设备版本不适配', '有效 ZIP 可以上传。查询时按该设备的固件和硬件筛选其他已发布包；全部不匹配才返回「已发布包均不适配」，无下载地址。'],
    ['已选资源异常', '最高适配包缺少下载地址、大小或校验值时，返回「生效资源异常」，无下载地址。'],
    ['候选低于固件最低版本', '例如最高法语包为 2.0、固件最低要求 2.5。查询仍返回 2.0；OTA 升级路径不安装，手动选择法语时须确认提示才可继续，取消则结束。']
  ]],
  firmware: ['固件同步配置', [
    ['最低包版本缺失或非法', '开启同步时最低包版本必填，填写的版本每段须为 0 到 255。校验失败时抽屉显示提示，本次配置不会保存。'],
    ['无法定位运行固件', '模拟器显示「无法定位实际固件」，暂缓安装。手动查询仍可查看已匹配的候选包。']
  ]]
};
function renderExceptionNotes(context) {
  const groups = context === 'firmware' ? ['firmware','query']
    : context === 'detail' || context === 'list' ? ['create','upload','query']
    : ['upload','create','query'];
  const firstOpen = ['upload','detail','firmware'].includes(context);
  return '<section class="exception-notes" aria-label="异常场景"><h3>异常场景</h3>' +
    groups.map((key,i) => {
      const [title,items] = exceptionNotes[key];
      const rows = items.map(([label,body]) =>
        '<dt>'+esc(label)+'</dt><dd>'+esc(body)+'</dd>').join('');
      return '<details'+(i===0 && firstOpen ? ' open' : '')+'><summary>'+esc(title)+'</summary><dl>'+rows+'</dl></details>';
    }).join('') + '</section>';
}
function showNotes(){
 const ctx=currentEdit==='firmware'?'firmware':currentEdit?'editor':view;
 const title={advanced:'产品详情 · 高级配置',list:'设备语言包',editor:'语言包配置',firmware:'固件配置'}[ctx];
 $('#notes').innerHTML='<header><h2>原型批注</h2></header><div class="notes-context">'+title+'</div>'+notes[ctx].map(([t,d],i)=>'<button class="note-card" data-pick="'+(i+1)+'"><b><em>0'+(i+1)+'</em>'+t+'</b><small>'+d+'</small></button>').join('')+renderExceptionNotes(currentEdit||view)+'<div class="review-tools"><strong>接口演示</strong><p>查询已发布语言包，核对固件同步要求。</p><button class="btn" id="openQuery">APP 查询模拟</button></div><details class="note-foot"><summary>演示说明</summary><p>配置仅保存在本浏览器。ZIP 格式和语言字典为演示样例，正式打包与存储方式由技术侧确认。</p></details>';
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
  $('#content').innerHTML='<section class="panel"><div class="filters" data-note="1"><input id="search" placeholder="搜索包名称" aria-label="搜索语言包"><select id="langFilter" aria-label="语言"><option value="">全部语言</option>'+lngOptions()+'</select><select id="statusFilter" aria-label="状态"><option value="">全部状态</option><option>已发布</option><option>草稿</option><option>已下线</option></select>'+anchor(1)+'<div class="grow"></div><button class="btn primary" id="create">上传语言包</button></div><div class="tablewrap"><table><thead><tr><th>语言包 / 包版本</th><th>语言</th><th data-note="2">固件适配 '+anchor(2)+'</th><th>硬件适配</th><th>状态</th><th data-note="3">操作 '+anchor(3)+'</th></tr></thead><tbody id="rows"></tbody></table></div><div class="tablefoot" id="count"></div></section>';
  $('#search').value=search;$('#langFilter').value=language;$('#statusFilter').value=statusFilter;tableRows();
}
const action=(text,key,id)=>'<button class="linkbtn" data-act="'+key+'" data-id="'+esc(id)+'">'+text+'</button>';
function tableRows(){
  const keys={'草稿':['draft'],'已发布':['live'],'已下线':['archived']};
  const rows=[];
  for(const r of state.records){
    const key=(keys[statusFilter]||['live','draft','archived']).find(k=>r[k]&&(!language||r[k].lang===language)&&(r[k].name+' '+r.id).toLowerCase().includes(search.toLowerCase()));
    if(!key)continue;
    const p=r[key],status={live:'已发布',archived:'已下线',draft:'草稿'}[key];
    const ops=[action('详情','detail',r.id)];
    if(r.draft||(!r.live&&r.archived))ops.push(action(r.archived&&!r.draft?'重新发布':'发布草稿','publish',r.id));
    if(r.draft)ops.push(action('删除草稿','remove',r.id));
    if(r.live)ops.push(action('下线','offline',r.id));
    rows.push('<tr><td><b>'+esc(p.name)+'</b><small class="sub mono">v'+esc(p.version)+'</small></td><td>'+esc(labels[p.lang])+'</td><td>'+esc(Engine.describe(p.fw))+'</td><td>'+esc(Engine.describe(p.hw))+'</td><td><span class="status '+(key==='live'?'':key==='draft'?'draft':'off')+'"><i></i>'+status+'</span></td><td class="ops">'+ops.join(' ')+'</td></tr>');
  }
  $('#rows').innerHTML=rows.join('')||'<tr><td colspan="6" class="empty">没有符合条件的语言包</td></tr>';$('#count').textContent='共 '+rows.length+' 个语言包';
}
function drawer(mode,title,body,footer=''){
  currentEdit=mode;showNotes();const host=$('#editorHost');host.hidden=false;
  host.innerHTML='<div class="pe-overlay"><section class="pe-panel" role="dialog" aria-label="'+esc(title)+'"><header class="pe-header"><div><h2>'+title+'</h2><p>产品型号 <b>V3 Pro</b></p></div><button class="pe-close" aria-label="关闭抽屉">×</button></header><div class="pe-body">'+body+'</div><footer class="pe-footer"><div class="drawer-error" role="alert"></div><div class="pe-footer-row"><div></div><div class="pe-actions"><button class="pe-close-btn">'+(mode==='detail'?'关闭':'取消')+'</button>'+footer+'</div></div></footer></section></div>';$('.pe-close').focus({preventScroll:true});return host;
}
function closeEditor(){currentEdit='';$('#editorHost').hidden=true;$('#editorHost').replaceChildren();render();}
function drawerError(e){const box=$('.drawer-error');if(box)box.textContent=e.message||String(e);else toast(e.message||String(e));}
function section(title,body,n=1){return '<section class="pe-section" data-note="'+n+'"><h3>'+title+' '+anchor(n)+'</h3>'+body+'</section>';}
function field(name,control){return '<label class="pe-field">'+name+control+'</label>';}
function download(url,name){const a=document.createElement('a');a.href=url;a.download=name;a.click();}
function openUpload(){
  const host=drawer('upload','上传语言包',section('选择 ZIP 文件','<input type="file" accept=".zip" id="archive"><p>从包内读取语言、版本及适配条件。示例：Language_3.0_20261211.zip</p><button id="useSample">载入演示样包</button> <button id="getSample">下载样包</button>')+section('解析结果','<div id="preview">请选择文件。</div>',2),'<button id="createDraft" class="pe-primary" disabled>创建草稿</button>');
  const sample=()=>Archive.sample({version:'3.0',languages:['fr','de'],firmware:['≥2','≤4','=7'],hardware:[]});
  let parsed=[],serial=0;
  async function select(file){
    const seq=++serial;parsed=[];$('#createDraft').disabled=true;$('#preview').textContent='正在解析…';$('.drawer-error').textContent='';
    try{
      const packs=await Archive.parse(file,Object.keys(labels));if(seq!==serial||!host.contains(preview))return;
      parsed=packs;preview.innerHTML='<b>'+esc(file.name)+'</b>'+packs.map(p=>'<p>'+esc(labels[p.lang])+' · v'+esc(p.version)+'<br>固件 '+esc(Engine.describe(p.fw))+'　硬件 '+esc(Engine.describe(p.hw))+'<br>纯资源 '+p.file.size+' B</p>').join('');$('#createDraft').disabled=false;
    }catch(e){if(seq===serial&&host.contains(preview)){preview.textContent='未创建记录';drawerError(e);}}
  }
  const preview=$('#preview');$('#archive').onchange=e=>{if(e.target.files[0])select(e.target.files[0]);};
  $('#useSample').onclick=()=>select(sample());
  $('#getSample').onclick=()=>{const f=sample(),url=URL.createObjectURL(f);download(url,f.name);setTimeout(()=>URL.revokeObjectURL(url),5000);};
  $('#createDraft').onclick=async()=>{
    try{await change(s=>{
      for(const p of parsed)for(const record of s.records)for(const x of [record.draft,record.live,record.archived]){
        if(x&&x.model===p.model&&x.lang===p.lang&&!Engine.compare(x.version,p.version))throw Error(labels[p.lang]+' '+p.version+' 已存在。整批未创建。');
      }
      for(const p of parsed){const id='LP-'+String(s.nextId++).padStart(2,'0');s.records.push({id,draft:{...p,id}});}
    });closeEditor();toast('已按语言创建 '+parsed.length+' 个草稿');}catch(e){drawerError(e);}
  };
}
function openDetail(id){
  const record=state.records.find(r=>r.id===id);
  const pkg=record.live||record.archived||record.draft;
  const stateLabel=record.live?'已发布':record.archived?'已下线':'未发布草稿';
  const info='<p>'+esc(pkg.name)+'</p><p>'+esc(labels[pkg.lang])+' · v'+esc(pkg.version)+' · '+stateLabel+'</p><details><summary>纯资源 · '+pkg.file.size+' B · SHA-256</summary><code>'+esc(pkg.file.checksum)+'</code></details>';
  const conditions='<p>固件版本：'+esc(Engine.describe(pkg.fw))+'</p><p>硬件版本：'+esc(Engine.describe(pkg.hw))+'</p>';
  drawer('detail','语言包详情',section('包信息',info)+section('包内适配条件',conditions,2));
}
function openFirmware(){
  drawer('firmware','固件配置 · 语言包',section('固件语言包配置',field('实际运行固件','<select id="fwRecord"><option>1.5</option><option>2</option><option value="1">1（历史固件）</option></select>')+field('是否同步更新语言包','<select id="fwSync"><option value="1">开启</option><option value="0">关闭</option></select>')+field('固件支持的最低语言包版本','<input type="text" id="fwMin" placeholder="例如 2.5">')),'<button id="saveFw" class="pe-primary">保存</button>');
  const read=()=>{const c=state.firmware[$('#fwRecord').value];$('#fwSync').value=c?.sync?'1':'0';$('#fwMin').value=c?.min||'';};
  $('#fwRecord').onchange=read;read();$('#saveFw').onclick=async()=>{try{const key=$('#fwRecord').value,sync=$('#fwSync').value==='1',min=$('#fwMin').value.trim();if((min&&!Engine.packageVersion(min))||(sync&&!min))throw Error('开启同步时须填写合法的最低包版本，每段为 0 到 255。');await change(s=>{s.firmware[key]={sync,min};});closeEditor();toast('已保存固件配置');}catch(e){drawerError(e);}};
}
function openQuery(){
  $('#queryBody').innerHTML='<div class="query"><form class="panel" id="queryForm"><h2>请求参数</h2>'+[['model','产品型号'],['lang','指定语言'],['fw','实际固件版本'],['hw','硬件版本'],['current','当前语言包版本（首次安装留空）']].map(([k,n])=>field(n,'<input id="q'+k+'" value="'+esc(formQuery[k])+'">')).join('')+field('调用场景','<select id="path"><option value="manual">手动选择语言</option><option value="ota">OTA 成功后</option><option value="entry">再次进入设备控制页</option></select>')+'<button class="btn primary">模拟查询</button></form><section class="panel" id="result"><h2>查询结果</h2><p>提交设备信息以查看固件要求和语言包。</p></section></div>';
  $('#queryDialog').showModal();
  const form=$('#queryForm');form.oninput=()=>{$('#result').textContent='请求已更改，请重新查询。';};
  form.onsubmit=e=>{e.preventDefault();for(const k of Object.keys(formQuery))formQuery[k]=$('#q'+k).value.trim();simulate($('#path').value);};
}
function simulate(path,updateRequested=false){
  const q=formQuery,r=Engine.query(q,state,Object.keys(labels)),box=$('#result');
  const key=Engine.version(q.fw)&&['1','1.5','2'].find(v=>Engine.compare(v,q.fw)===0);
  const config=q.model===model&&key?(state.firmware[key]||{sync:false,min:''}):null;
  const min=config?.min;
  const currentLow=!!(min&&Engine.packageVersion(q.current)&&Engine.compare(q.current,min)<0);
  const candidateLow=!!(r.ok&&min&&Engine.compare(r.pkg.version,min)<0);
  const render=(note,buttons='',payload=null)=>{
    box.innerHTML='<h2>查询结果</h2><p class="callout">'+esc(note)+'</p>'+buttons+
      '<h3>固件信息</h3><pre class="payload">'+esc(JSON.stringify(config?{syncLanguagePackage:config.sync,minimumPackageVersion:min||null}:{reason:'无法定位实际固件'},null,2))+'</pre>'+
      (payload?.matchedRule?'<h3>本次命中条件</h3><p>'+esc(payload.matchedRule)+'</p>':'')+
      (payload?'<h3>语言包查询响应</h3><pre class="payload">'+esc(JSON.stringify(payload,null,2))+'</pre>':'');
  };
  const button=(id,text)=>'<button class="btn" id="'+id+'">'+text+'</button> ';
  if(!r.ok&&r.reason==='请求参数错误'){render(r.reason,'',{reason:r.reason});return;}
  if(path!=='manual'&&!updateRequested){
    if(!config){render('固件信息未取得，暂缓升级。');return;}
    if(currentLow){
      render('当前语言包 '+q.current+' 低于固件最低要求 '+min+'。是否立即升级？',button('now','立即升级')+button('later','延后'));
      $('#now').onclick=()=>simulate(path,true);$('#later').onclick=()=>{render('已延后。下次进入设备控制页将重新校验。',button('again','模拟再次进入'));$('#again').onclick=()=>simulate('entry');};return;
    }
    if(path==='entry'||!config.sync||q.current){render(q.current?'当前无需升级提醒。':'当前没有已装版本可作低版本提醒。');return;}
  }
  if(!r.ok){render(r.reason,'',{reason:r.reason});return;}
  const p=r.pkg,payload={model:p.model,language:p.lang,packageId:p.id,version:p.version,type:p.langs.length>1?'多语':'单语',sourceLanguages:p.langs,matchedRule:r.rule,configVersion:state.revision,downloadUrl:p.file.url,fileSize:p.file.size,checksumAlgorithm:'SHA-256',checksum:p.file.checksum};
  const downloadButton=button('getPure','下载纯语言包');
  function ready(note){render(note,downloadButton,payload);$('#getPure').onclick=()=>download(p.file.url,p.lang+'-'+p.version+'.bin');}
  if(!config){render('已找到适配包；实际固件配置未取得，暂缓安装。','',payload);return;}
  if(path==='manual'&&candidateLow){
    render('可用'+labels[p.lang]+'包为 '+p.version+'，低于当前固件要求的 '+min+'。是否继续安装？',button('agree','继续安装')+button('skip','取消'),payload);
    $('#agree').onclick=()=>ready('已确认本次手动选择，可下载该包。');$('#skip').onclick=()=>render('本次安装已取消。','',payload);
  }else if(candidateLow){render('最高适配包低于固件最低版本，本次升级结束。','',payload);}
  else ready('已命中 '+labels[p.lang]+' '+p.version);
}
async function recordAction(kind,id){
  const before=state.records.find(r=>r.id===id);
  if(!before)return;
  await change(s=>{
    const r=s.records.find(x=>x.id===id);if(!r||JSON.stringify(r)!==JSON.stringify(before))throw Error('记录已变化，请刷新后重试。');
    if(kind==='publish'){
      const p=r.draft||r.archived;if(!p)throw Error('没有待发布的版本。');
      if(JSON.stringify(r.live)!==JSON.stringify(p))s.revision++;
      r.live=p;r.draft=null;r.archived=null;const key=p.model+'|'+p.lang;if(!s.history.includes(key))s.history.push(key);
    }else if(kind==='offline'){
      if(!r.live)throw Error('该包当前未发布。');r.archived=r.live;r.live=null;s.revision++;
    }else if(kind==='remove'){
      if(!r.draft||r.live||r.archived)throw Error('仅可删除从未发布的草稿。');s.records=s.records.filter(x=>x.id!==id);
    }
  });
  render();toast({publish:'已发布',offline:'已下线',remove:'草稿已移除'}[kind]);
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  try{
    if(b.id==='enter'||b.id==='advanced'){view=b.id==='enter'?'list':'advanced';render();$('#productScroll').scrollTop=0;}
    else if(b.id==='firmwareStep')openFirmware();
    else if(b.id==='create')openUpload();
    else if(b.matches('.pe-close,.pe-close-btn'))closeEditor();
    else if(b.id==='openQuery')openQuery();
    else if(b.id==='closeQuery')$('#queryDialog').close();
    else if(b.dataset.act==='detail')openDetail(b.dataset.id);
    else if(b.dataset.act==='publish')await recordAction('publish',b.dataset.id);
    else if(b.dataset.act){
      const id=b.dataset.id,kind=b.dataset.act,rec=state.records.find(r=>r.id===id);
      const label=kind==='offline'?'下线语言包':'删除未发布语言包';
      const pkg=kind==='offline'?rec?.live:rec?.draft;
      if(!pkg)throw Error('记录已变化，请刷新后重试。');
      pendingAction={id,kind,expected:JSON.stringify(rec)};
      $('#confirm h3').textContent=label;
      $('#takeOffline').textContent='确认'+(kind==='offline'?'下线':'移除');
      $('#confirmText').textContent=label+'「'+pkg.name+'」（'+labels[pkg.lang]+' · v'+pkg.version+'）？';
      $('#confirm').showModal();
    }else if(b.id==='cancel'){$('#confirm').close();pendingAction=null;}
    else if(b.id==='takeOffline'){const a=pendingAction;$('#confirm').close();pendingAction=null;if(a&&JSON.stringify(state.records.find(r=>r.id===a.id))===a.expected)await recordAction(a.kind,a.id);else toast('记录已变化，请重试');}
    else if(b.dataset.jump)highlight(b.dataset.jump,true);
    else if(b.dataset.pick)highlight(b.dataset.pick,false);
    else if(b.id==='toggleNotes'){const hidden=$('.shell').classList.toggle('hideNotes');b.setAttribute('aria-expanded',String(!hidden));}
  }catch(err){drawerError(err);}
});
document.addEventListener('input',e=>{if(e.target.id==='search'){search=e.target.value;tableRows();}});
document.addEventListener('change',e=>{if(e.target.id==='langFilter'){language=e.target.value;tableRows();}if(e.target.id==='statusFilter'){statusFilter=e.target.value;tableRows();}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&currentEdit&&!document.querySelector('dialog[open]'))closeEditor();});
window.addEventListener('storage',e=>{if(e.key===storeKey){state=readState();if(currentEdit)closeEditor();else render();if($('#queryDialog').open)$('#result').textContent='配置已更新，请重新查询。';}});
new ResizeObserver(()=>{const w=$('#screen').clientWidth;document.documentElement.style.setProperty('--pane',w+'px');document.documentElement.style.setProperty('--scale',Math.min(1,w/1440));}).observe($('#screen'));
if(innerWidth<=900){$('.shell').classList.add('hideNotes');$('#toggleNotes').setAttribute('aria-expanded','false');}
document.body.insertAdjacentHTML('beforeend','<dialog id="queryDialog" aria-label="APP 查询模拟"><header><div><small>原型工具</small><h2>APP 查询模拟</h2></div><button id="closeQuery" class="btn">关闭</button></header><div id="queryBody"></div></dialog>');
render();

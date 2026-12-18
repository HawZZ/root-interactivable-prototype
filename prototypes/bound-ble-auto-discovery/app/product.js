import {applicable,effective,label,discoveryValues,displayValue,allowed,draftOK} from './model.js'
export const btn=(action,title,disabled=false,cls='',attr='')=>`<button class="${cls}" data-act="${action}" ${disabled?'disabled':''} ${attr}>${title}</button>`
const radio=(name,list,val,format=v=>v)=>list.map(v=>`<label><input type="radio" required name="${name}" value="${v}" ${v===val?'checked':''}>${format(v)}</label>`).join('')
const field=(k,v,n='',required=false)=>`<div class="row" ${n?'data-key="'+n+'"':''}><span>${required?'<em>*</em>':''}${k}</span><div>${v}</div></div>`
const group='设备是否可以编组'
const status=p=>['W','C','B'].includes(p.id)?'已上架':'开发中'
const image=`<svg class="photo" viewBox="0 0 54 54" aria-hidden="true">
 <rect width="54" height="54" rx="5" fill="#eef1f7"/><ellipse cx="27" cy="43" rx="19" ry="3" fill="#d8dce4"/>
 <path d="M9 26a18 18 0 0 1 36 0v11q-1 10-18 8Q9 45 9 37Z" fill="#bac4cf"/>
 <path d="M10 27a17 17 0 0 1 34 0v6Q26 38 10 33Z" fill="white"/>
 <path d="M10 31q17 4 34 0" fill="none" stroke="#efc785" stroke-width="2"/>
 <circle cx="27" cy="38" r="2" fill="white"/></svg>`
const category=p=>p.id==='D'?'Sound Machine':'助眠灯'
const code=p=>'DEMO-'+p.id
const pairing=p=>p.id==='N'?'--':p.mode==='WIFI'?'扫码配网':'蓝牙配网'
const options=(key,caption,values,active)=>`<select aria-label="${caption}" data-filter="${key}">${[caption,...values].map((x,i)=>`<option value="${i?x:''}" ${x===active?'selected':''}>${x}</option>`).join('')}</select>`
function list(s){
 const all=Object.values(s.rows), filters=s.filters||{}
 const keys=p=>({分类:category(p),APP:'Momcozy',平台:'ROOT云',通讯:p.mode,产品ID:p.id,产品名称:p.name,产品型号:code(p)})
 const rows=all.filter(r=>Object.entries(filters).every(([k,v])=>!v||keys(r)[k]===v)&&keys(r)[s.searchBy||'产品ID'].toLowerCase().includes(s.filter.toLowerCase()))
 const titles=['产品分类','产品名称','产品型号','客服型号','产品ID','产品代码','绑定类型','设备类型','产品图片','产品状态','功能版本/状态','所属平台','所属App','通讯方式','创建时间','更新时间','操作']
 const select=(k,title)=>options(k,title,[...new Set(all.map(r=>keys(r)[k]))],filters[k])
 return `<section class="paper listing">
 <div class="bar" data-key="find">
 ${select('分类','产品分类') }${select('APP','所属APP')}${select('平台','所属平台')}${select('通讯','通讯方式')}
 <div class="searchbox"><input type="search" placeholder="输入${s.searchBy||'产品ID'}..." id="search" aria-label="搜索产品"><select id="by" aria-label="查询字段">${['产品ID','产品名称','产品型号'].map(k=>`<option ${k===s.searchBy?'selected':''}>${k}</option>`).join('')}</select></div>
 ${btn('find','查询',false,'primary')}${btn('clear','重置')}<span class="mock primary">＋ 创建产品</span></div>
 <div class="scroll"><table><colgroup>${[140,140,120,140,180,80,80,130,110,100,120,80,120,120,165,165,86].map((w,i)=>`<col width="${w}">`).join('')}</colgroup>
 <thead><tr>${titles.map(k=>'<th><span>'+k+'</span></th>').join('')}</tr></thead>
 <tbody>${rows.map((r,i)=>`<tr>${[category(r),r.name,code(r),'--',r.id,'--','弱绑定',r.id==='D'?'直连设备':'单品',image,`<i class="${status(r)==='已上架'?'live':''}"></i>${status(r)}`,'V1.0 / 开发中','ROOT云','Momcozy',r.mode,'2026-01-01 09:00','2026-01-02 09:00'].map(x=>'<td>'+x+'</td>').join('')}
 <td><span class="copy">复制</span><span ${i===0?'data-key="view"':''}>${btn('detail','查看',false,'link','data-id="'+r.id+'"')}</span></td></tr>`).join('')}</tbody></table>
 ${rows.length?'':'<div class="empty" data-key="empty">暂无数据</div>'}</div>
 <div class="pager"><span>共 ${rows.length} 条</span><span>10 条/页 ﹀</span><span>‹</span><b>1</b><span>›</span><span>前往　 1　 页</span></div></section>`
}
function detail(s,p){
 const steps=['基础信息','功能设计','扩展程序','固件配置','设备调试','配网引导','高级配置']
 const col=rows=>'<div class="column">'+rows.map(a=>field(...a)).join('')+'</div>'
 return `<section class="paper detail"><div class="detailbody">
 <section class="heading">${image}<div><div class="line"><h2>${p.name}</h2><small>ROOT云</small><small>${status(p)}</small></div>
 <div class="summary">${[['产品分类',category(p)],['产品型号',code(p)],['产品代码','--'],['产品ID',p.id],['产品模板ID','TMP-'+p.id],['上架范围',p.id==='D'?'未配置':'全部地区']].map(([k,v])=>`<span>${k}　${v}</span>`).join('')}</div></div>
 <div class="listing-actions"><span class="mock">编辑上架范围</span><span class="mock primary">上架产品</span></div></section>
 <div class="steps"><div>${steps.map((v,i)=>i?`<span><i>${i+1}</i>${v}</span>`:`<div data-key="tab">${btn('basic','<i>1</i>'+v,false,'selected')}</div>`).join('')}</div></div>
 <div class="notice"><b>!</b><div><strong>共享权限已开启</strong><p>新版 APP 可展示「共享设备」入口，新版共享设备接口允许创建共享。旧版 APP 原共享设备接口保持不变。</p></div></div>
 <section class="info"><div class="line" data-key="edit"><h3>产品信息</h3>${btn('edit','编辑产品信息',s.readonly)}</div>
 <div class="columns">
 ${col([['产品ID',p.id],['产品名称',p.name],['创建用户','示例用户'],['配网方式',pairing(p)],['配网交互方式','标准配网'],['原子化配网',p.id==='N'?'--':'支持'],[group,p.group,'group'],...(applicable(p)?[[label,displayValue(effective(p)),'value']]:[]),['产品代码','--','code'],['合规设备','--'],['产品类型','标准产品']])}
 ${col([['产品状态',status(p)],['流程配网路由方式','原子化'],['产品型号',code(p)],['创建时间','2026-01-01 09:00'],['动态接入','不支持'],['支持频段','--'],['设备类型',p.id==='D'?'直连设备':'单品'],['产品共享','开启'],['最近编辑时间','2026-01-02 09:00'],['所属App','Momcozy']])}
 ${col([['所属平台','ROOT云'],['通讯方式',p.mode],['显示型号',code(p)],['客服型号','--'],['唯一编码','--'],['绑定方式','弱绑定'],['编辑用户','示例用户'],['引导分享','关闭'],['最低支持版本','--'],['产品图片',image],['动态图1','--'],['动态图2','--']])}
 </div></section>
 <h3 class="whitelist">测试白名单</h3></div>
 <div class="next"><span class="mock primary">下一步</span></div></section>`
}
const box=(value,hint='',cls='')=>`<input disabled class="${cls}" value="${value}">${hint?'<small>'+hint+'</small>':''}`
const choices=(values,selected)=>values.map(v=>`<label class="context"><input type="radio" disabled ${v===selected?'checked':''}>${v}</label>`).join('')
function drawer(s,p){
 const {packet,loading}=s
 const frozen='产品上架后不可修改'
 return `<div class="shade"><section role="dialog" aria-label="编辑产品信息" class="drawer">
 <header><h2>编辑产品信息</h2>${btn('cancel','×',false,'close','aria-label="关闭"')}</header>
 <div class="form">
 ${field('产品分类',box(category(p),'','dropdown'),'category',true)}
 ${field('所属平台',box('ROOT云'),'platform',true)}
 ${field('产品ID',box(p.id,'','identifier'),'id')}
 ${field('通讯方式',box(p.mode,'产品创建后不可修改通讯方式','dropdown'),'mode',true)}
 ${field('产品模板',box(code(p),'根据通讯方式后自动选择','dropdown'),'template',true)}
 <hr>
 ${field('动态接入',choices(['不支持','支持'],'不支持')+'<small>'+frozen+'</small>','dynamic',true)}
 ${field('原子化配网',choices(['不支持','支持'],'支持'),'atomic',true)}
 ${field('配网交互方式',box('标准配网',frozen,'dropdown'),'interaction',true)}
 ${field('流程配网路由方式',choices(['原子化'],'原子化'),'route',true)}
 ${field('配网方式',box(pairing(p),'','dropdown'),'method',true)}
 ${field('动态配网最低支持版本',box('--'),'minimum')}
 <hr>
 ${field(group,radio('group',['不支持','支持'],packet.group),'group',true)}
 ${applicable(p)?field(label,radio('value',discoveryValues,packet.value,displayValue),'value',true):''}
 ${field('绑定类型',choices(['强绑定','弱绑定','中绑定'],'弱绑定'),'bind',true)}
 ${field('产品共享',choices(['开启','关闭'],'开启'),'sharing')}
 ${field('引导分享',choices(['开启','关闭'],'关闭'),'guide')}
 </div>
 <footer data-key="foot">${loading?'<small role="status">加载中</small>':''}
 ${btn('cancel','取消')}
 ${p.approval?btn('draft','保存本地草稿',loading||!draftOK(p)||p.stop):''}
 ${btn('send',p.approval?'提交变更并冻结':'确认',loading||!allowed(p),'primary')}</footer></section></div>`
}
export function product(s,p){
 const isList=s.page==='list'
 return `<div class="admin">
 <nav><strong>路特创新 <small>AIoT Platform</small></strong>
 <div>▦　概览</div><div>◇　智能产品 <span>⌃</span></div>
 <section>${btn('list','产品列表',false,'active')}<div>消息推送</div></section>
 <div>▤　设备管理 <span>⌄</span></div><div>▣　App <span>⌄</span></div><div>⚙　配置中心 <span>⌄</span></div>
 </nav><div class="workspace"><header><div class="path"><i aria-hidden="true">☰</i><strong>智能产品</strong><div>${isList?'':'查看产品详情　/　'}${btn('list','产品列表',false,'crumb')}　/　智能产品</div></div><span>⟳　　 ⛶　　 <b>IoT</b>　示例用户 ﹀</span></header>
 <div class="tabs"><span>概览</span>${btn('list','产品列表',false,isList?'active':'')}<span class="${isList?'':'active'}">产品详情</span></div>
 <article>${isList?list(s):detail(s,p)}</article></div></div>
 ${s.packet?drawer(s,p):''}
 ${s.toast?'<div class="toast" role="status">'+s.toast+'</div>':''}`
}

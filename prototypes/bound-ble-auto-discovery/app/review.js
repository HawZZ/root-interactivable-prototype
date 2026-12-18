import {applicable,effective,label,discoveryValues,displayValue,field,modes,locked,draftOK} from './model.js'
import {btn} from './product.js'
const select=(id,caption,values,selected)=>`<label>${caption}<select id="${id}">${values.map(item=>{
 const [v,l]=Array.isArray(item)?item:[item,item]
 return `<option value="${v}" ${selected===v?'selected':''}>${l}</option>`
}).join('')}</select></label>`
export function notes(s,p){
 const visible=applicable(p)
 const item=['value',label, s.packet?'必选单选，依次为「支持」「不支持」，新建默认「不支持」。改选只改变本次编辑，取消放弃。':'显示生效值。新建或确认从未设置时默认「不支持」。草稿和待审申请不覆盖此值。','R-01 · AC-01 / 17 / 24']
 if(s.packet)return [
 ['mode','通讯方式','创建后不可修改。仅 BLE、Wi-Fi+BLE、Wi-Fi+BLE Mesh、BLE Mesh 显示本项。蓝牙仅配网仍适用。','R-01 · AC-24'],
 ['group','设备是否可以编组','支持与不支持均不影响适用性，也不改变自发现取值。','R-01 · AC-17'],
 ...(visible?[item]:[]),
 ['bind','绑定类型',visible?'蓝牙自发现主动过滤位于编组与绑定类型之间。':'本样本不适用，编组后仍为绑定类型。','R-01 · AC-01 / 24'],
 ['foot',s.loading?'加载中':p.approval?'保存或提交':'确认更新',
 (s.loading?'加载完成后按已有权限开放操作。':p.stop?'等待平台允许重试。':locked(p)?'处理中不可重复提交。'+(draftOK(p)?'允许另存独立草稿。':'当前不可另存。'):p.approval?'保存后重开恢复草稿。提交冻结快照，通过后还需应用成功。':'确认后实际更新成功才生效。')+' 取消或 Esc 放弃未保存项。'+(visible?'明确选择「不支持」时仍提交有效值。':''),'R-02 / 03 · AC-02–05 / 21–23 / 25']]
 if(s.page==='list')return [
 ['find','查找产品','按分类、APP、平台或通讯方式筛选，选择产品ID、产品名称或产品型号后输入关键词查询，重置恢复列表。样本切换只在右侧进行。','S-01 · AC-01'],
 document.querySelector('[data-key=view]')?['view','查看','点击对应行进入基础信息。用产品标识区分两个同名的云朵。','R-04 · AC-06']:['empty','暂无数据','更换条件或点重置。','S-01']]
 return [
 ['tab','基础信息','从产品列表查看，若先落在其他页签则切到这里。点击重新读取，产品列表可返回。','S-01 · AC-01'],
 ['edit','产品信息',s.readonly?'无编辑权限，只能查看。':'打开编辑产品信息。按当前样本入口操作，不能从上架状态或通讯方式推断审批。','R-02 / 03 · AC-03 / 23'],
 ['group','设备是否可以编组','编组是独立字段。纯 Wi-Fi 也可出现。','R-01 · AC-24'],
 ...(visible?[item]:[]),
 ['code','产品代码',visible?'位于蓝牙自发现主动过滤下方。':'通讯方式不适用，编组后紧接产品代码，不下发本项。','R-01 · AC-01 / 24']]
}
function controls(s,p){
 // Older tabs can still hold the previous request's snapshot before a new freeze.
 const snapshot=p.approval&&(!p.snapshot||['提交失败','回执不明','处理中','明确失败'].includes(p.status))?'暂无':field(p.snapshot)
 let actions=[]
 if(['回执不明','处理中'].includes(p.status))actions=['处理中','完成更新','明确失败']
 if(p.status==='待审批')actions=['审批通过，尚未应用','驳回','撤回']
 if(p.status==='审批通过，尚未应用')actions=['应用成功','应用失败']
 if(p.stop)actions=['开放重试']
 return `<section class="tools">
 <div class="line"><b>本地模拟 · ${p.id}</b>${btn('reset','重置全部样本',false,'link')}</div>
 ${select('sample','当前产品',Object.values(s.rows).map(r=>[r.id,r.id+' · '+r.name+' / '+r.mode]),p.id)}
 <div class="checks"><label><input type="checkbox" id="readonly" ${s.readonly?'checked':''}>只读账号</label><label><input type="checkbox" id="grant" ${p.grant?'checked':''}>获准下发</label></div>
 ${select('outcome','下次操作',['正常','失败','非法值','回执不明','处理中'],s.outcome)}
 <div class="line"><b>${p.approval?'审批':'直接确认'} · ${p.status}${p.stop?' · 暂不可重试':''}</b><small>提交 ${p.count} 次</small></div>
 <div class="stats">${[['正式',applicable(p)?displayValue(p.value)??'未设→不支持':'不适用'],['草稿',field(p.draft)],['提交',field(p.sent)],['快照',snapshot]].map(([k,v])=>`<span>${k}<strong id="${k}">${v}</strong></span>`).join('')}</div>
 ${actions.length?'<p>模拟处理结果 · '+(p.approval&&['回执不明','处理中'].includes(p.status)?'完成更新先回查到待审批':'按实际进度回查')+'</p><div class="actions">'+actions.map(a=>btn('resolve',a,false,'','data-result="'+a+'"')).join('')+'</div>':''}
 ${p.approval?`<details id="approval" ${s.approvalOpen?'open':''}><summary>配置中心 → 审批管理 → 查看审批详情</summary><p>关联产品 ${p.id} · ${p.status}<br>冻结快照　${snapshot}　正式值　${displayValue(effective(p))}<br>${p.extra?'允许独立另存':'冻结后不允许另存'}。驳回、撤回不更新正式值。</p></details>`:''}
 <div class="line">${select('fault','读取',['正常','归属不明','应有字段缺失','非法值','读取失败'],s.fault)}${btn('query','重查下发')}</div>
 <output id="result">${s.result||'等待按标识查询'}</output>
 <details id="calibrate" ${s.calibrate?'open':''}><summary>本地窗口校准</summary><p>同一 Chrome 窗口、同屏、站点缩放 100%。各区域显示宽 × 高及横、纵滚动量，单位 CSS px。仅代表本地页。</p><output id="readings"></output></details>
 <details id="setup" ${s.setup?'open':''}><summary>准备初值与旧数据 · 独立样本 T</summary>
 ${select('mode','通讯方式',modes,s.mode)}
 ${select('origin','初始记录',['新建','存量从未配置',['已设是','已设为支持'],['已设否','已设为不支持'],'历史草稿缺字段','旧请求缺字段','旧申请缺字段'],s.origin)}
 ${s.origin==='新建'?select('initial','新建预选',discoveryValues.map(v=>[v,displayValue(v)]),s.initial):''}
 ${btn('prepare','生成并查看 T')}
 <p>仅重建 T。三类缺字段样本均以正式值「支持」为对照。旧请求直接处理，旧申请从待审批开始。</p></details>
 </section>`
}
export function review(s,p,cards){
 const page=s.packet?'编辑产品信息':s.page==='list'?'产品列表':'基础信息 · 产品信息'
 return `<header><h2>原型批注 <small>V11</small></h2>${btn('hide','收起批注')}</header>
 ${controls(s,p)}
 <section class="notes"><h3>${page}</h3>
 ${cards.map(([id,title,body,rule],i)=>`<button data-note="${id}"><b>${i+1}</b><strong>${title}</strong><small>关联位置　${page} / ${title}</small><p>${body}</p><small>${rule}</small></button>`).join('')}
 <h3>功能提示</h3>
 <p>获准且适用时按产品标识返回生效原值，查询结果按「支持」「不支持」展示。A、B 同一返回项。异常不作有效的「不支持」，恢复正常后重查。回执不明先查状态与详情，未决禁止重提。失败后模拟开放重试。旧数据缺字段保留原值。</p>
 <small>R-03–05 · AC-03–07 / 25</small>
 <h3>原型备注 · 假设</h3>
 <p>沿用 V10 DR2 页面，实页视觉未核验。文字标识和产品图片采用近似示意。D 为开发中 BLE、弱绑定。仅调整编组下方自发现字段的名称与选项展示，原值含义不变。创建、复制、非当前步骤及非本单字段仅作上下文。非关键区布局、混合及 Mesh 编辑、权限表现和反馈文案待核。D、A、B 直接确认，C 可另存，E 不可另存，C 模拟蓝牙仅配网。路径与资格均为样本条件。无真实请求。</p>
 <p>草稿重开自动恢复。快照只显示本次申请，未冻结时显示「暂无」。提交冻结后清除原草稿。直接确认正常立即生效，选“处理中”可分步观察。失败作用于下一次保存或提交，其余异常针对下一次提交。刷新保留本页签的已保存记录，清除未保存编辑和故障选择。</p></section>`
}

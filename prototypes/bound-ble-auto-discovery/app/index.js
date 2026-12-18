import {fixtures,seed,apply,submit,resolve,query,applicable,effective,displayValue,allowed,draftOK} from './model.js'
import {product} from './product.js'
import {review,notes} from './review.js'
const $=selector=>document.querySelector(selector)
const key='bound-ble-v10-dec18'
const fresh=()=>({rows:fixtures(),id:'D',page:'list',filter:'',fault:'正常',outcome:'正常',mode:'BLE',origin:'新建',initial:'否'})
let s={...fresh(),...JSON.parse(sessionStorage.getItem(key)||'{}')}
let timer,toastTimer
const current=()=>s.rows[s.id]
const pane=()=>s.packet?$('.drawer'):$('#product')
function render(top=false){
 const p=current()
 const scroll=['article','.detailbody','.form','.scroll','#annotations'].map(q=>[q,$(q)?.scrollTop,$(q)?.scrollLeft])
 $('#product').innerHTML=product(s,p)
 if($('#search'))$('#search').value=s.filter
 $('.admin').inert=!!s.packet
 const cards=notes(s,p)
 $('#annotations').innerHTML=review(s,p,cards)
 $('#annotations').hidden=!!s.hide
 $('#expand').hidden=!s.hide
 $('.shell').classList.toggle('collapsed',!!s.hide)
 if(!s.hide)cards.forEach(([k,title],i)=>{
  const el=pane().querySelector('[data-key="'+k+'"]')
  const pin=document.createElement('button')
  pin.className='pin'
  pin.textContent=i+1
  pin.dataset.pin=k
  pin.ariaLabel='批注 '+(i+1)+' '+title
  el.append(pin)
 })
 for(const [q,y,x] of scroll)if($(q)&&(!top||q==='#annotations'))$(q).scrollTo(x||0,y||0)
 measure()
 const {rows,id,page,readonly,hide}=s
 sessionStorage.setItem(key,JSON.stringify({rows,id,page,readonly,hide}))
 clearTimeout(toastTimer)
 if(s.toast)toastTimer=setTimeout(()=>{$('.toast')?.remove();s.toast=''},2400)
}
function leave(){
 clearTimeout(timer)
 Object.assign(s,{packet:null,loading:false,toast:'',result:''})
}
function visit(id){
 leave()
 if(id!==s.id){s.fault='正常';s.outcome='正常'}
 s.id=id
 s.page='detail'
 render(true)
}
function prepare(){
 const legacy=s.origin.includes('缺字段')
 const value=s.origin==='新建'?s.initial:s.origin==='存量从未配置'?undefined:s.origin==='已设否'?'否':'是'
 const t=seed('T',s.mode,'清晨',value,legacy&&s.origin!=='旧请求缺字段')
 if(s.origin==='历史草稿缺字段')t.draft={group:'支持'}
 if(s.origin==='旧请求缺字段'){t.sent={group:'支持'};t.count++;apply(t,t.sent)}
 if(s.origin==='旧申请缺字段'){t.snapshot={group:'支持'};t.sent={...t.snapshot};t.count++;t.status='待审批'}
 s.rows.T=t
 s.setup=false
 s.readonly=false
 s.fault=s.outcome='正常'
 visit('T')
 $('#annotations').scrollTop=0
}
function edit(p){
 if(s.readonly)return
 s.toast=''
 s.packet={group:p.draft?.group??p.group}
 if(applicable(p))s.packet.value=p.draft?.value??effective(p)
 s.loading=true
 render()
 $('.close').focus()
 timer=setTimeout(()=>{
  s.loading=false
  $('.drawer footer small')?.remove()
  $('[data-act=send]').disabled=!allowed(p)
  const draft=$('[data-act=draft]')
  if(draft)draft.disabled=!draftOK(p)||p.stop
  const card=$('[data-note=foot]')
  if(card){
   const [,title,body]=notes(s,p).at(-1)
   card.querySelector('strong').textContent=title
   card.querySelector('p').textContent=body
   card.querySelector('small').textContent='关联位置　编辑产品信息 / '+title
   if(!s.hide)$('[data-pin=foot]').ariaLabel='批注 '+card.querySelector('b').textContent+' '+title
  }
 },400)
}
function save(p,draft){
 if(s.readonly||!s.packet||s.loading||p.stop||!(draft?draftOK(p):allowed(p)))return
 const outcome=s.outcome
 s.outcome='正常'
 if(draft){
  if(!['正常','失败'].includes(outcome))s.outcome=outcome
  if(outcome==='失败'){s.toast='保存失败，请稍后重试';p.stop=true}
  else {p.draft={...s.packet};leave();s.toast='保存成功'}
 }else{
  const packet={...s.packet}
  if(outcome==='非法值'&&applicable(p))packet.value='错误'
  const message=submit(p,packet,outcome)
  if(!message.includes('失败'))leave()
  else s.result=''
  s.toast=message
 }
 render()
 if(!s.packet)$('[data-act=edit]')?.focus({preventScroll:true})
}
function highlight(k,fromPin){
 document.querySelectorAll('.focus').forEach(e=>e.classList.remove('focus'))
 const card=$('[data-note="'+k+'"]'), target=pane().querySelector('[data-key="'+k+'"]')
 card.classList.add('focus')
 target.classList.add('focus')
 const item=fromPin?card:target
 item.scrollIntoView({block:'center',inline:'nearest'})
 if(fromPin)card.focus({preventScroll:true})
 else target.querySelector('.pin').focus({preventScroll:true})
}
function measure(){
 const el=$('#readings')
 if(!el||s.hide||!$('#calibrate').open)return
 const readings=['窗口 '+innerWidth+' × '+innerHeight+' CSS px · DPR '+devicePixelRatio,
 '窗口滚动 '+scrollX+', '+scrollY]
 for(const [name,q] of [['产品区','main'],['列表','.scroll'],['详情','.detailbody'],['抽屉','.form'],['评审区','#annotations']]){
  const node=$(q)
  if(node)readings.push(name+' '+node.clientWidth+' × '+node.clientHeight+' · '+node.scrollLeft+', '+node.scrollTop)
 }
 el.textContent=readings.join('\n')
}
window.addEventListener('resize',measure)
window.addEventListener('scroll',measure,true)
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b||b.disabled)return
 const {act,id,pin,note,result}=b.dataset,p=current()
 if(pin||note)return highlight(pin||note,!!pin)
 if(b.id==='expand'||act==='hide'){
  s.hide=act==='hide'
  render()
  ;(s.hide?$('#expand'):$('[data-act=hide]')).focus()
  return
 }
 s.toast=''
 switch(act){
 case 'reset':leave();s=fresh();break
 case 'find':s.filter=$('#search').value.trim();s.searchBy=$('#by').value;s.filters=Object.fromEntries([...document.querySelectorAll('[data-filter]')].map(el=>[el.dataset.filter,el.value]));break
 case 'clear':s.filter='';s.filters={};s.searchBy='产品ID';break
 case 'list':leave();s.page='list';break
 case 'detail':return visit(id)
 case 'basic':return visit(s.id)
 case 'edit':return edit(p)
 case 'cancel':leave();render();$('[data-act=edit]').focus();return
 case 'send':case 'draft':return save(p,act==='draft')
 case 'prepare':return prepare()
 case 'resolve':
  if(result!=='开放重试')leave()
  const message=resolve(p,result)
  if(!p.approval||result==='应用失败')s.toast=message
  s.result=''
  break
 case 'query':
  s.result=query(s.rows,s.id,s.fault).map(([id,v])=>id+' · '+displayValue(v)).join('　')
  break
 default:return
 }
 render()
})
document.addEventListener('change',e=>{
 const {id,value,name,checked}=e.target
 if(id==='by')$('#search').placeholder='输入'+value+'...'
 if(e.target.closest('.bar'))return
 s.setup=$('#setup').open
 s.approvalOpen=$('#approval')?.open
 if(name&&s.packet){s.packet[name]=value;return}
 if(id==='sample')return visit(value)
 if(id==='readonly'){leave();s.readonly=checked}
 else if(id==='grant'){current().grant=checked;s.result=''}
 else if(['fault','mode','origin','initial','outcome'].includes(id)){
  s[id]=value
  if(id==='fault')s.result=''
  if(id==='mode'||id==='origin')s.initial='否'
 }else return
 render()
 $('#'+id)?.focus({preventScroll:true})
})
document.addEventListener('toggle',e=>{
 if(!e.target.isConnected)return
 if(e.target.id==='calibrate'){s.calibrate=e.target.open;measure()}
 if(e.target.id==='setup')s.setup=e.target.open
 if(e.target.id==='approval')s.approvalOpen=e.target.open
},true)
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&s.packet)$('[data-act=cancel]').click()
 if(e.key==='Enter'&&e.target.id==='search')$('[data-act=find]').click()
})
render()

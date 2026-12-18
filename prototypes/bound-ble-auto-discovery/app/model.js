export const label='蓝牙自发现主动过滤'
// Only format discovery values at display time. Keep packets and query results unchanged.
export const discoveryValues=['是','否']
export const displayValue=v=>v==='是'?'支持':v==='否'?'不支持':v
export const modes=['BLE','WIFI+BLE','WIFI+BLE Mesh','BLE Mesh']
export const applicable=p=>modes.includes(p.mode)
export const effective=p=>applicable(p)?p.value??'否':'不适用'
export const locked=p=>['处理中','回执不明','待审批','审批通过，尚未应用'].includes(p.status)
export const draftOK=p=>p.approval&&(!locked(p)||(p.extra&&['待审批','审批通过，尚未应用'].includes(p.status)))
export const allowed=p=>!locked(p)&&!p.stop
export const field=obj=>obj?displayValue(obj.value)??'缺字段':'—'
export function seed(id,mode,name,value,approval=false,extra=false){
 return {id,mode,name,value,approval,extra,group:'不支持',status:'未变更',grant:true,count:0}
}
export function fixtures(){
 return Object.fromEntries([
 seed('D',modes[0],'轻风 09','否'),seed('C',modes[1],'蓝湾 04','是',true,true),
 seed('A',modes[2],'云朵','是'),seed('B',modes[3],'云朵','否'),
 seed('W','WIFI','晨光',undefined,true),seed('N','非智能','简约'),
 seed('U','未知 BLE-X','新系列'),seed('E',modes[0],'轻风 12','否',true),
 seed('F',modes[1],'星夜 03','否'),seed('G','WIFI','晨光 02')
 ].map(p=>[p.id,p]))
}
export function apply(p,packet){
 if(applicable(p)&&Object.hasOwn(packet,'value'))p.value=packet.value
 if(packet.group)p.group=packet.group
 p.status='已生效'
 p.stop=false
}
export function submit(p,packet,outcome){
 if(applicable(p)&&!['是','否'].includes(packet.value))return '提交失败，请检查选项'
 p.count++
 p.sent={...packet}
 // Only the current submission can own the displayed snapshot.
 if(p.approval)delete p.snapshot
 if(outcome==='失败'){
  p.status='提交失败'
  p.stop=true
  return '提交失败，请稍后重试'
 }
 if(['回执不明','处理中'].includes(outcome)){
  p.status=outcome
  return outcome==='回执不明'?'回执不明，请查询处理状态':'处理中'
 }
 if(p.approval){
  p.snapshot={...packet}
  p.status='待审批'
  delete p.draft
  return '提交成功'
 }
 apply(p,packet)
 return '更新成功'
}
export function resolve(p,action){
 if(action==='完成更新'){
  if(p.approval){
   p.snapshot={...p.sent}
   p.status='待审批'
   delete p.draft
   return '待审批'
  }
  apply(p,p.sent)
  return '更新成功'
 }
 if(action==='应用成功'){
  apply(p,p.snapshot)
  return '通过审批并应用成功'
 }
 if(action==='开放重试'){p.stop=false;return '已允许重新操作'}
 p.status=action
 if(!['处理中','审批通过，尚未应用'].includes(action))p.stop=true
 return p.status
}
export function query(rows,id,fault){
 const ids=['A','B'].includes(id)?['A','B']:[id]
 return ids.map(key=>{
  const p=rows[key]
  if(!p.grant)return [key,'未获准，不返回产品']
  if(!applicable(p))return [key,'不下发本项']
  if(key===id&&fault!=='正常')return [key,'查询失败 · '+fault]
  return [key,effective(p)]
 })
}

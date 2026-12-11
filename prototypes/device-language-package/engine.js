'use strict';
const Engine = (() => {
  const version = v => typeof v === 'string' && /^\d+(?:\.\d+)*$/.test(v);
  const packageVersion = v => version(v) && v.split('.').every(n => BigInt(n) <= 255n);
  function compare(a,b) {
    const x=a.split('.'), y=b.split('.');
    for(let i=0;i<Math.max(x.length,y.length);i++){
      const p=BigInt(x[i]||0), q=BigInt(y[i]||0);
      if(p!==q) return p>q ? 1 : -1;
    }
    return 0;
  }
  // Bounds describe one inclusive interval. Exact versions are its alternatives.
  function parseAxis(value) {
    if(value==null || value==='') value=[];
    if(!Array.isArray(value)) throw Error('适配条件应为数组。');
    const axis={lower:'',upper:'',points:[]};
    for(const s of value){
      const match=typeof s==='string' && /^(>=|<=|≥|≤|=)\s*(\d+(?:\.\d+)*)$/.exec(s.trim());
      if(!match) throw Error('适配条件需要比较符和完整数字版本，例如 ≥2、≤4、=7。');
      const [,op,v]=match;
      if(op==='=') axis.points.push(v);
      else if(op==='≥'||op==='>='){if(!axis.lower || compare(v,axis.lower)>0) axis.lower=v;}
      else if(!axis.upper || compare(v,axis.upper)<0) axis.upper=v;
    }
    if(axis.lower && axis.upper && compare(axis.lower,axis.upper)>0) throw Error('适配范围的下限高于上限。');
    return axis;
  }
  function matchedConditions(value,conditions){
    const {lower,upper,points}=parseAxis(conditions);
    if(!lower&&!upper&&!points.length) return ['不限'];
    const matches=[];
    if((lower||upper)&&(!lower||compare(value,lower)>=0)&&(!upper||compare(value,upper)<=0)){
      if(lower&&upper) matches.push('区间 '+lower+' 至 '+upper);
      else matches.push(lower?'下限 ≥ '+lower:'上限 ≤ '+upper);
    }
    const point=points.find(v=>compare(v,value)===0);
    if(point!==undefined) matches.push('指定版本 '+point);
    return matches;
  }
  function describe(conditions){
    const {lower,upper,points}=parseAxis(conditions);
    const range=lower&&upper ? lower+' 至 '+upper : lower ? '≥ '+lower : upper ? '≤ '+upper : '';
    return [range,...points.map(v=>'= '+v)].filter(Boolean).join(' 或 ')||'不限';
  }
  function query(q,state,known){
    const fail=reason=>({ok:false,reason});
    if(!q.model.trim()||!q.lang.trim()||!version(q.fw)||!version(q.hw)||(q.current!==''&&!packageVersion(q.current))) return fail('请求参数错误');
    if(!['V3 Pro','V3'].includes(q.model)) return fail('型号不可用');
    if(!known.includes(q.lang)) return fail('目标语言不支持');
    const live=state.records.map(r=>r.live).filter(p=>p&&p.model===q.model&&p.lang===q.lang);
    if(!live.length) return fail(state.history.includes(q.model+'|'+q.lang)?'当前无可用发布包':'当前产品该语言从未发布');
    const hits=[];
    for(const pkg of live){
      const fw=matchedConditions(q.fw,pkg.fw),hw=matchedConditions(q.hw,pkg.hw);
      if(fw.length&&hw.length) hits.push({pkg,fw,hw});
    }
    hits.sort((a,b)=>compare(b.pkg.version,a.pkg.version));
    if(!hits.length) return fail('已发布包均不适配');
    const {pkg:p,fw,hw}=hits[0];
    if(!p.file?.url||!p.file?.checksum||!p.file?.size) return fail('生效资源异常');
    const rule='固件 '+q.fw+' 命中'+fw.join('、')+'；硬件 '+q.hw+' 命中'+hw.join('、');
    return {ok:true,pkg:p,matching:hits.map(hit=>hit.pkg.id),rule};
  }
  return {version,packageVersion,compare,parseAxis,describe,query};
})();

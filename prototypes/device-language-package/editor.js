'use strict';
// This archive layout is a prototype fixture. The production format is a technical dependency.
const Archive = (() => {
  const encoder=new TextEncoder();
  const bytes=text=>encoder.encode(text);
  async function resource(data) {
    const checksum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('');
    const url=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(new Blob([data],{type:'application/octet-stream'}));});
    return {url,size:data.length,checksum};
  }
  function sample(config){
    const entries={'config.json':bytes(JSON.stringify(config,null,2))};
    for(const lang of config.languages) entries[lang+'.bin']=bytes('Sample language resource: '+lang+' '+config.version+'\n');
    return new File([fflate.zipSync(entries)],'Language_'+config.version+'_20261211.zip',{type:'application/zip'});
  }
  async function parse(file,known){
    const m=/^([^+]+)_(\d+(?:\.\d+)*)_(\d{8})\.zip$/i.exec(file.name);
    if(!m||!Engine.packageVersion(m[2])) throw Error('演示文件名格式为 语言包名_包版本_YYYYMMDD.zip。');
    if(file.size>2*1024*1024) throw Error('浏览器演示支持 2 MB 内的小样包。');
    let total=0;
    const entries=fflate.unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>{
      total+=f.originalSize;if(total>2*1024*1024)throw Error('演示资源解压后须在 2 MB 内。');return true;
    }});
    if(!entries['config.json'])throw Error('缺少 config.json。');
    const c=JSON.parse(new TextDecoder().decode(entries['config.json']));
    if(!Engine.packageVersion(c.version)||Engine.compare(c.version,m[2])!==0)throw Error('文件名与配置中的包版本不一致或版本非法。');
    if(!Array.isArray(c.languages)||!c.languages.length||new Set(c.languages).size!==c.languages.length)throw Error('语言清单缺失或重复。');
    Engine.parseAxis(c.firmware);Engine.parseAxis(c.hardware);
    return Promise.all(c.languages.map(async lang=>{
      if(!known.includes(lang))throw Error('未知语言：'+lang);
      if(!entries[lang+'.bin']?.length)throw Error('缺少语言资源：'+lang+'.bin');
      return {name:m[1],model:'V3 Pro',version:c.version,lang,langs:c.languages,fw:c.firmware||[],hw:c.hardware||[],file:await resource(entries[lang+'.bin'])};
    }));
  }
  return {sample,parse,resource};
})();

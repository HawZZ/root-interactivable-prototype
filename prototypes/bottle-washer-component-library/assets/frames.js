// Source frames and reusable, separately exported Figma components are listed in evidence.md.
function washV4(p, s) {
  const a = [], hits = [];
  const isS = p.id === 'BW05S', settings = !isS && !!s.washSettings;
  const offline = !s.online, home = !!s.washHome || !s.power || offline;
  const H = home && !isS && !offline && !settings && s.read && !s.loading ? 995 : 852;
  const ink = '#240F1B', gray = '#998F95', bg = '#F9F7F5', white = '#FFFFFF';
  const blue = '#004090', locked = !s.write || !s.online || !s.compatible || !!s.pending;
  const rect = (x,y,w,h,r,fill) => a.push({t:'rect',x,y,w,h,r,fill});
  const dot = (x,y,w,h,fill) => a.push({t:'ellipse',x,y,w,h,fill});
  const text = (x,y,v,size=16,color=ink,weight=400) => a.push({t:'text',x,y,v:String(v),size,color,weight});
  const icon = (x,y,key,size=20,color=ink) => a.push({t:'icon',x,y,key,size,color});
  const img = (x,y,w,h,key) => a.push({t:'img',key:'wash/fig-'+key+'.png',x,y,w,h});
  const hit = (x,y,w,h,act,label,disabled=false) => hits.push({x,y,w,h,act,label,disabled});
  const measured = (v,size) => Array.from(String(v)).reduce((w,c)=> w + (c.charCodeAt(0)>255 ? 1 : /[ iljI.,:]/.test(c) ? .28 : /[MW@]/.test(c) ? .85 : .54)*size,0);
  const center = (x,y,v,size=16,color=ink,weight=400) => text(Math.round(x-measured(v,size)/2),y,v,size,color,weight);
  const right = (x,y,v,size=16,color=ink,weight=400) => text(Math.round(x-measured(v,size)),y,v,size,color,weight);
  const panel = (x,y,w,h) => {
    for (const spread of [9,6,3]) {
      rect(x-spread,y+4-spread,w+spread*2,h+spread*2,24+spread,'#100911');
      a[a.length-1].opacity=.007;
    }
    rect(x,y,w,h,24,white);
  };
  const noRead = !s.read || s.loading;
  const notice = s.pending ? '等待设备确认' : s.notice || (!s.online?'设备离线 · 显示上次值':!s.write?'仅可查看 · 没有操作权限':!s.compatible?'当前版本不支持这项能力':'');
  const translatedMode = {'标准清洗':'Normal','快速清洗':'Rapid','智能清洗':'Smart Mode','强力洗':'Intensive wash','自定义模式':'Custom Mode'};
  const mode = translatedMode[s.mode] || s.mode || (isS?'Custom Mode':'Intensive wash');
  const showStatusBar = (small=false) => {
    const x = small ? 23 : isS ? 53 : 38, y = small ? 16 : 24, k = small ? 308 : isS ? 282 : 285;
    text(x,y,'9:41',small?14:17,ink,600);
    img(k,small?18:26,19,12,'cellular');img(k+26,small?18:26,17,12,'wifi');img(k+50,small?18:26,27,13,'battery');
  };
  const homeIndicator = y => rect(130,y,134,5,2.5,'#000000');
  const card = (x,y,name,asset,sub='',recent=false) => {
    if(offline)y-=isS?25:10;
    const h = isS ? 94 : 124;
    panel(x,y,177,h);img(x+16,y+16,24,24,asset);
    text(x+16,y+(isS?57:49),name,16,ink);
    if(sub)text(x+16,y+92,sub,12,gray);
    if(recent){rect(x+111,y+10,55,22,11,'#D4EBFF');center(x+138,y+14,'Recent',12);}
    if(offline&&isS){rect(x,y,177,h,24,bg);a[a.length-1].opacity=.5;}
    hit(x,y,177,h,'washMode:'+name,'选择 '+name,locked);
  };
  const timerStatus = y => {
    const value = s.washTotalRemaining;
    if(!value)return;
    const w=measured(value,14), x=Math.round((393-w-20)/2);
    img(x,y+1,16,16,'clock');text(x+20,y,value,14,gray);
  };
  const footer = (y,label,enabled) => {
    img(0,y-28,393,20,'footer-fade');rect(0,y-8,393,100,0,bg);
    img(36,y,56,56,home?'timer-control':'stop-control');
    hit(32,y-3,64,64,home?'timer':'stopConfirm',home?'预约启动':'停止程序',locked);
    img(100,y,257,56,enabled?'primary-fill':'idle-button-fill');
    const playing=!home&&s.running, glyph=playing?'pause':'continue', glyphW=playing?20:16;
    const w=measured(label,16), start=229-(w+8+glyphW)/2;
    img(start,y+(playing?18:20),glyphW,playing?20:16,glyph);text(start+glyphW+9,y+19,label,16,white,500);
    hit(100,y,257,56,!s.power?'power':'cycle',!s.power?'开启清洗机':playing?'暂停清洗':home?'开始清洗':'继续清洗',locked||!enabled);
    homeIndicator(y+78);
  };
  rect(0,0,393,H,32,bg);
  if(!settings)img(0,0,393,offline?380:home?420:430,offline?'bg-offline':home?'bg-home':'bg-running');
  showStatusBar(settings);
  if(settings){
    img(15,44,44,44,'s-back');center(196,54,'设置',17,ink,600);hit(8,40,52,52,'washBack','返回清洗机');
  } else {
    img(16,isS?67:62,44,44,isS?'s-back':'p-back');
    center(196,offline?(isS?72:64):(isS?80:76),'Cleaning Machine',isS?17:16,ink,500);
    if(offline&&!noRead)center(196,isS?95:89,'Offline',14,'#DD0011');
    img(isS?333:329,isS?67:62,isS?44:48,44,isS?'s-settings':'p-settings');
    hit(8,53,60,64,'list','返回设备列表');
    if(!noRead)hit(321,51,63,65,isS?'info':'washSettings','设备设置');
  }
  if(noRead) {
    icon(173,275,s.loading?'Clock01':'LockKey',45,gray);center(196,341,s.loading?'正在读取设备':'设备访问已结束',20,ink,500);
    center(196,378,s.loading?'正在获取最新设备状态':'重新获得权限后可查看设备状态',14,gray);homeIndicator(838);return {a,hits,H};
  }
  if(settings){
    rect(16,114,361,80,24,white);img(32,130,48,48,'product-p');text(95,133,'Cleaning Machine',16,ink,500);text(95,161,s.washReferenceSettings?'sn3242348':'BW05P',14,gray);icon(345,146,'ArrowRight01',16,gray);
    rect(16,210,361,182,24,white);text(32,228,'Accessories',14,ink,500);icon(345,228,'ArrowRight01',16,gray);
    for(let i=0;i<2;i++){const y=263+64*i;rect(32,y,329,1,0,'#F0EEEF');img(38,y+15,40,40,'filter-p');text(94,y+19,'Replacement Parts',14,ink,500);text(94,y+39,i||s.washReferenceSettings?'Not Installed':'Remaining life',12,gray);
      dot(332,y+17,29,29,i?'#FF8800':'#E9E7E8');dot(334,y+19,25,25,white);if(i)center(346,y+21,'!',16,'#ED8A23');else{rect(346,y+17,6,2,1,'#F79520');center(346,y+25,s.filter+'%',10,'#D88020',550);}}
    hit(16,210,361,118,'filter','耗材维护',locked);
    text(16,413,'General Settings',14,gray);rect(16,436,361,155,24,white);
    ['Notification','Firmware Upgrade','Share Device'].forEach((t,i)=>{const y=454+i*52;text(32,y,t,14,ink,500);icon(345,y,'ArrowRight01',16,gray);if(i===1){text(292,y,'New',13,gray);dot(329,y+4,7,7,'#F14346')}if(i<2)rect(32,y+33,329,1,0,'#F0EEEF')});
    homeIndicator(838);return {a,hits,H};
  }
  if(offline&&isS)img(85,140,223,166,'product-s-offline');
  else img(102,offline?121:145,190,190,isS?'product-s':'product-p');
  if(home){
    if(isS){
      text(16,offline?341:366,'Recommended',14,ink,500);card(16,390,'Smart Mode','smart');
      text(16,offline?477:502,'Daily Essentials',14,ink,500);card(16,526,offline?'Auto':'Normal','normal');card(201,526,'Rapid','rapid','',true);card(16,628,'Self Clean','selfclean-s');
      text(16,offline?714:739,'Delicate Care',14,gray);footer(760,s.power?'Start':'Power on',!s.power||!!s.washSelection);
    } else {
      text(16,offline?356:366,'Daily Essentials',14,gray,500);
      card(16,390,'Normal','normal','11h 10min');card(201,390,'Rapid','rapid','40 min',true);
      card(16,522,'Intensive wash','intensive','11h 30min');card(201,522,'Steam & Dry','steamdry','11h 10min');
      card(16,654,'Self Clean','selfclean-p','20 min');text(16,offline?786:796,'Custom',14,gray,500);
      if(!offline){
      panel(16,820,177,128);img(32,836,24,24,'custom');text(32,872,'默认自定义 1',16);text(32,914,'1h 40min',12,gray);
      panel(201,820,176,128);img(217,836,24,24,'add');text(217,914,'Add Custom Mode',15);
      hit(16,820,177,128,'washMode:Custom Mode','选择自定义程序',locked);
      if(s.washSelection||!s.power)footer(902,s.power?'Start':'Power on',true);
      }else homeIndicator(838);
    }
  } else {
    const paused=!s.running, cy=isS?418:392;
    const cardH=isS?(paused?226:218):(paused?318:264);
    if(isS){center(196,359,mode,16,ink,500);timerStatus(385);}
    else timerStatus(359);
    panel(16,cy,361,cardH);
    if(!isS)center(196,419,mode,16,ink,500);
    const labels=['Wash','Stream','Dry','Keep warm'], stageMap={'洗涤':0,'清洗':0,'蒸汽':1,'消毒':1,'烘干':2,'储存':3,'保管':3};
    const active=stageMap[s.stage]??0, firstY=isS?(paused?442:438):454;
    const durations=isS?['14:23','09:20','09:20','24h']:['34 min','35 min','20 min','72h'];
    labels.forEach((label,i)=>{
      const yy=firstY+i*52, color=i===active?blue:gray;
      if(i<3)for(let off=24;off<49;off+=4)dot(49,yy+off,1.3,1.3,i<active?blue:'#BEB8BC');
      img(40,yy+1,20,20,i<active?'stage-done':i===active?(isS?'stage-s':'stage-p'):'stage-empty');
      text(76,yy+3,label,16,color,i===active?500:400);
      const val=i<active?'Done':i===active?String(s.remaining??'—'):durations[i];right(353,yy+3,val,16,color,i===active?500:400);
    });
    if(isS){
      const y=paused?660:652;panel(16,y,361,64);img(32,y+20,24,24,'lock');text(64,y+23,'Child lock',16);
      if(s.washLock){rect(311,y+17,50,30,15,'#178EE0');dot(333,y+19,26,26,white)}else img(311,y+17,50,30,'lock-switch');
      hit(16,y,361,64,'washLock','童锁',locked);
    } else if(paused){
      img(169,658,20,20,'edit');text(197,658,'Edit',16);hit(107,639,180,53,'mode','编辑清洗程序',locked);
    }
    footer(760,paused?'Continue':'Pause',true);
  }
  if(offline && !s.washOfflineDismissed){
    panel(16,116,361,98);dot(36,132,32,32,'#FEECEF');img(44,140,16,16,'disconnected');
    text(78,135,'Device offline. Please reconnect the',14);text(78,155,'device.',14);
    text(78,181,'Reconnect Now',14,'#BB1024',500);img(184,182,13,13,'red-next');img(337,136,16,16,'dismiss');
    hit(72,171,157,35,'washReconnect','重新连接设备');hit(323,122,52,50,'washDismissOffline','收起离线提示');
  }
  if(notice&&!offline){
    const y=home&&!isS?109:722;rect(63,y-1,267,26,13,'#FFFFFF');center(196,y+5,notice,13,gray,500);
  }
  return {a,hits,H};
}

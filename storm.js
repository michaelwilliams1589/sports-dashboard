// Storm mode: combines NWS active alerts (U.S. only) with the Open-Meteo forecast
// (thunderstorm weather codes, rain chance, CAPE) into one color-coded status.
const STORM_LEVELS={
  warning:{cls:'storm-red',icon:'🚨',label:'Warning'},
  watch:{cls:'storm-orange',icon:'⚠️',label:'Watch'},
  advisory:{cls:'storm-yellow',icon:'⛈️',label:'Heads up'},
  clear:{cls:'storm-green',icon:'✅',label:'All clear'}
};
function stormIsUS(){const w=HUB.weather||{};return !w.country||w.country==='US'||w.country==='USA';}
function stormForecastUrl(){
  const w=HUB.weather||{};if(w.lat==null||w.lon==null)return null;
  return `https://api.open-meteo.com/v1/forecast?latitude=${w.lat}&longitude=${w.lon}&hourly=weather_code,precipitation_probability,cape&timezone=${encodeURIComponent(HUB.tz||'auto')}&forecast_days=2`;
}
function alertLevel(ev){ev=String(ev||'');if(/warning|emergency/i.test(ev))return 'warning';if(/watch/i.test(ev))return 'watch';return 'advisory';}
async function stormStatus(){
  const w=HUB.weather||{};
  if(w.lat==null)return {level:null,msg:'Pick a city in Customize to turn on storm mode.'};
  const aurl=stormIsUS()?alertsUrl():null;
  const [al,fc]=await Promise.all([
    aurl?jany(aurl).catch(()=>null):Promise.resolve(null),
    jany(stormForecastUrl()).catch(()=>null)
  ]);
  const alerts=((al&&al.features)||[]).map(f=>f.properties||{}).filter(p=>p.event);
  const order=['warning','watch','advisory'];
  alerts.sort((a,b)=>order.indexOf(alertLevel(a.event))-order.indexOf(alertLevel(b.event)));
  // Forecast for the rest of today (local)
  let thunder=0,maxPop=0,maxCape=0,firstStorm='';
  if(fc&&fc.hourly){
    const h=fc.hourly,today=todayCT();
    const nowH=new Date().toLocaleString('sv-SE',{timeZone:hubTz()}).slice(0,13).replace(' ','T');
    h.time.forEach((t,i)=>{
      if(t.slice(0,10)!==today||t.slice(0,13)<nowH)return;
      const code=h.weather_code[i],pop=h.precipitation_probability?.[i]||0,cape=h.cape?.[i]||0;
      if(code>=95){thunder++;if(!firstStorm)firstStorm=t;}
      maxPop=Math.max(maxPop,pop);maxCape=Math.max(maxCape,cape);
    });
  }
  let level='clear',msg;
  const top=alerts[0];
  if(top){
    level=alertLevel(top.event);
    msg=`${top.event}${alerts.length>1?` (+${alerts.length-1} more)`:''}`;
  }else if(thunder){
    level='advisory';
    let hh=parseInt(firstStorm.slice(11,13),10);const ap=hh>=12?'PM':'AM';hh=hh%12||12;
    msg=`Thunderstorms possible today, starting around ${hh} ${ap} (rain chance up to ${maxPop}%).`;
  }else if(maxCape>=1500&&maxPop>=40){
    level='advisory';msg=`Unstable air and a ${maxPop}% rain chance today. Storms could pop up.`;
  }else{
    msg=fc?`No storms expected today${maxPop?` (rain chance up to ${maxPop}%)`:''}.`:'Forecast unavailable right now.';
    if(!fc&&!al)level=null;
  }
  return {level,msg,alerts,thunder,maxPop,maxCape,source:(aurl?'NWS alerts + ':'')+'Open-Meteo forecast',nws:!!aurl,alertsOk:!!al};
}
function stormBannerHtml(s,link){
  if(!s||!s.level)return s&&s.msg?`<div class="note">${esc(s.msg)}</div>`:'';
  const L=STORM_LEVELS[s.level];
  const q=s.level==='clear'?'Storm today? No':s.level==='advisory'?'Storm today? Possible':'Storm today? Yes';
  const inner=`<div class="storm-q">${L.icon} ${esc(q)} <span class="pill">${esc(L.label)}</span></div><div>${esc(s.msg)}</div>${link?'<div class="more">Radar &amp; details →</div>':''}`;
  return link?`<a class="storm-banner ${L.cls}" href="storm.html">${inner}</a>`:`<div class="storm-banner ${L.cls}">${inner}</div>`;
}

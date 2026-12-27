'use strict';
function openBeat(replay=false){
  let config={...Momentum.defaults,...state.beat},history,result,request=0;
  if(replay)config={...Momentum.defaults,symbol:'QQQ',cash:5000};
  const input=(k,title,step='1')=>`<label>${title}<input class="textbox" id="bm${k}" type="number" step="${step}" value="${config[k]}"></label>`;
  const menu=(k,title,items)=>`<label>${title}<select id="bm${k}">${Object.entries(items).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')}</select></label>`;
  dialog('Beat the Market',`<div id="beat">
    <div id="qqIntro" hidden>QQQ · Nasdaq-100 proxy &nbsp; / &nbsp; Dukascopy bid quotes · Estimated VWAP using quote volume</div>
    <form class="row" id="bmForm"><input id="bmSymbol" aria-label="Intraday ticker" maxlength="15" required class="textbox" value="${esc(config.symbol)}"><button class="secondary">Load ticker</button><button class="plain" type="button" id="bmRefresh">Refresh</button><div class="spacer"></div><button class="link" type="button" id="bmReset">Restore SPY defaults</button><button class="primary" type="button" id="bmSave">Save settings</button></form>
    <div id="bmFields">${input('cash','Cash ($)')}${input('budget','Cap $ · 0 off','0.01')}${input('days','Lookback')}${input('width','Band width ×','0.1')}${input('fee','$/share/side','0.0005')}${menu('side','Direction',{both:'Both',long:'Long only',short:'Short only'})}${menu('stop','Exit',{vwap:'Band + VWAP',current:'Current band',opposite:'Opposite band'})}${menu('size','Exposure',{fixed:'1× fixed',dynamic:'Risk target · 4× cap'})}</div>
    <div id="bmStatus" role="status"></div>
    <div id="bmResult" hidden>
      <div id="bmStats"></div>
      <div id="qqOverview" hidden>
        <div class="row"><strong id="qqDate"></strong><span id="qqEquity"></span><span id="qqHold"></span><button class="link" id="qqExport">Export all trades</button></div>
        <svg id="qqCurve" viewBox="0 0 840 190" role="img" aria-label="Account value compared with holding QQQ"></svg>
        <small>Hover to compare balances. Click a date to inspect trades. Bid quotes omit bid–ask spreads and exchange volume. Price returns exclude dividends.</small>
      </div>
      <div id="bmSession"><button id="backToCurve" class="link" hidden>‹ Three-year chart</button>
      <div class="row"><select id="bmDay" aria-label="Inspect session"></select><small id="bmInfo"></small><div class="spacer"></div><span class="bmKey">Price</span><span class="bmKey">Bands</span><span class="bmKey">VWAP</span><button class="link" id="bmExport">Export all trades</button></div>
      <svg id="bmGraph" viewBox="0 0 840 170" role="img" aria-label="Intraday price, upper and lower boundaries, VWAP and fills"></svg>
      <div id="bmOrders"></div></div>
    </div>
    <details><summary>How this test works</summary><p>Daily positions start flat. Every half hour from 10:00 to 15:30 New York time, a close above the upper band signals long and a close below the lower band signals short. The next five-minute bar’s open fills the order. All positions close by 16:00.</p>
    <p>At each time, average the absolute moves from the open at that time over the prior lookback sessions. Multiply by band width. Raise the higher of today’s open and the previous close by that fraction and lower the smaller reference by the same fraction. Current-band exits close a trade when price crosses back inside. With VWAP enabled, crossing the volume-weighted price also exits. Opposite-band exits wait for a break through the far band. An opposing signal can reverse the trade.</p>
    <p>A positive dollar cap limits each entry to whole shares at the actual fill price, before fees. Zero disables the cap. If one share costs more than the cap, the signal is skipped. Fixed sizing divides start-of-day equity by the opening price and rounds down. Risk targeting scales this by 2% divided by the sample standard deviation of prior daily returns, capped at 4×. Leverage can magnify losses. Default cost includes $0.0035 commission and $0.001 slippage per share each way. No borrowing costs, taxes or dividends. Hold is a price-only comparison from the first tested open to the last close. Drawdown uses end-of-day balances.</p>
    <p>Adaptation of Zarattini, Aziz &amp; Barbon, September 2025, SSRN 4824172. The QQQ archive uses Dukascopy one-minute ETF CFD bid candles aggregated to five minutes. The regular ticker lookup uses Yahoo Finance. Both feeds approximate VWAP using volume times the average of high, low and close. Only complete regular sessions count. After gaps, the prior complete close is used. This short sample differs from the paper’s one-minute history.</p></details>
    </div>`);
  const host=$('beat');
  for(const k of ['side','stop','size'])$('bm'+k).value=config[k];
  const live=()=>host===$('beat')&&$('modal').open;
  function message(t){put('bmStatus',t)}
  async function fetchData(symbol,refresh=false){
    const id=++request;
    show('bmResult',false);$('bmSave').disabled=true;history=null;result=null;
    if(!/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol))return message('Enter a US ticker such as SPY.');
    message('Loading '+symbol+' intraday data…');
    try{
      const cached=refresh?'':await native('minuteCache',{symbol});
      const raw=cached||await native('intraday',{symbol});
      if(!live()||id!==request)return;
      const parsed=Momentum.parse(JSON.parse(raw),symbol);
      if(parsed.sessions.length<3)throw Error('Insufficient complete sessions. Try SPY.');
      if(!cached)await native('minuteSave',{symbol,text:raw});
      if(!live()||id!==request)return;
      history=parsed;config.symbol=symbol;$('bmSymbol').value=symbol;calculate();
    }catch(e){if(live()&&id===request)message('Could not load '+symbol+'. Try Load ticker for cached data or restore SPY defaults.')}
  }
  function calculate(){
    if(!history)return;
    const old=result?.days[Number($('bmDay').value)]?.date;
    for(const k of ['days','width','fee','cash','budget'])config[k]=$('bm'+k).valueAsNumber;
    for(const k of ['side','stop','size'])config[k]=$('bm'+k).value;
    try{result=Momentum.run(history.sessions,config,history.start)}catch(e){result=null;show('bmResult',false);$('bmSave').disabled=true;message(e.message);return}
    const {days,trades,ret,dd,equity,hold}=result;
    $('bmSave').disabled=false;show('bmResult',true);
    message(config.symbol+' · '+fmt(days[0].date)+' – '+fmt(days.at(-1).date)+' · '+days.length+' tested days · '+history.skipped+' partial days skipped · Yahoo Finance 5 min · '+(config.size==='dynamic'?'Leveraged simulation':'30 min signals'));
    if(replay)message(fmt(days[0].date)+' – '+fmt(days.at(-1).date)+' · '+days.length+' tested sessions · '+(history.partial+history.missing)+' incomplete or missing dates excluded · 5 min bars · 30 min signals');
    $('bmStats').innerHTML=[['Return',pct(ret)],['Buy & hold',pct(hold)],['End balance',usd(equity)],['Drawdown',pct(dd)],['Trades',trades.length],['Win rate',rate(trades.filter(t=>t.profit>0).length,trades.length)]].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('');
    $('bmDay').innerHTML=days.map((d,i)=>'<option value="'+i+'">'+fmt(d.date)+' · '+d.orders.length+(d.orders.length===1?' trade':' trades')+'</option>').join('');
    const prev=days.findIndex(d=>d.date===old);
    $('bmDay').value=prev>=0?prev:Math.max(0,days.findLastIndex(d=>d.orders.length));
    $('bmExport').disabled=!trades.length;
    inspect();if(replay){curve();view(true)}
  }
  function curve(){
    const days=result.days,series=[{equity:config.cash,hold:config.cash},...days];
    const vals=series.flatMap(d=>[d.equity,d.hold]);
    const low=Math.min(...vals),range=Math.max(1,Math.max(...vals)-low);
    const x=i=>8+743*i/days.length,y=v=>160-145*(v-low)/range;
    const path=k=>series.map((d,i)=>(i?'L':'M')+x(i).toFixed(2)+','+y(d[k]).toFixed(2)).join('');
    let s='';
    for(let i=0;i<5;i++){
      const v=low+i*range/4;
      s+='<path d="M8 '+y(v)+' H751" stroke="#dee8e4"/><text x="760" y="'+(y(v)+4)+'">'+usd(v)+'</text>';
    }
    for(let j=0;j<7;j++){
      const k=Math.round(j*(days.length-1)/6);
      s+='<text x="'+x(k+1)+'" y="182" text-anchor="'+(j===0?'start':j===6?'end':'middle')+'">'+fmt(days[k].date)+'</text>';
    }
    for(const [key,c] of [['hold','#b67423'],['equity','#08795e']])
      s+='<path d="'+path(key)+'" stroke="'+c+'" stroke-width="2" fill="none"/>';
    const svg=$('qqCurve');
    svg.innerHTML=s+'<path id="qqCursor" d="M0 6V164" stroke="#536b68" stroke-dasharray="3 3"/>';
    function point(i){
      const d=days[i];
      $('qqCursor').setAttribute('transform','translate('+x(i+1)+',0)');
      put('qqDate',fmt(d.date));
      put('qqEquity','Strategy '+usd(d.equity));put('qqHold','Buy & hold '+usd(d.hold));
    }
    const index=e=>Math.max(0,Math.min(days.length-1,Math.round(((e.clientX-svg.getBoundingClientRect().left)/svg.clientWidth*840-8)/743*days.length)-1));
    svg.onmousemove=e=>point(index(e));svg.onmouseleave=()=>point(days.length-1);
    svg.onclick=e=>{$('bmDay').value=index(e);inspect();view(false)};
    point(days.length-1);
  }
  function view(overview){
    show('qqOverview',overview);show('bmSession',!overview);
    if(history?.start)show('backToCurve',!overview);
  }
  function inspect(){
    const d=result.days[Number($('bmDay').value)],a=d.trace;
    const vals=a.flatMap(b=>[b.upper,b.lower,b.c,b.vwap]).filter(v=>v!==null).concat(d.orders.flatMap(t=>[t.price,t.exit]));
    const min=Math.min(...vals),span=Math.max(.001,Math.max(...vals)-min);
    const x=k=>8+k*754/78,y=v=>141-125*(v-min)/span;
    const path=(key)=>a.map((b,i)=>b[key]==null?'':(i===0||a[i-1][key]==null?'M':'L')+x(i+1)+','+y(b[key])).join('');
    let s='';
    for(let i=0;i<=4;i++){const v=min+i*span/4;s+='<path d="M8 '+y(v)+' H762" stroke="#e6ece9"/><text x="771" y="'+(y(v)+4)+'">'+(v>5?usd(v):price(v))+'</text>'}
    for(let i=6;i<=78;i+=12)s+='<text text-anchor="middle" x="'+x(i)+'" y="163">'+Momentum.time(570+i*5)+'</text>';
    for(const [key,color] of [['upper','#b97727'],['lower','#b97727'],['vwap','#7555c3'],['c','#08785c']])s+='<path d="'+path(key)+'" stroke="'+color+'" fill="none" stroke-width="'+(key==='c'?2:1.4)+'" '+(key.endsWith('er')?'stroke-dasharray="5 4"':'')+'/>';
    for(const t of d.orders)for(const [at,v,fill] of [[t.at,t.price,'#167fc1'],[t.end,t.exit,'#c45238']])s+='<circle cx="'+x((at-570)/5)+'" cy="'+y(v)+'" r="4.6" fill="'+fill+'" stroke="white"><title>'+Momentum.time(at)+' '+price(v)+'</title></circle>';
    $('bmGraph').innerHTML=s;
    put('bmInfo',config.budget?usd(config.budget)+' cap':d.qty+' shares · '+d.leverage.toFixed(2)+'×');
    $('bmOrders').innerHTML=d.orders.length?'<table><thead><tr><th>Position</th><th>Shares</th><th>Entry ET · blue</th><th>Exit ET · orange</th><th>Reason</th><th>Net P/L</th></tr></thead><tbody>'+d.orders.map(t=>'<tr><td>'+(t.dir===1?'Long':'Short')+'</td><td>'+t.qty+'</td><td>'+Momentum.time(t.at)+' · '+price(t.price)+'</td><td>'+Momentum.time(t.end)+' · '+price(t.exit)+'</td><td>'+t.reason+'</td><td class="'+color(t.profit)+'">'+usd(t.profit)+'</td></tr>').join('')+'</tbody></table>':'<p>No trades on this session. Choose another date above.</p>';
  }
  $('bmDay').onchange=inspect;
  $('bmFields').oninput=calculate;
  $('bmForm').onsubmit=e=>{e.preventDefault();fetchData($('bmSymbol').value.trim().toUpperCase())};
  $('bmRefresh').onclick=()=>fetchData($('bmSymbol').value.trim().toUpperCase(),true);
  $('bmReset').onclick=()=>openBeatDefaults();
  function openBeatDefaults(){
    const saved=state.beat;state.beat=null;openBeat();state.beat=saved;
  }
  $('bmSave').onclick=()=>{
    if(!result)return;
    if($('bmSymbol').value.trim().toUpperCase()!==config.symbol)return message('Load your typed ticker before saving.');
    state.beat={...config};persist();$('bmSave').textContent='Saved ✓';
  };
  host.oninput=()=>{$('bmSave').textContent='Save settings'};
  $('bmExport').onclick=async()=>{
    const lines=['Symbol,Date,Direction,Shares,Entry ET,Entry price,Exit ET,Exit price,Reason,Net profit USD'];
    for(const t of result.trades)lines.push([config.symbol,t.date,t.dir===1?'Long':'Short',t.qty,Momentum.time(t.at),t.price,Momentum.time(t.end),t.exit,t.reason,t.profit.toFixed(4)].join(','));
    try{await native('export',{symbol:config.symbol,text:lines.join('\r\n')})}catch(e){error(e)}
  };
  if(replay){
    show('bmForm',false);show('qqIntro',true);
    history=Momentum.archive(QQQ_ARCHIVE);
    $('backToCurve').onclick=()=>view(true);
    $('qqExport').onclick=()=>$('bmExport').click();
    put('dialogText','This is a separate historical estimate. Change one rule at a time to see the effect. Your saved strategy stays unchanged.');
    calculate();
  }else fetchData(config.symbol);
}

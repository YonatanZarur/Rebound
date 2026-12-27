'use strict';
const $=id=>document.getElementById(id);
const paths={
  panel:'M3 5q0-2 2-2h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2ZM9 3v18',
  buy:'M5 5l14 14M6 19h13V6',sell:'M5 19L19 5M6 5h13v13',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.3Q12 12.5 12 14M12 17v.2',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5M12 7v.2',
  bookmark:'M5 5q0-2 2-2h10q2 0 2 2v16l-7-5-7 5Z',
  folder:'M2 6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z',
  reset:'M3 10a9 9 0 1 1 1 7M3 4v6h6', refresh:'M3 10a9 9 0 0 1 16-4l2 3M21 4v5h-5M21 14a9 9 0 0 1-16 4l-2-3M3 20v-5h5',
  down:'M6 9l6 6 6-6', x:'M5 5l14 14M5 19L19 5',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4M17 3v4M3 10h18M8 14h2M14 14h2M8 17h2',
  tune:'M3 6h8m4 0h6M3 12h2m4 0h12M3 18h11m4 0h3M11 4h4v4h-4ZM5 10h4v4H5ZM14 16h4v4h-4Z',
  settings:'M5 3v5M5 12v9M3 8h4v4H3ZM12 3v10M12 17v4M10 13h4v4h-4ZM19 3v3M19 10v11M17 6h4v4h-4Z',
  export:'M12 3v12M7 10l5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6'
};
const icon=k=>`<svg aria-hidden="true" width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
const native=(op,msg={})=>window.webkit.messageHandlers.native.postMessage({op,...msg});
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const day=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
const fmt=d=>day.format(new Date(d));
const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const usd=v=>money.format(v);
const detailed=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:4});
const price=v=>v<1?'$'+Number(v.toFixed(7)):detailed.format(v);
const sign=v=>v>0?'+':v<0?'−':'';
const pct=(v,n=2)=>(Math.abs(v)<1e-12?'':sign(v))+Math.abs(v*100).toFixed(n)+'%';
const color=v=>v>0?'positive':v<0?'negative':'';
const put=(id,text)=>$(id).textContent=text;
const show=(id,visible)=>$(id).hidden=!visible;
let state={saved:[],recent:[]},p={...Engine.presets[0]},data,bars,r,chartMode='price',expanded=-1,visibleRows=100,toastTimer,loadID=0,drawID;
function toast(msg){put('toast',msg);show('toast',true);clearTimeout(toastTimer);toastTimer=setTimeout(()=>show('toast',false),3800)}
function error(e){
  if($('modal').open){put('error',e.message||e);show('error',true)}
  else toast(e.message||e);
}
function persist(){
  if(!data)return;
  if(!Engine.validate(p))state.current={...p};
  native('save',{text:JSON.stringify(state)}).catch(error);
}
function segments(id,value){
  for(const b of $(id).children){b.classList.toggle('active',b.dataset.id===value);b.setAttribute('aria-pressed',b.dataset.id===value)}
}
function dialog(title,html){
  $('modal').classList.toggle('correlationDetails',title==='Correlation details');
  $('modal').classList.toggle('building',title==='Create strategy'||title==='Edit strategy');
  $('modal').classList.toggle('swing',title==='Compare swing strategies');
  $('modal').classList.toggle('intraday',title==='Beat the Market');
  $('modal').classList.toggle('picking',title==='Choose a stock');
  put('dialogTitle',title);
  $('content').innerHTML=html;
  show('error',false);
  if(!$('modal').open)$('modal').showModal();
  $('modal').scrollTop=0;
  window.reboundGuide?.opened(title);
}
function closeDialog(){$('modal').close()}
$('close').onclick=closeDialog;
$('modal').onclose=()=>{
  // A delayed close event can arrive after the next dialog has already opened.
  if($('modal').open)return;
  loadID++;$('refresh').disabled=false;$('content').replaceChildren()};
$('modal').onclick=e=>{if(e.target===$('modal')&&!e.target.matches(':hover'))closeDialog()};
for(const el of document.querySelectorAll('[data-icon]'))el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon));
for(const el of document.querySelectorAll('[data-field]')){
  const {field:k,prefix,suffix}=el.dataset,step=el.classList.contains('stepper');
  el.innerHTML=`${step?'<button aria-label="One fewer day">−</button>':prefix||''}<input type="text" inputmode="decimal" autocomplete="off" id="${k}" aria-label="${el.getAttribute('aria-label')||document.querySelector('label[for='+k+']')?.textContent||k}">${step?'<button aria-label="One more day">+</button>':suffix||''}`;
  const input=$(k);
  input.oninput=()=>{
    const s=input.value.trim().replace(/^[$]/,'').replace(/%$/,'');
    p[k]=/^(?:\d+|\d{1,3}(?:,\d{3})+)?(?:\.\d*)?$/.test(s)&&s!==''?Number(s.replaceAll(',','')):NaN;
    update();
  };
  function adjust(delta){input.value=Math.max(k==='cost'?0:1,(p[k]||0)+delta);input.oninput()}
  input.onkeydown=e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();adjust(e.key==='ArrowUp'?1:-1)}if(e.key==='Enter')input.blur()};
  if(step){el.firstChild.onclick=()=>adjust(-1);el.lastChild.onclick=()=>adjust(1)}
}
Swing.wire();Builder.wire();
let lastMode='',lastPreset=null;
function setPanel(open){
  show('sidebar',open);show('showSidebar',!open);
  scheduleChart();
}
$('hideSidebar').onclick=()=>setPanel(false);
$('showSidebar').onclick=()=>setPanel(true);
function setTrades(open){
  show('tradeList',open);
  show('export',open);
  $('toggleTrades').setAttribute('aria-expanded',String(open));
  $('results').classList.toggle('compactLog',!open);
  scheduleChart();
}
$('toggleTrades').onclick=()=>setTrades($('tradeList').hidden);
setTrades(false);
function briefRules(){
  const current=p.mode==='custom'?(p.customId||p.customName):p.preset;
  if(lastPreset!==current){
    $('buyFold').open=$('sellFold').open=false;
    lastPreset=current;
  }
  const num=v=>Number.isFinite(v)?v:'…';
  const desc=g=>g.items.length===1?'1 condition':g.items.length?(g.join==='all'?'All':'Any')+' of '+g.items.length+' conditions':'';
  let buy='',sell=[];
  switch(p.mode){
    case 'custom':
      buy=desc(p.rules.buy);
      if(p.rules.sell.items.length)sell.push(desc(p.rules.sell));
      if(p.trailing)sell.push(num(p.trailPct)+'% trail');
      break;
    case 'rsi':buy='RSI '+num(p.rsiDays)+' below '+num(p.oversold)+' · '+num(p.trend)+'d trend';if(p.signalExit)sell.push(num(p.recovery)+'d recovery');break;
    case 'channel':buy=num(p.channel)+'d high · '+num(p.trend)+'d trend';if(p.signalExit)sell.push(num(p.trail)+'d low');break;
    case 'cross':buy=num(p.fast)+'d crosses above '+num(p.slow)+'d';if(p.signalExit)sell.push('Reverse cross');break;
    case 'range':buy='$'+num(p.low)+' – $'+num(p.high)+' · '+num(p.days)+'d'+(p.prior?' · Prior range':'');break;
    case 'drop':buy=num(p.drop)+'% dip · '+num(p.lookback)+'d high';break;
  }
  if(p.targetOn!==false)sell.push((p.unit==='$'?'$'+num(p.price):num(p.gain)+'%')+' target');
  if(p.stop)sell.push(num(p.loss)+'% stop');
  if(p.timeOn!==false)sell.push(num(p.limit)+'d max');
  put('buyBrief',buy);put('sellBrief',sell.join(' · '));
}


function filterLabel(q){
  return [q.quiet,q.confirm?'Strength':''].filter(Boolean).join(' + ')||'Off';
}
const filtering=q=>!!(q.quiet||q.confirm);
const noFilters=q=>({...q,quiet:'',confirm:false});
$('filters').onclick=()=>{
  const canCheck=bars?.length && bars.every(b=>b.h>0&&b.l>0);
  dialog('Rebound filters',`<form id="filterForm">
    <p>Test whether waiting for a quieter day or a stronger move changes the outcome of your buy rules.</p>
    <div class="row"><label for="pattern">Quiet setup day</label><select id="pattern">
      <option value="">Any day</option><option value="NR4">NR4 · 4 days</option><option value="NR7">NR7 · 7 days</option><option value="Triangle">Triangle</option>
    </select></div>
    <p id="patternNote"></p>
    <div class="row"><label for="strength">Wait for strength</label><input id="strength" type="checkbox" role="switch"></div>
    <p>After the setup, wait for a close above both its closing price and the day’s upper band. Buy at the next open.</p>
    <div id="timing" hidden>
      <div class="row"><label for="deadline">Wait up to <input class="textbox" id="deadline" type="number" min="1" max="250" step="1" required> days</label>
      <label for="factor">Strength <input class="textbox" id="factor" type="number" min="0.01" max="10" step="any" required> ×</label></div>
      <p>The band starts at the higher of today’s open and yesterday’s close. At 1×, add the average absolute open-to-close percentage move of the previous 14 sessions.</p>
    </div>
    <div id="preview" aria-live="polite"></div>
    <p class="credit">Daily adaptation of Zarattini, Aziz &amp; Barbon (2025). Their SPY study traded intraday. See How it works for the differences.</p>
    <div class="row"><button class="link" id="clearFilter" type="button">Turn both off</button><button class="primary">Apply filters</button></div>
  </form>`);
  $('pattern').value=p.quiet||'';
  $('strength').checked=!!p.confirm;
  $('deadline').value=p.wait??5;
  $('factor').value=p.scale??1;
  for(const opt of $('pattern').options)opt.disabled=!canCheck&&!!opt.value;
  const collect=()=>{
    const q={...p,quiet:$('pattern').value,confirm:$('strength').checked};
    if(q.confirm){q.wait=Number($('deadline').value);q.scale=Number($('factor').value)}
    return q;
  };
  function preview(){
    const q=collect();
    $('factor').disabled=$('deadline').disabled=!q.confirm;
    show('timing',q.confirm);
    put('patternNote',!canCheck?'High and Low prices are missing. Refresh your ticker or import a CSV with both columns.':q.quiet==='Triangle'?'The final setup day’s high and low must be strictly inside both previous days’ ranges.':q.quiet?'The final setup day must have the smallest high-to-low range in the last '+q.quiet.slice(2)+' sessions, including ties.':'Optional. NR4 and NR7 check for an unusually narrow daily range. Triangle checks for a range inside both prior days.');
    show('preview',filtering(q));
    if(!filtering(q))return;
    try{
      const base=Engine.run(bars,noFilters(q)),test=Engine.run(bars,q);
      const row=(label,z)=>`<tr><td>${label}</td><td>${z.closed}</td><td class="${color(z.ret)}">${pct(z.ret)}</td><td>${pct(z.drawdown)}</td></tr>`;
      $('preview').innerHTML='<table><thead><tr><th>Same dates</th><th>Closed</th><th>Return</th><th>Drawdown</th></tr></thead><tbody>'+row('Original',base)+row('Filtered',test)+'</tbody></table>'+
        '<small>'+(test.closed<10?'Small sample. ':'')+(q.confirm?test.expired+' setups expired. ':'')+(test.armed>=0?'Waiting for a signal. ':'')+(test.closed<test.trades.length?'One open position.':'')+'</small>';
    }catch(e){put('preview',e.message)}
  }
  $('clearFilter').onclick=()=>{$('pattern').value='';$('strength').checked=false;preview()};
  $('filterForm').oninput=preview;
  $('filterForm').onsubmit=e=>{
    e.preventDefault();
    const q=collect();
    if(q.quiet&&!canCheck)return error('Select Any day to turn off the quiet-day rule.');
    p=q;closeDialog();sync();
  };
  preview();
};

function sync(){
  for(const box of document.querySelectorAll('[data-field]')){
    const k=box.dataset.field;
    $(k).value=Number.isFinite(p[k])?p[k]:'';
  }
  for(const k of ['prior','stop'])$(k).checked=p[k];
  Swing.syncFields();
  segments('mode',p.mode);segments('unit',p.unit);segments('period',p.period);segments('chartMode',chartMode);
  show('range',p.mode==='range');show('dropFields',p.mode==='drop');show('priorSection',p.mode==='range');show('priorDetails',p.prior);
  $('price').parentNode.hidden=p.unit!=='$';$('gain').parentNode.hidden=p.unit==='$';
  put('targetLabel',p.unit==='$'?'Target price':'Target gain');
  $('targetLabel').htmlFor=p.unit==='$'?'price':'gain';
  $('loss').parentNode.hidden=!p.stop;
  $('targetLabel').title='Exit on the next open after a close at or above the target.';
  update();
}
function update(){
  if(!data)return;
  expanded=-1;visibleRows=100;r=null;
  Swing.refresh();Builder.sidebar();briefRules();presetLabel();
  put('filterStatus',filterLabel(p));
  $('filters').classList.toggle('enabled',filtering(p));
  
  put('symbol',data.symbol);put('name',data.name);put('source',data.source);
  $('refresh').title=data.source==='CSV'?'Imported data. Import under a new label to update.':'Refresh '+data.symbol+' prices from Yahoo Finance';
  show('refresh',data.source!=='CSV');
  bars=Engine.select(data.bars,p);
  put('dates',bars.length?fmt(bars[0].d)+' – '+fmt(bars.at(-1).d):'No data in range');
  try{ r=Engine.run(bars,p,data.bars) }catch(e){
    put('warning',e.message);show('warning',true);show('results',false);return;
  }
  show('warning',false);show('results',true);
  show('comparison',filtering(p));
  if(filtering(p)){
    const base=Engine.run(bars,noFilters(p));
    put('comparison','Without filters on these dates   ·   '+pct(base.ret)+' return   ·   '+pct(base.drawdown)+' drawdown   ·   '+base.closed+' closed trades');
  }
  put('ret',pct(r.ret));$('ret').className=color(r.ret);
  put('balance',usd(r.equity.at(-1))+' ending value');
  put('bench',pct(r.benchmark));put('compare',r.initial===p.cash?usd(r.hold.at(-1))+' ending value':usd(r.initial)+' invested');
  put('win',r.closed?(r.wins/r.closed*100).toFixed(1).replace(/\.0$/,'')+'%':'—');
  put('wins',r.closed?`${r.wins} of ${r.closed} closed trades`:'No closed trades');
  put('dd',pct(r.drawdown));
  put('count',r.trades.length);
  const hits=r.trades.filter(t=>t.reason==='Target').length;
  put('sample',r.closed>0?(r.closed<10?'Small sample · ':'')+(p.targetOn===false?r.closed+' closed trades':hits+' of '+r.closed+' hit target'):'');
  $('sample').style.color=r.closed<10?'#92602e':'#56716a';
  $('export').disabled=!r.trades.length;
  show('empty',!r.trades.length);
  const low=Math.min(...bars.map(b=>b.c)),high=Math.max(...bars.map(b=>b.c));
  const outside=p.mode==='range' && (p.low>high||p.high<low);
  put('empty',outside?'No entries. '+data.symbol+' closed between '+price(low)+' and '+price(high)+' in this period. Adjust the buy range or choose % drop.':'No entries in this period. Try a wider range, fewer consecutive days or a longer test period.');
  if(!r.trades.length&&filtering(p)&&!outside)put('empty','No entries passed these rules. Open Rebound filters to compare with the original setup.');
  if(r.signals&&!r.trades.length)put('empty',r.signals.some(s=>s.ready)?'No entries. Try a longer test period or adjust the swing rules.':'Not enough earlier prices to calculate the indicators. Shorten the lookbacks or load more data.');
  show('pending',!!r.pending||r.armed>=0);
  put('pending',r.pending+' signal on the last close. No next open is available for the fill.');
  if(r.armed>=0)put('pending','Setup on '+fmt(bars[r.armed].d)+'. Still waiting for strength at the end of the test.');
  put('note',`Simulated returns · Signals at close, trades at next open · Excludes dividends and taxes`);
  configureView();persist();
}
let studyIndex=1;
const studyDays=()=>p.horizons||[5,10,20];
const rate=(up,count)=>count?(up/count*100).toFixed(1).replace(/\.0$/,'')+'%':'—';
const changeCell=value=>value===null?'<td title="No complete period">—</td>':'<td class="'+color(value)+'">'+pct(value)+'</td>';
function drawStudy(){
  const stats=r.stats;
  $('statRows').innerHTML=stats.map((s,i)=>{
    const label=s.days+(s.days===1?' day':' days');
    const up=s.count?rate(s.up,s.count)+' <small>'+s.up+' of '+s.count+'</small>':'—';
    return '<tr data-row="'+i+'" class="'+(i===studyIndex?'chosen':'')+'"><td><button aria-pressed="'+(i===studyIndex)+'">'+label+'</button></td><td>'+up+'</td><td title="'+s.marketUp+' of '+s.marketCount+' possible starts">'+rate(s.marketUp,s.marketCount)+'</td>'+[s.median,s.avg,s.worst,s.best].map(changeCell).join('')+'</tr>';
  }).join('');
  const s=stats[studyIndex];
  const describe=v=>'<b class="'+color(v)+'">'+pct(v)+'</b>';
  $('influence').innerHTML='<b>Day '+s.days+'</b>'+(s.count>=2?
    ' &nbsp; Average '+describe(s.avg)+' &nbsp; · &nbsp; Without best '+describe(s.withoutBest)+' &nbsp; · &nbsp; Without worst '+describe(s.withoutWorst):
    s.count?' &nbsp; Only one complete observation.':' &nbsp; No entries have enough follow-up in these dates.');
}
$('statRows').onclick=e=>{
  const row=e.target.closest('tr');if(!row)return;
  studyIndex=Number(row.dataset.row);
  drawStudy();$('statRows').children[studyIndex].querySelector('button').focus({preventScroll:true});
};
$('editDays').onclick=()=>{
  dialog('Days after entry','<form><p>Compare three holding periods. Count the entry session as day 1. These periods only affect this view.</p><div class="row">'+studyDays().map((n,i)=>'<label>Period '+(i+1)+'<input class="textbox horizon" required type="number" step="1" min="1" max="30000" value="'+n+'"></label>').join('')+'</div><br><div class="row"><button type="button" id="resetDays" class="link">Restore 5, 10, 20</button><button class="primary">Apply days</button></div></form>');
  const fields=Array.from(document.querySelectorAll('.horizon'));
  $('resetDays').onclick=()=>fields.forEach((f,i)=>f.value=[5,10,20][i]);
  $('content').querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const days=fields.map(f=>Number(f.value));
    if(days[0]>=days[1]||days[1]>=days[2])return error('Enter three different periods in increasing order.');
    p.horizons=days;closeDialog();update();
  };
};
function configureView(){
  if(chartMode==='after'&&lastMode!=='after')setTrades(true);
  lastMode=chartMode;
  const after=chartMode==='after';
  show('avgBar',chartMode==='price');
  show('plot',!after);show('legend',!after);show('study',after);show('editDays',after);
  show('tradeHeader',!after);show('afterHeader',after);
  $('logTable').classList.toggle('follow',after);
  if(!r)return;
  if(after){
    r.stats??=Engine.afterEntry(bars,r.trades,studyDays());
    $('afterHeader').innerHTML='<th>Entry</th>'+studyDays().map(n=>'<th>Day '+n+'</th>').join('')+'<th>Trade return</th><th></th>';
    drawStudy();
  }
  renderTable();scheduleChart();
}
function studyRow(t,i){
  const cells=r.stats.map(s=>changeCell(s.returns[i])).join('');
  const notes=r.stats.map(s=>{
    const b=bars[t.entry+s.days-1];
    return 'Day '+s.days+' '+(b?fmt(b.d)+' at '+price(b.c):'outside this period');
  }).join(' · ');
  const extra=expanded===i?'<tr><td class="detail" colspan="6">'+notes+'. '+(t.reason==='Open'?'Still held on ':'Sold on ')+fmt(bars[t.exit].d)+' at '+price(t.exitPrice)+'.</td></tr>':'';
  return '<tr class="trade '+(expanded===i?'selected':'')+'" data-index="'+i+'" tabindex="0" aria-expanded="'+(expanded===i)+'"><td>'+fmt(bars[t.entry].d)+'<small>'+price(t.entryPrice)+'</small></td>'+cells+changeCell(t.ret)+'<td>'+icon('down')+'</td></tr>'+extra;
}

function renderTable(){
  show('nextRows',r.trades.length>visibleRows);
  $('rows').innerHTML=r.trades.slice(0,visibleRows).map((t,i)=>{
    if(chartMode==='after')return studyRow(t,i);
    const open=t.reason==='Open',days=t.exit-t.entry+Number(open),profit=t.value-t.basis;
    const setup=filtering(p)?'Setup on '+fmt(bars[t.setup].d)+' at '+price(bars[t.setup].c)+(p.quiet?' ('+p.quiet+')':'')+'. '+(t.trigger!==null?'Required close above '+price(t.trigger)+'. ':''):'';
    const explain=`${usd(t.spent)} allocated · ${+t.shares.toFixed(5)} shares · ${usd(t.idle)} idle. ${Swing.explain(t)}${setup}Entry signal on ${fmt(bars[t.entry-1].d)} at ${price(bars[t.entry-1].c)}. ${open?'Still held at the last close.':'Exit signal on '+fmt(bars[t.exit-1].d)+' at '+price(bars[t.exit-1].c)+'.'} ${t.target==null?'':('Target '+price(t.target)+'.')} Best and worst closes vs. entry: ${pct(t.max)} and ${pct(t.min)}. Account ${usd(t.value)}.`;
    return `<tr class="trade ${expanded===i?'selected':''}" data-index="${i}" tabindex="0" aria-expanded="${expanded===i}"><td>${fmt(bars[t.entry].d)}<small>${price(t.entryPrice)}</small></td><td>${fmt(bars[t.exit].d)}<small>${price(t.exitPrice)}</small></td><td>${days}</td><td><span class="badge ${t.reason}">${t.reason}</span></td><td>${usd(t.spent)}</td><td class="${color(t.ret)}">${pct(t.ret)}</td><td class="${color(t.ret)}">${sign(profit)+usd(Math.abs(profit))}</td><td>${icon('down')}</td></tr>${expanded===i?'<tr><td class="detail" colspan="8">'+explain+'</td></tr>':''}`;
  }).join('');
}
$('nextRows').onclick=()=>{visibleRows+=100;renderTable()};
$('rows').onclick=e=>{
  const row=e.target.closest('.trade');if(!row)return;
  const i=+row.dataset.index;expanded=i===expanded?-1:i;renderTable();scheduleChart();
  if(expanded>=0)$('rows').querySelector('.detail').scrollIntoView({block:'nearest'});
};
$('rows').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.target.click()}};
for(const k of ['prior','stop'])$(k).onchange=()=>{p[k]=$(k).checked;sync()};
for(const k of ['unit','mode','period','chartMode'])$(k).onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const id=b.dataset.id;
  if(id==='Custom'){customDates();return}
  if(k==='chartMode'){chartMode=id;segments(k,id);expanded=-1;configureView();return}
  p[k]=id;
  if(k==='mode'&&id==='drop')p.unit='%';
  if(k==='mode'&&id==='range'&&p.preset===0)p.unit='$';
  sync();
};
$('settings').onclick=()=>{
  const open=$('more').hidden;
  show('more',open);$('settings').setAttribute('aria-expanded',open);
  if(open)$('more').scrollIntoView({block:'nearest'});
};
function customDates(){
  const min=data.bars[0].d,max=data.bars.at(-1).d;
  dialog('Test period',`<form><div class="row"><label>From<input class="textbox" id="start" type="date" value="${bars[0]?.d||min}" min="${min}" max="${max}" required></label><label>Through<input class="textbox" id="end" type="date" value="${bars.at(-1)?.d||max}" min="${min}" max="${max}" required></label></div><p>Available from ${fmt(min)} through ${fmt(max)}. Each test starts in cash. Swing indicators can use earlier prices for their lookback.</p><button class="primary">Apply dates</button></form>`);
  $('content').querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const next={...p,period:'Custom',start:$('start').value,end:$('end').value};
    if(Engine.select(data.bars,next).length<2)return error('Include at least two trading days.');
    p=next;closeDialog();sync();
  };
}
function parse(text,symbol){
  const obj=JSON.parse(text);
  return Array.isArray(obj.bars)?obj:Engine.yahoo(obj,symbol);
}
function apply(d,next,downloaded){
  p={...next,symbol:d.symbol};
  data=d;
  if(Engine.select(data.bars,p).length<2){p.period='All';toast('Showing all available dates for '+d.symbol)}
  state.recent=[{symbol:d.symbol,name:d.name},...state.recent.filter(v=>v.symbol!==d.symbol)];
  closeDialog();sync();$('main').scrollTop=0;
  window.reboundGuide?.loaded();
  window.market?.changed(d,downloaded);
}
async function load(symbol,next=p,refresh=false){
  const id=++loadID;
  if(!$('modal').open)$('refresh').disabled=true;
  if($('go')){$('go').disabled=true;put('go','Loading…')}
  show('error',false);
  try{
    if(!/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol))throw Error('Enter a US ticker symbol, for example AAPL.');
    const cached=refresh?'':await native('read',{symbol});
    if(id!==loadID)return;
    const text=cached||await native('download',{symbol});
    if(id!==loadID)return;
    const d=parse(text,symbol);
    if(!cached)await native('cache',{symbol,text:JSON.stringify(d)});
    if(id!==loadID)return;
    apply(d,refresh?p:next,cached?null:text);
    if(refresh)toast(symbol+' updated through '+fmt(d.bars.at(-1).d));
  }catch(e){if(id===loadID){error(e);presetLabel()}}
  finally{if(id===loadID){$('refresh').disabled=false;if($('go')){$('go').disabled=false;put('go','Add & open')}}}
}
function choosePreset(i){
  const next=Swing.preset(i);
  if(data&&next.symbol===data.symbol){p=next;sync();$('main').scrollTop=0}
  else load(next.symbol,next);
};

function presetLabel(){
  const hidden=state.hiddenPresets||[];
  put('presetLabel',p.mode==='custom'?'Custom strategy':hidden.includes(p.preset)?'Current rules':Engine.names[p.preset]);
}
function renderPresets(){
  const hidden=state.hiddenPresets||[];
  const group=(title,ids)=>ids.length?'<small>'+title+'</small>'+ids.map(i=>{
    const name=esc(Engine.names[i]);
    return '<div class="row"><button data-choose="'+i+'" aria-pressed="'+(p.preset===i)+'">'+name+'</button>'+
      '<button data-remove="'+i+'" title="Remove '+name+' from dropdown" aria-label="Remove '+name+' from dropdown">−</button></div>';
  }).join(''):'';
  const visible=i=>!hidden.includes(i);
  $('presetList').innerHTML=group('Swing trading',[3,4,5].filter(visible))+group('Original strategies',[0,1,2].filter(visible))+
    (hidden.length?'<details id="removedPresets"><summary>Removed examples · '+hidden.length+'</summary>'+
      hidden.map(i=>'<div class="row"><span>'+esc(Engine.names[i])+'</span><button class="link" data-restore="'+i+'">Restore</button></div>').join('')+'</details>':'');
}
const presetMenu=$('presetMenu');
presetMenu.ontoggle=()=>{if(presetMenu.open)renderPresets()};
$('presetList').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const {choose,remove,restore}=b.dataset;
  if(choose!=null){presetMenu.open=false;choosePreset(+choose);return}
  const hidden=state.hiddenPresets||[];
  state.hiddenPresets=remove!=null?[...hidden,+remove]:hidden.filter(i=>i!==+restore);
  persist();presetLabel();renderPresets();
  if(restore!=null&&$('removedPresets'))$('removedPresets').open=true;
  toast(remove!=null?'Removed from dropdown. Your test and saved copies are unchanged.':'Example restored');
};
document.addEventListener('click',e=>{if(!presetMenu.contains(e.target))presetMenu.open=false},true);
presetMenu.onkeydown=e=>{if(e.key==='Escape'){presetMenu.open=false;$('preset').focus()}};
$('reset').onclick=()=>{p=Swing.preset(p.preset,true);sync();toast('Original rules restored. Dates and funding kept.')};
$('refresh').onclick=()=>load(data.symbol,p,true);
const examples=['IREN','NVDA','AMD','TSLA','MARA','AAPL','MSFT','AMZN','META','COIN','JPM','KO'];
function stockPicker(initial){
  let tab=initial==='saved'?'saved':'recommended',list=[];
  dialog('Choose a stock',`<form class="row" id="searchStock"><input class="textbox" id="query" placeholder="Enter a US ticker, e.g. NFLX" maxlength="15" required autofocus><button class="primary" id="go">Add &amp; open</button></form>
  <div class="tabs" id="stockTabs"><button data-id="recommended">Examples</button><button data-id="saved">Saved</button><button data-id="mine">Recent</button><button id="import">Import CSV</button></div>
  <p id="stockHint"></p><div id="choices">Checking local prices…</div>`);
  const host=$('choices'),query=$('query');
  query.focus();
  const stars=()=>state.favorites||[];
  function render(){
    if(host!==$('choices'))return;
    segments('stockTabs',tab);
    const q=query.value.trim().toUpperCase();
    const matches=list.filter(d=>d.symbol.includes(q)||d.name.toUpperCase().includes(q));
    let visible=matches.filter(d=>tab==='saved'?stars().includes(d.symbol):tab==='mine'?stars().includes(d.symbol)||state.recent.some(v=>v.symbol===d.symbol):examples.includes(d.symbol));
    if(tab==='recommended')visible.sort((a,b)=>(b.entries??-1)-(a.entries??-1));
    else visible.sort((a,b)=>Number(stars().includes(b.symbol))-Number(stars().includes(a.symbol)));
    put('stockHint',tab==='saved'?'Star a stock under Examples or Recent to follow it in News. Click its star again to remove it.':tab==='mine'?'Starred stocks first, then your previously opened tickers and CSVs.':'Examples for backtesting, sorted by simulated buys with your current rules and dates. These are not investment picks.');
    host.innerHTML=visible.map(d=>{
      const marked=stars().includes(d.symbol);
      return `<div class="choice"><button class="favorite" data-star="${esc(d.symbol)}" aria-label="Favorite ${esc(d.symbol)}" aria-pressed="${marked}" title="Save or remove from News">${marked?'★':'☆'}</button>
        <button class="pick" data-symbol="${esc(d.symbol)}"><b>${esc(d.symbol)}</b><span>${esc(d.name)}<small>${d.last?'Last close '+price(d.last)+' · '+fmt(d.date):'Local history'}</small></span><span class="freq">${d.entries==null?'—':d.entries+' '+(d.entries===1?'buy':'buys')}</span></button></div>`;
    }).join('')||'<p>No matches here. Enter a US ticker above to download its daily history, or import a CSV.</p>';
  }
  const choose=symbol=>{
    if($('go').disabled)return;
    load(symbol);
  };
  query.oninput=()=>{show('error',false);render()};
  $('searchStock').onsubmit=e=>{e.preventDefault();choose(query.value.trim().toUpperCase())};
  $('stockTabs').onclick=e=>{
    if(e.target.id==='import'){loadID++;importCSV();return}
    if(e.target.dataset.id){tab=e.target.dataset.id;query.value='';show('error',false);render()}
  };
  host.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.symbol)return choose(b.dataset.symbol);
    const sym=b.dataset.star;
    state.favorites=stars().includes(sym)?stars().filter(s=>s!==sym):[sym,...stars()];
    persist();render();News.sync();
    window.reboundGuide?.opened('My stocks');
  };
  const symbols=[...new Set([...stars(),...state.recent.map(d=>d.symbol),...examples])];
  Promise.all(symbols.map(async symbol=>{
    try{
      const raw=await native('read',{symbol});
      if(!raw)return null;
      const d=parse(raw,symbol),tail=d.bars.at(-1);
      let entries=null;
      try{entries=Engine.run(Engine.select(d.bars,p),p,d.bars).trades.length}catch{}
      return {symbol,name:d.name,entries,last:tail.c,date:tail.d};
    }catch{return null}
  })).then(rows=>{list=rows.filter(Boolean);render()});
}
$('stock').onclick=stockPicker;
$('browseStocks').onclick=stockPicker;
function importCSV(){
  dialog('Import daily prices',`<button id="backStocks" class="link">‹ Back to stocks</button><br><br><form><input id="csvName" class="textbox" maxlength="15" placeholder="Local label, e.g. AAPL-CSV" required autofocus>
  <p>Use a unique label ending in -CSV. Rebound adds the suffix for you. The CSV must have Date, Open and Close columns, one row per completed trading day, in USD. Use split-adjusted prices. Add High and Low for candles and quiet-day filters. Volume is optional.</p><p>Example<br><code>Date,Open,Close<br>2025-01-02,42.10,43.20<br>2025-01-03,43.33,42.90</code></p><button class="primary">Choose CSV…</button></form>`);
  $('backStocks').onclick=stockPicker;
  $('content').querySelector('form').onsubmit=async e=>{
    e.preventDefault();const label=$('csvName').value.trim().toUpperCase();
    const symbol=label.endsWith('-CSV')?label:label+'-CSV';
    try{
      if(!/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol))throw Error('Use up to 11 characters before -CSV. Start with a letter and use letters, numbers, dots or hyphens.');
      if(await native('read',{symbol}))throw Error('That label already exists. Choose a different label.');
      const raw=await native('import');if(!raw)return;
      const d=Engine.csv(raw,symbol);
      await native('cache',{symbol,text:JSON.stringify(d)});apply(d,p);
    }catch(e){error(e)}
  };
}
window.importCSV=importCSV;
$('save').onclick=()=>{
  if(!r)return toast('Check your rules before saving.');
  const label=p.mode==='custom'?p.customName:p.symbol+' '+Swing.describe(p)+(filtering(p)?' · '+filterLabel(p):'');
  dialog('Save strategy',`<form><input class="textbox" id="label" value="${esc(label)}" required maxlength="60"><p>Save a copy of these rules, the stock and the selected period on this Mac. Relative dates move when you refresh prices.</p><button class="primary">Save copy</button></form>`);
  $('label').select();
  $('content').querySelector('form').onsubmit=e=>{
    e.preventDefault();const name=$('label').value.trim();if(!name)return error('Give this strategy a name.');
    if(p.mode==='custom'){p=Builder.copyAs(p,name);Builder.sidebar()}
    state.saved.unshift({name,p:{...p}});persist();closeDialog();toast('Saved to Strategy → Saved');
  };
};
$('library').onclick=()=>{
  dialog('Saved strategies',state.saved.length?state.saved.map((s,i)=>`<div class="row"><button class="item" data-open="${i}"><span>${esc(s.name)}<small>${esc(s.p.symbol)} · ${esc(Swing.describe(s.p))} · ${Swing.sizeLabel(s.p)} · ${s.p.period}</small></span></button><button class="plain" title="Remove strategy" data-del="${i}">${icon('trash')}</button></div>`).join(''):'<p>Click Save in Strategy to keep your rules here. You can reopen it and change the stock or dates anytime.</p>');
  const stored=document.createElement('details');
  stored.id='myStrategies';
  stored.innerHTML='<summary>My strategies <span>'+state.saved.length+'</span>'+icon('down')+'</summary>';
  stored.append(...$('content').childNodes);
  $('content').append(stored);
  $('content').insertAdjacentHTML('afterbegin',`<button class="item" id="openBeat"><span><b>Beat the Market</b><small>${esc(state.beat?.symbol||'SPY')} · Intraday momentum · 30 min signals</small></span><span class="spacer"></span>Open ›</button>`);
  $('content').insertAdjacentHTML('afterbegin','<button class="primary" id="newFromLibrary">＋ Create strategy</button>');
  $('content').insertBefore(stored,$('openBeat'));
  $('newFromLibrary').onclick=()=>Builder.open(false);
  $('openBeat').onclick=()=>openBeat();
  $('openBeat').insertAdjacentHTML('afterend','<button class="item" id="qqReplay"><span><b>QQQ · 3-year test</b><small>Beat the Market · $5,000 · Historical bid quotes</small></span><span class="spacer"></span>Open ›</button>');
  $('qqReplay').onclick=()=>openBeat(true);
  const examplesFolder=document.createElement('details');
  examplesFolder.className='intradayFolder';
  examplesFolder.innerHTML='<summary>Intraday examples <span>2</span>'+icon('down')+'</summary>';
  examplesFolder.append($('openBeat'),$('qqReplay'));
  $('content').append(examplesFolder);
  for(const b of document.querySelectorAll('[data-open]'))b.onclick=()=>{const next=state.saved[+b.dataset.open].p;window.market?.open("strategy");setPanel(true);load(next.symbol,{...next})};
  for(const b of document.querySelectorAll('[data-del]'))b.onclick=()=>{
    if(b.textContent!=='Remove?'){b.textContent='Remove?';return}
    state.saved.splice(+b.dataset.del,1);persist();$('library').click();$('myStrategies').open=true;
  };
};
$('export').onclick=async()=>{
  if(!r?.trades.length)return;
  const stats=r.stats||Engine.afterEntry(bars,r.trades,studyDays());
  const lines=[['Ticker','Entry signal','Entry date','Entry open','Exit signal','Exit or mark date','Exit or mark price','Days','Reason','Target','Return %','Profit USD','Spent USD','Shares','Idle USD','Account USD','Worst close %','Best close %','Order cost %','Setup date','Quiet rule','Wait days','Strength multiple','Required close above',...stats.flatMap(s=>['Day '+s.days+' date','Day '+s.days+' change %'])]];
  for(const [i,t] of r.trades.entries()){
    const open=t.reason==='Open';
    lines.push([p.symbol,bars[t.entry-1].d,bars[t.entry].d,t.entryPrice,open?'':bars[t.exit-1].d,bars[t.exit].d,t.exitPrice,t.exit-t.entry+Number(open),t.reason,t.target,(100*t.ret).toFixed(5),(t.value-t.basis).toFixed(2),t.spent.toFixed(2),t.shares,t.idle.toFixed(2),t.value.toFixed(2),(100*t.min).toFixed(5),(100*t.max).toFixed(5),p.cost,bars[t.setup].d,p.quiet||'',p.confirm?p.wait:'',p.confirm?p.scale:'',t.trigger??'',...stats.flatMap(s=>s.returns[i]===null?['','']:[bars[t.entry+s.days-1].d,(100*s.returns[i]).toFixed(5)])]);
  }
  try{if(await native('export',{symbol:p.symbol,text:lines.map(l=>l.join(',')).join('\r\n')}))toast('Trades exported')}catch(e){error(e)}
};
$('help').onclick=()=>dialog('How Rebound works',`<h3>Explore the chart</h3><p>Click the ticker or press ⌘K to change stocks. The top row sets the time in each candle. The bottom row sets the time shown across the chart. Drag to move, scroll to zoom and double-click to reset. The chart checks Yahoo Finance when you open or refresh a ticker and about every five minutes during regular trading hours. Missing bars means gaps in intraday data. Quotes may be delayed. An unfinished candle can still change. Strategy and Correlation use completed sessions only.</p><h3>Start with a pattern</h3><p>Open Strategy and pick an example on the left. Click the stock symbol (⌘K) to try another ticker with the same rules. Change any field to rerun the test. Use the calendar to try dates outside the period where you spotted the pattern.</p>
<h3>Currency comparisons</h3><p>Open Correlation to compare two stocks, a stock and a currency, or two currencies. Choose EUR/USD, GBP/USD, USD/JPY or DXY. Swap sides to reverse the averages. DXY measures the dollar against a basket of six currencies. Each move runs from one shared closing date to the next. Positive scores indicate that returns tended to move together. Negative scores indicate opposite movement. The up and down averages omit dates when the second asset was unchanged. Open Timing &amp; details to compare delays and rolling scores. Click a bar to see what happened after the first asset moved. Closing times can differ, and a shared move does not establish a cause.</p><h3>Strategy controls</h3><p>Expand Buy rules or Sell rules to change the test. Click New to create a strategy. Strategy → Saved reveals your library. Open the strategy dropdown and click the minus beside an example to remove it. Restore brings it back. The panel icon hides or restores your controls. Click Trades for a complete list.</p><h3>Create a strategy</h3><p>Check one or more indicators on each side. All requires every checked rule on the same close. Any requires at least one. A cross means the relationship changed today. Price targets, stops and the time limit can each trigger an exit independently. Click a trade to see the matching rules.</p><h3>Swing trading</h3><p>Choose Compare to test different entries or vary just the maximum hold. One and two months use 21 and 42 trading sessions. You can edit the day count directly. Turn off the indicator exit, take profit and stop to isolate the effect of time. Indicator windows can use history before your test dates. RSI uses Wilder smoothing. Channel levels exclude the signal day. Moving averages use closing prices.</p><p>These examples adapt Connors’ RSI pullback and conventional channel and moving-average rules described by StockCharts ChartSchool. The settings are illustrative. Compare costs and drawdowns on fresh dates before drawing conclusions.</p><h3>What counts as a dip?</h3><p>Each daily close must be inside your buy range for the chosen number of consecutive sessions. A week is usually five trading days. An earlier range requires a separate streak entirely within the lookback before those days. For a percentage drop, each close must be at least that far below the highest close of the preceding lookback. Weekends and missing rows do not count as sessions.</p>
<h3>Rebound filters</h3><p>These daily rules adapt sections 3 and 4.2 of <i>Beat the Market</i> by Zarattini, Aziz and Barbon (September 22, 2025, SSRN 4824172). The paper follows SPY intraday in both directions. Rebound only buys, uses daily closes and keeps your sell rules. It does not simulate their intraday VWAP exits or leverage.</p>
<p>NR4 or NR7 requires the final setup day to have the narrowest high-to-low range over four or seven sessions, allowing ties. Triangle requires a high below both preceding highs and a low above both preceding lows. The filter applies when the setup qualifies, before any wait.</p>
<p>Wait for strength checks the following sessions. The close must exceed both the setup close and the higher of today’s open or yesterday’s close increased by the strength multiple times the prior 14 sessions’ average absolute open-to-close move. A full 14 prior sessions within the test are required. With a $100 reference and a 2% typical move, the 1× band is $102. A qualifying close triggers a buy at the next open, which can be outside your buy zone.</p>
<p>The setup expires at the deadline or on a close at or above a fixed dollar target. No new setups can form during the wait. The comparison removes both filters and reruns the same rules and dates.</p>
<h3>When trades happen</h3><p>Signals use closing prices. Every order fills at the next available open, even after a gap. Targets and stops are checked at the close only. The first exit signal wins, with target first on a tie, then stop, swing exit and time limit. The entry day counts as day one. New entry streaks can start on the exit day.</p>
<h3>How returns are measured</h3><p>Per trade uses all cash, a fixed dollar budget capped at available cash, or a percentage of the current balance. One position at a time can hold fractional shares. Unused cash earns no interest. Trade return uses the amount allocated. Account return includes idle cash. Each order reduces its proceeds by your cost percentage. Buy &amp; hold invests the same initial allocation at the first open and sells at the last close, with the same costs. An open strategy trade is valued at the final close without a sale. Only closed trades count toward win rate. Drawdown measures the largest decline from a peak in daily account value, including starting cash.</p>
<h3>After entry</h3><p>Choose a row to see how the average price change shifts when you leave out the single best or worst entry. The median is the middle result. Trade returns include costs and exits. The day columns follow price alone, from entry open to that day’s close. Only entries with enough time in the selected dates count. Changing exit rules can change which entries occur.</p><p>The all-starts percentage uses every possible opening price with enough days left, including overlapping periods. Windows can overlap for your entries too. A flat price does not count as a rise. These observations are descriptive and can be highly correlated.</p>
<h3>Prices and limitations</h3><p>Yahoo Finance daily USD open and close prices are cached locally. Refresh with the circular arrow. Imports use your prices as supplied. Check data for gaps or split errors. No dividends, cash interest, taxes or extra slippage. No broker connection. A few trades or rules fitted to past prices cannot establish what happens next.</p>`);
$('header').onmousedown=e=>{if(!e.target.closest('button')&&e.button===0)native(e.detail===2?'zoom':'drag')};

$('avgMode').onchange=()=>{
  state.average=$('avgMode').value;
  persist();scheduleChart();
};
function distanceFromMean(close,mean){
  const gap=(close/mean-1)*100;
  if(Math.abs(gap)<0.005)return 'at average';
  return Math.abs(gap).toFixed(2)+'% '+(gap>0?'above':'below');
}
function scheduleChart(){cancelAnimationFrame(drawID);drawID=requestAnimationFrame(draw)}
function draw(){
  if(!r||chartMode==='after')return;
  show('tip',false);
  const svg=$('chart'),w=svg.clientWidth,h=svg.clientHeight,n=bars.length,stock=chartMode==='price';
  if(!w||!h)return;
  const vals=stock?bars.map(b=>b.c):r.equity;
  const all=stock?[...vals,...r.trades.flatMap(t=>[t.entryPrice,t.exitPrice])]:[...vals,...r.hold];
  const mode=state.average||'20';
  const av=stock?Engine.averagePrices(data.bars,bars,mode):[];
  const caption=mode==='period'?'Period avg':mode+'-day avg';
  if(stock){
    $('avgMode').value=mode;
    const mean=av.at(-1);
    put('avgValue',mean==null?'':mean>=1?usd(mean):price(mean));
    put('avgGap',mode==='off'?'':mean==null?'Need '+mode+' sessions of history':'Last close '+price(vals.at(-1))+' · '+distanceFromMean(vals.at(-1),mean));
    for(const v of av)if(v!==null)all.push(v);
  }
  let min=Math.min(...all),max=Math.max(...all);
  const span=Math.max(max-min,max*.03);
  const near=v=>v>min-span*.35&&v<max+span*.35;
  const band=stock&&p.mode==='range'&&p.high>=min-span*.35&&p.low<=max+span*.35;
  const target=stock&&p.targetOn!==false&&p.unit==='$'&&near(p.price);
  if(band){if(near(p.low))min=Math.min(p.low,min);if(near(p.high))max=Math.max(p.high,max)}
  if(target){max=Math.max(p.price,max);min=Math.min(p.price,min)}
  const lo=Math.max(0,min-span*.09),hi=max+span*.09;
  const L=4,R=w-(max>=1000?72:54),T=12,B=h-28;
  const x=i=>L+i/(n-1)*(R-L),y=v=>T+(hi-v)/(hi-lo)*(B-T);
  const range=Math.pow(10,Math.floor(Math.log10((hi-lo)/5)));
  const step=[1,1.5,2,2.5,3,4,5,6,8,10].find(f=>f*range>=(hi-lo)/5.4)*range;
  const scaleNum=v=>v>=1e6?'$'+(v/1e6).toFixed(2)+'M':'$'+v.toLocaleString('en-US',{maximumFractionDigits:Math.min(7,Math.max(0,1-Math.floor(Math.log10(step))))});
  const path=arr=>arr.map((v,i)=>v==null?'':((i&&arr[i-1]!=null?'L':'M')+x(i).toFixed(2)+','+y(v).toFixed(2))).join('');
  let s=`<defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#229777" stop-opacity=".14"/><stop offset="1" stop-color="#229777" stop-opacity=".01"/></linearGradient><clipPath id="clip"><rect x="${L-1}" width="${R-L+2}" y="${T}" height="${B-T}"/></clipPath></defs><g fill="#6b7c77" font-size="11" font-family="-apple-system">`;
  for(let j=Math.ceil(lo/step);j*step<=hi;j++){
    const a=y(j*step);
    s+=`<path d="M${L} ${a}H${R}" stroke="#e9eeeb"/><text x="${R+11}" y="${a+4}">${scaleNum(j*step)}</text>`;
  }
  const ticks=Math.min(n-1,Math.floor((R-L)/105));
  const dateFmt=new Intl.DateTimeFormat('en-US',{month:'short',...(n>75?{year:'numeric'}:{day:'numeric'}),timeZone:'UTC'});
  for(let j=0;j<=ticks;j++){
    const i=Math.round(j*(n-1)/ticks);
    s+=`<text x="${x(i)}" y="${h-5}" text-anchor="${j===0?'start':j===ticks?'end':'middle'}">${dateFmt.format(new Date(bars[i].d))}</text>`;
  }
  s+='</g><g clip-path="url(#clip)">';
  const key=(k,v)=>`<span><i class="${k}"></i>${v}</span>`;
  let legend='';
  if(expanded>=0){
    const t=r.trades[expanded];
    s+=`<rect x="${x(t.entry)-2}" y="${T}" width="${x(t.exit)-x(t.entry)+4}" height="${B-T}" fill="#ddede8"/>`;
  }
  if(stock){
    if(band){
      s+=`<rect x="${L}" y="${y(p.high)}" width="${R-L}" height="${Math.max(1,y(p.low)-y(p.high))}" fill="#dcf3e7" stroke="#b9e4ce"/>`;
      legend+=key('swatch','Buy zone');
    }else if(p.mode==='drop'||Engine.isSwing(p)){
      s+=`<path d="${path(r.levels)}" fill="none" stroke="#66ae94" stroke-width="1.4" stroke-dasharray="4 4"/>`;
      legend+=key('level',r.signals?(p.mode==='channel'?'Prior high':p.mode==='rsi'?'Trend':'Slow MA'):'Buy level');
    }
    if(target){
      s+=`<path d="M${L} ${y(p.price)}H${R}" fill="none" stroke="#bc823a" stroke-width="1.4" stroke-dasharray="5 5"/>`;
      legend+=key('dash','Target '+price(p.price).replace(/\.00$/,''));
    }
    if(p.targetOn!==false&&p.unit==='%'&&r.trades.length){
      for(const t of r.trades)s+=`<path d="M${x(t.entry)} ${y(t.target)}H${x(t.exit)}" stroke="#bc823a" stroke-width="1.5" stroke-dasharray="4 3"/>`;
      legend+=key('dash','Target');
    }
    legend+=key('buy','Buy')+key('sell','Sell');
  }else{
    s+=`<path d="${path(r.hold)}" fill="none" stroke="#b87f40" stroke-width="1.7" stroke-linejoin="round" stroke-dasharray="5 4"/>`;
    legend=key('line','Strategy')+key('dash','Buy &amp; hold');
  }
  $('legend').innerHTML=legend;
  const line=path(vals);
  s+=`<path d="${line}L${R},${B}H${L}Z" fill="url(#shade)"/><path d="${line}" fill="none" stroke="#107a63" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"/></g><circle cx="${R}" cy="${y(vals.at(-1))}" r="3.8" fill="#107a63" stroke="white" stroke-width="1.5"/>`;
  if(av.at(-1)!=null){
    s+='<path id="avgLine" d="'+path(av)+'" fill="none" stroke="#7154bf" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" '+(mode==='period'?'stroke-dasharray="7 4"':'')+'/>';
    s+='<circle cx="'+R+'" cy="'+y(av.at(-1))+'" r="3" fill="#7154bf" stroke="white"/>';
  }
  const entries=new Map();
  function marker(i,v,buy,index){
    const a=x(i),b=y(v);
    entries.set(i,{buy,v,index});
    s+=`<path transform="translate(${a},${b}) scale(1,${buy?1:-1})" d="M0 -7L7 5H-7Z" fill="${buy?'#05825c':'#d2613d'}" stroke="white" stroke-width="1.5" stroke-linejoin="round" data-trade="${index}" data-bar="${i}" style="cursor:pointer"/>`;
  }
  if(stock)r.trades.forEach((t,i)=>{marker(t.entry,t.entryPrice,true,i);if(t.reason!=='Open')marker(t.exit,t.exitPrice,false,i)});
  s+=`<g id="cursor" visibility="hidden" pointer-events="none"><path d="M0 ${T}V${B}" stroke="#7e9c94" stroke-dasharray="3 3"/><circle r="4" fill="#107a63" stroke="white" stroke-width="1.5"/></g>`;
  svg.innerHTML=s;
  svg.onmousemove=e=>{
    if(!r)return;
    const box=svg.getBoundingClientRect(),a=e.clientX-box.left,b=e.clientY-box.top;
    const markerIndex=e.target.dataset.trade;
    let i=Math.min(n-1,Math.max(0,Math.round((a-L)/(R-L)*(n-1))));
    if(markerIndex!=null)i=Number(e.target.dataset.bar);
    const m=entries.get(i),tip=$('tip');
    $('cursor').setAttribute('visibility','visible');
    $('cursor').setAttribute('transform','translate('+x(i)+',0)');
    $('cursor').lastChild.setAttribute('cy',y(vals[i]));
    tip.innerHTML=`<b>${fmt(bars[i].d)}</b><br>`+(stock?`Open ${price(bars[i].o)}<br>Close ${price(bars[i].c)}`+(m?`<br><b>${m.buy?'Buy':'Sell'} · ${price(m.v)}</b>`:''):`Strategy ${usd(vals[i])}<br>Buy &amp; hold ${usd(r.hold[i])}`);
    if(av[i]!=null)tip.innerHTML+='<br>'+caption+' '+(av[i]>=1?usd(av[i]):price(av[i]))+'<br>'+distanceFromMean(vals[i],av[i]);
    show('tip',true);
    tip.style.left=(a+tip.offsetWidth+16>w?a-tip.offsetWidth-14:a+14)+'px';
    tip.style.top=Math.max(0,Math.min(b-35,h-tip.offsetHeight))+'px';
  };
  svg.onmouseleave=()=>{show('tip',false);$('cursor')?.setAttribute('visibility','hidden')};
  svg.onclick=e=>{
    const i=e.target.dataset.trade;if(i==null)return;
    setTrades(true);
    if(+i>=visibleRows){visibleRows=+i+1;renderTable()}
    const row=$('rows').querySelector('[data-index="'+i+'"]');
    if(+i!==expanded)row.click();
    $('rows').querySelector('.selected')?.scrollIntoView({block:'center',behavior:'smooth'});
  };
}
new ResizeObserver(scheduleChart).observe($('plot'));
async function init(){
  try{
    const text=await native('state');
    if(text)state=JSON.parse(text);
    if(state.current)p=state.current;
  }catch(e){error(e)}
  window.reboundGuide?.start();
  await load(p.symbol,p);
  if(!data&&p.symbol!=='IREN')await load('IREN',{...Engine.presets[0]});
}
init();

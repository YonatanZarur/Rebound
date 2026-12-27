'use strict';
const Swing=(()=>{
  const sizeLabel=q=>q.sizeMode==='usd'?usd(q.amount)+' max':q.sizeMode==='pct'?q.percent+'% of cash':'All cash';
  const describe=q=>q.mode==='custom'?q.rules.buy.items.length+' buy · '+q.rules.sell.items.length+' sell conditions':Engine.isSwing(q)?Engine.names[q.preset]+' · '+q.limit+' days':q.mode==='range'?price(q.low)+' to '+price(q.high):q.drop+'% pullback';
  const exitLabel=q=>q.mode==='rsi'?'Close above average':q.mode==='channel'?'Close below prior low':'Fast falls to slow';
  function preset(index,keepStock=false){
    const next={...Engine.presets[index]};
    if(index>=2||keepStock)next.symbol=p.symbol;
    // A strategy comparison holds funding, costs, ticker and test dates constant.
    for(const k of ['cash','cost','sizeMode','amount','percent','period','start','end']){
      if(p[k]!=null&&(!(typeof p[k]==='number')||Number.isFinite(p[k])))next[k]=p[k];
    }
    if(!Number.isFinite(next.cash)||next.cash<=0)next.cash=10000;
    if(!(next.cost>=0&&next.cost<100))next.cost=0;
    return next;
  }
  function syncFields(){
    const sw=Engine.isSwing(p);
    show('originalRules',!sw&&p.mode!=='custom');show('swingRules',sw);show('swingExit',sw);
    for(const [k,yes] of Object.entries({trend:p.mode!=='cross',rsiDays:p.mode==='rsi',oversold:p.mode==='rsi',channel:p.mode==='channel',fast:p.mode==='cross',slow:p.mode==='cross',recovery:p.mode==='rsi'&&p.signalExit,trail:p.mode==='channel'&&p.signalExit}))$(k).closest('.setting').hidden=!yes;
    $('targetOn').checked=p.targetOn!==false;$('signalExit').checked=!!p.signalExit;
    show('targetRow',p.targetOn!==false);
    put('signalExitLabel',exitLabel(p));
    $('sizeMode').value=p.sizeMode||'all';
    $('amount').parentNode.hidden=p.sizeMode!=='usd';
    $('percent').parentNode.hidden=p.sizeMode!=='pct';
  }
  function refresh(){
    segments('holdChoices',String(p.limit));
    const first=Engine.allocation(p,p.cash);
    const hint=Number.isFinite(first)&&first>0&&first<=p.cash?usd(first)+' of '+usd(p.cash)+' initially · '+(p.cost||0)+'% cost':'Check cash and trade size';
    put('sizingHint',hint);
    if(!Engine.isSwing(p))return;
    const n=k=>Number.isFinite(p[k])?p[k]:'…';
    const text=p.mode==='rsi'?'Buy a dip when RSI ('+n('rsiDays')+') is below '+n('oversold')+' and price closes above its '+n('trend')+'-day average.':
      p.mode==='channel'?'Buy when price closes above the previous '+n('channel')+' days’ high and its '+n('trend')+'-day average.':
      'Buy when the '+n('fast')+'-day average crosses above the '+n('slow')+'-day average.';
    put('swingSummary',text+' Enter at the next open.');
  }
  function explain(t){
    if(!r?.signals)return '';
    if(p.mode==='custom')return Builder.explain(t);
    const s=r.signals[t.entry-1];
    if(p.mode==='rsi')return 'RSI '+s.fast.toFixed(2)+' · Trend average '+price(s.trend)+'. ';
    if(p.mode==='channel')return 'Prior high '+price(s.fast)+' · Trend average '+price(s.trend)+'. ';
    return 'Fast average '+price(s.fast)+' · Slow average '+price(s.trend)+'. ';
  }
  function compare(){
    if(!data||!r)return toast('Check your current rules and dates first.');
    const choices=[];
    function row(q,label,active){
      const id=choices.push(q)-1;
      const first='<td>'+label+'</td>';
      let sim;
      try{sim=Engine.run(bars,q,data.bars)}
      catch(e){return '<tr>'+first+'<td colspan="7">'+esc(e.message)+'</td></tr>'}
      const trades=sim.trades.filter(t=>t.reason!=='Open'),n=trades.length;
      const mean=n?trades.reduce((total,t)=>total+t.ret,0)/n:null;
      const days=n?(trades.reduce((sum,t)=>sum+t.exit-t.entry,0)/n).toFixed(1):'—';
      return `<tr class="${active?'current':''}">${first}<td>${n}${n<10?' *':''}</td><td>${days}</td><td>${rate(sim.wins,n)}</td><td>${mean==null?'—':pct(mean)}</td><td class="${color(sim.ret)}">${pct(sim.ret)}</td><td>${pct(sim.drawdown)}</td><td><button class="secondary" data-apply="${id}">Use</button></td></tr>`;
    }
    const table=rows=>'<table><thead><tr><th>Rules</th><th>Closed</th><th>Avg days</th><th>Win rate</th><th>Avg trade</th><th>Account</th><th>Drawdown</th><th></th></tr></thead><tbody>'+rows.join('')+'</tbody></table>';
    const trials=[row(p,'Current rules',true),...[3,4,5].map(i=>row(preset(i),Engine.names[i]+' · '+Engine.presets[i].limit+'d',false))];
    const periods=[5,10,21,42].map((limit,i)=>row({...p,limit,timeOn:true},['1 week','2 weeks','1 month','2 months'][i]+' · '+limit+'d',p.timeOn!==false&&p.limit===limit));
    dialog('Compare swing strategies',`<div id="swingCompare"><p>${esc(data.symbol)} · ${$('dates').textContent} · ${sizeLabel(p)} per trade · ${p.cost}% per order</p>
      <h3>Current test and swing presets</h3>${table(trials)}
      <h3>Change only the maximum hold</h3><p>Using your current rules. Other exits can still sell earlier.</p>${table(periods)}
      <p>* Fewer than 10 closed trades. Avg trade uses the money invested. Account return includes idle cash and open positions.</p>
      <details><summary>How the three entries work</summary>
      <p><b>RSI pullback</b> buys weakness within an uptrend. By default, a close above the 5-day average takes you out. A rebound may happen quickly or fail entirely.</p>
      <p><b>Channel breakout</b> waits for a close above the prior 20-day high in an uptrend. A close below the prior 10-day low exits. A brief breakout can reverse.</p>
      <p><b>Moving average cross</b> follows the 10-day average crossing above the 50-day average. It exits when the fast average falls back to or below the slow one. Choppy prices can trigger repeated losses.</p>
      <p>These are editable research examples. After choosing rules, check a different date range, allow for costs, and look for a result that holds up across stocks. Prices before the test can warm up the indicators.</p></details></div>`);
    $('swingCompare').onclick=e=>{
      const id=e.target.closest('[data-apply]')?.dataset.apply;
      if(id==null)return;
      p={...choices[id]};closeDialog();sync();$('sidebar').scrollTop=0;$('main').scrollTop=0;
    };
  }
  function wire(){
    $('sizingHint').onclick=()=>{
      if($('more').hidden)$('settings').click();
      $('cash').focus();$('cash').select();
    };
    $('sizeMode').onchange=()=>{
      p.sizeMode=$('sizeMode').value;
      if(!(p.amount>0))p.amount=Math.min(1000,p.cash>0?p.cash:1000);
      if(!(p.percent>0&&p.percent<=100))p.percent=10;
      sync();
      if(p.sizeMode!=='all')$(p.sizeMode==='usd'?'amount':'percent').select();
    };
    for(const k of ['targetOn','signalExit'])$(k).onchange=()=>{p[k]=$(k).checked;sync()};
    $('holdChoices').onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      p.limit=Number(b.dataset.id);sync();
    };
    $('compareSwing').onclick=compare;
  }
  return {wire,syncFields,refresh,explain,describe,preset,sizeLabel};
})();

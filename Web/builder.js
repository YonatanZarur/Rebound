'use strict';
const Builder=(()=>{
  const C=Conditions,keys=Object.keys(C.catalog),sides=['buy','sell'];
  const clone=obj=>JSON.parse(JSON.stringify(obj));
  function copyAs(q,name){
    return {...clone(q),customName:name,customId:crypto.randomUUID()};
  }
  const group=(join,items=[])=>({join,items});
  const checked=(v)=>v?' checked':'';
  const opt=(k,name,v)=>'<option value="'+k+'"'+(k===v?' selected':'')+'>'+name+'</option>';
  function start(){
    const q=Swing.preset(2,true);
    return {...q,mode:'custom',preset:6,customName:'',unit:'%',targetOn:false,stop:false,loss:8,
      trailing:false,trailPct:6,timeOn:true,limit:21,days:1,signalExit:false,
      horizons:[10,21,42],rules:{buy:group('all'),sell:group('any')}};
  }
  function seed(q,key){
    q.rules.buy=group('all');q.rules.sell=group('any');
    const add=(side,k,values)=>q.rules[side].items.push(C.make(k,side,values));
    Object.assign(q,{targetOn:false,stop:false,timeOn:true,days:1,unit:'%',gain:10,loss:8,trailing:false,trailPct:6,limit:21});
    if(key==='dip'){
      add('buy','rsi',{n:2,x:10});add('buy','sma',{n:200});add('sell','sma',{n:5,op:'gt'});
      Object.assign(q,{limit:10,stop:true,loss:6});
    }else if(key==='break'){
      add('buy','channel');add('buy','sma');add('sell','channel');q.stop=true;
    }else if(key==='rebound'){
      add('buy','earlier');add('buy','range');add('sell','price',{x:50});q.limit=40;
    }else if(key==='trend'){
      add('buy','pair');add('sell','pair',{op:'le'});Object.assign(q,{limit:42,stop:true,loss:10});
    }
  }
  // Make a separate copy of active rules without tying it to a saved original.
  function fromActive(q){
    if(p.mode==='custom'){
      const savedName=q.customName;
      Object.assign(q,clone(p),{customId:null,customName:savedName});
      return;
    }
    const buy=[],sell=[];
    const add=(key,fields)=>buy.push(C.make(key,'buy',fields));
    const exit=(key,fields)=>sell.push(C.make(key,'sell',fields));
    seed(q,'blank');
    Object.assign(q,{unit:p.unit,price:p.price,gain:p.gain,stop:p.stop,loss:p.loss,targetOn:p.targetOn!==false,limit:p.limit});
    if(p.mode==='range'){
      if(p.prior)add('earlier',{n:p.streak,m:p.window,s:p.days,x:p.from,y:p.to});
      add('range',{x:p.low,y:p.high,n:p.days});
    }else if(p.mode==='drop'){
      add('drop',{n:p.lookback,x:p.drop});q.days=p.days;
    }else if(p.mode==='rsi'){
      add('rsi',{n:p.rsiDays,x:p.oversold});add('sma',{n:p.trend});
      if(p.signalExit)exit('sma',{n:p.recovery,op:'gt'});
    }else if(p.mode==='channel'){
      add('channel',{n:p.channel});add('sma',{n:p.trend});
      if(p.signalExit)exit('channel',{n:p.trail});
    }else if(p.mode==='cross'){
      add('pair',{n:p.fast,m:p.slow});
      if(p.signalExit)exit('pair',{n:p.fast,m:p.slow,op:'le'});
    }
    q.rules={buy:group('all',buy),sell:group('any',sell)};
  }
  function matched(q,side,indexes){
    return indexes.map(i=>C.describe(q.rules[side].items[i])).join(' · ');
  }
  function explain(t){
    const entry=r.signals[t.entry-1],exit=r.signals[t.exit-1];
    return 'Buy matched — '+matched(p,'buy',entry.buyHits)+'. '+(t.reason==='Rules'?'Sell matched — '+matched(p,'sell',exit.sellHits)+'. ':'');
  }
  function sidebar(){
    const active=p.mode==='custom';
    show('customOption',active);show('reset',!active);
    show('editStrategy',active);
    show('buySummary',active);show('sellSummary',active);
    show('maxHoldRow',!active||p.timeOn!==false);show('holdChoices',!active||p.timeOn!==false);
    $('sidebar').classList.toggle('customActive',active);
    $('save').lastChild.textContent=active?'Save copy':'Save';
    if(!active)return;
    put('customOption','Custom strategy');$('preset').value='6';
    const extras=[];
    if(p.trailing)extras.push('Trailing stop · '+p.trailPct+'%');
    if(p.timeOn===false)extras.push('No time limit');
    for(const side of sides){
      const g=p.rules[side],hints=side==='sell'?extras:p.days>1?[p.days+' consecutive sessions']:[];
      $(side+'Summary').innerHTML='<button class="summaryPanel"><b>'+(g.items.length?(g.join==='all'?'Match all':'Match any'):'Exit limits only')+'<span>Edit</span></b>'+
        g.items.map(rule=>'<span>'+esc(C.describe(rule))+'</span>').join('')+hints.map(h=>'<small>'+esc(h)+'</small>').join('')+'</button>';
    }
  }
  function open(edit){
    if(!data)return toast('Open a stock first.');
    const q=edit?clone(p):start();
    const existing=edit&&q.customId&&state.saved.some(a=>a.p.customId===q.customId);
    const rows={};
    const number=(field,label,min,max,step=1)=>`<label>${label}<input type="number" data-param="${field}" value="${q[field]??''}" min="${min}" max="${max}" step="${step}"></label>`;
    const guard=(field,name,k,unit)=>`<div class="guard"><label><input type="checkbox" data-flag="${field}"${checked(q[field])}>${name}</label><div><input type="number" data-param="${k}" aria-label="${name}" value="${q[k]??''}" step="${field==='timeOn'?1:.5}" min="0" ${q[field]?'':'disabled'}>${field==='targetOn'?'<select id="targetKind" aria-label="Target type">'+opt('%','%',unit)+opt('$','$',unit)+'</select>':unit}</div></div>`;
    const column=side=>`<div class="ruleColumn rules-${side}">
      <div class="row colTitle"><b>${side==='buy'?'Buy':'Sell'} conditions <span id="${side}Count"></span></b>
      <div class="segments" id="${side}Logic"><button data-id="all">All</button><button data-id="any">Any</button></div></div>
      <div id="${side}List" class="checkList"></div></div>`;
    dialog(edit?'Edit strategy':'Create strategy',`<div id="builder">
      <div class="builderBar"><input id="ruleName" class="textbox" aria-label="Strategy name" maxlength="60" placeholder="Name your strategy" value="${esc(q.customName||'')}">
      <select id="starter" aria-label="Start with an example"><option value="">Start from…</option>${!edit&&r&&!p.confirm&&!p.quiet?'<option value="current">Current setup</option>':''}<option value="blank">Blank checklist</option><option value="dip">RSI pullback</option><option value="break">Channel breakout</option><option value="trend">Moving average cross</option><option value="rebound">IREN range idea</option></select>
      <input class="textbox" type="search" id="findRule" placeholder="Find indicator" aria-label="Filter indicator lists"><span class="spacer"></span><strong>${esc(data.symbol)}</strong><span>${esc($('dates').textContent)}</span></div>
      <div id="ruleGrid">${column('buy')}${column('sell')}</div>
      <div id="ruleTip" role="status"></div>
      <div class="builderLimits">
        <div class="persistence">${number('days','Buy streak',1,30000)}<span>days</span></div>
        <div id="guards"></div>
      </div>
      <div class="builderFoot">
        <div id="builderPreview" aria-live="polite"></div>
        <button class="secondary" id="runRules">Run test</button>
        ${existing?'<button class="secondary" id="copyRules">Save copy</button>':''}
        <button class="primary" id="saveRules">${existing?'Save changes':'Save & run'}</button>
      </div></div>`);
    const host=$('builder');
    const defaultTip='All requires every checked condition on the same close. Any requires one. Each checked exit limit can sell independently.';
    const tip=t=>put('ruleTip',t||defaultTip);
    function fields(rule){
      const d=C.catalog[rule.key];
      const select=d.ops?'<select aria-label="Comparison" data-prop="op">'+Object.entries(d.ops).map(([k,title])=>opt(k,title,rule.op)).join('')+'</select>':'';
      return select+Object.entries(d.fields).map(([k,[label,,min,max,int]])=>`<label>${label}<input type="number" min="${min}" max="${max}" step="${int?'1':'any'}" aria-label="${d.title} ${label}" value="${rule[k]??''}" data-prop="${k}"></label>`).join('');
    }
    function card(item,i){
      const r=item.rule,d=C.catalog[r.key];
      return `<div class="ruleItem${item.on?' enabled':''}" data-index="${i}">
        <div class="row"><label class="ruleToggle"><input type="checkbox" data-check="1"${checked(item.on)}>${d.title}</label>
        <span class="ruleShort">${item.on?'':esc(C.describe(r))}</span>
        <button class="plusRule" title="Add another ${d.title} condition" aria-label="Add another ${d.title} condition" ${item.on?'':'hidden'}>＋</button></div>
        <div class="ruleFields" ${item.on?'':'hidden'}>${fields(r)}</div></div>`;
    }
    function render(side){
      const items=q.rules[side].items;
      rows[side]=[...items.map(rule=>({rule,on:true})),...keys.filter(k=>!items.some(a=>a.key===k)).map(k=>({rule:C.make(k,side),on:false}))];
      $(side+'List').innerHTML=rows[side].map(card).join('');
      $(side+'List').scrollTop=0;
      segments(side+'Logic',q.rules[side].join);
    }
    function populate(){
      $('findRule').value='';sides.forEach(render);
      $('guards').innerHTML=guard('targetOn','Take profit',q.unit==='$'?'price':'gain',q.unit)+guard('stop','Stop loss','loss','%')+guard('trailing','Trailing stop','trailPct','%')+guard('timeOn','Max hold','limit','days');
      host.querySelector('[data-param="days"]').value=q.days;
      $('targetKind').onchange=()=>{
        q.unit=$('targetKind').value;
        const input=$('targetKind').previousElementSibling;
        input.dataset.param=q.unit==='$'?'price':'gain';
        input.value=q[input.dataset.param]??'';
        preview();
      };
      tip();preview();
    }
    function preview(){
      for(const side of sides){
        const a=q.rules[side].items=rows[side].filter(obj=>obj.on).map(obj=>obj.rule);
        put(side+'Count',a.length);
      }
      let issue='';
      try{
        const z=Engine.run(bars,q,data.bars);
        const stats=[['Return',pct(z.ret)],['Drawdown',pct(z.drawdown)],['Win rate',rate(z.wins,z.closed)],['Closed',z.closed]];
        $('builderPreview').innerHTML='<div>'+stats.map(([label,v])=>'<span>'+label+'<b>'+v+'</b></span>').join('')+'</div><small>'+Swing.sizeLabel(q)+' per trade · '+q.cost+'% cost each way'+(!z.trades.length?' · '+(z.signals.some(s=>s.ready)?'No entries':'Need more history'):z.closed<10?' · Small sample':'')+'</small>';
      }catch(e){issue=e.message;put('builderPreview',issue)}
      $('builderPreview').classList.toggle('invalid',!!issue);
      for(const btn of host.querySelectorAll('.builderFoot button'))btn.disabled=!!issue;
      return !issue;
    }
    function filterLists(){
      const term=$('findRule').value.toLowerCase().trim();
      let matches=0;
      for(const side of sides){
        const list=$(side+'List');
        rows[side].forEach((item,i)=>{
          const d=C.catalog[item.rule.key];
          const match=(d.title+' '+item.rule.key+' '+d.help).toLowerCase().includes(term);
          list.children[i].hidden=!!term&&!match;
          if(match)matches++;
        });
        list.scrollTop=0;
      }
      tip(term?(matches?'Filtering both lists. Checked conditions still apply while hidden. Clear search to see them all.':'No indicators match. Clear the search to see all rules.'):defaultTip);
    }
    $('findRule').oninput=filterLists;
    $('starter').onchange=()=>{
      const key=$('starter').value;if(!key)return;
      if(key==='current')fromActive(q);else seed(q,key);
      $('starter').value='';populate();
      if(key==='current')tip('Copied the active conditions. Custom indicators use earlier price history to warm up, so entries near the start can differ.');
      if(key==='rebound')tip('This example uses dollar levels from the IREN idea. The selected ticker stays the same. Adjust the price ranges for your stock.');
    };
    for(const side of sides){
      const list=$(side+'List');
      $(side+'Logic').onclick=e=>{
        const value=e.target.dataset.id;if(!value)return;
        q.rules[side].join=value;segments(side+'Logic',value);
        tip(value==='all'?'Every checked '+side+' condition must be true at the same close.':'One checked '+side+' condition is enough at the close.');
        preview();
      };
      list.onclick=e=>{
        const box=e.target.closest('.ruleItem');if(!box)return;
        const i=Number(box.dataset.index),item=rows[side][i];
        tip(C.catalog[item.rule.key].help);
        if(e.target.closest('.plusRule')){
          const extra={rule:clone(item.rule),on:true};
          rows[side].splice(i+1,0,extra);
          list.innerHTML=rows[side].map(card).join('');
          filterLists();
          list.children[i+1].scrollIntoView({block:'nearest'});
          tip('Added a second condition. Set different thresholds or periods, or uncheck a row to remove it.');
          preview();
        }
      };
      list.oninput=e=>{
        const el=e.target,box=el.closest('.ruleItem');if(!box)return;
        const item=rows[side][Number(box.dataset.index)];
        if(el.dataset.check){
          item.on=el.checked;
          box.classList.toggle('enabled',item.on);
          box.querySelector('.ruleFields').hidden=!item.on;
          box.querySelector('.plusRule').hidden=!item.on;
          box.querySelector('.ruleShort').textContent=item.on?'':C.describe(item.rule);
          if(item.on)box.scrollIntoView({block:'nearest'});
        }else if(el.dataset.prop){
          item.rule[el.dataset.prop]=el.tagName==='SELECT'?el.value:el.valueAsNumber;
        }
        preview();
      };
    }
    host.oninput=e=>{
      const el=e.target,k=el.dataset.param,flag=el.dataset.flag;
      if(flag){
        q[flag]=el.checked;
        const field=el.closest('.guard').querySelector('[type=number]');
        field.disabled=!el.checked;
        if(el.checked&&field.value==='')q[field.dataset.param]=NaN;
      }else if(k)q[k]=el.valueAsNumber;
      else return;
      preview();
    };
    host.addEventListener('focusin',e=>{
      const el=e.target,box=el.closest('.ruleItem');
      if(box){
        const side=box.closest('.rules-buy')?'buy':'sell';
        tip(C.catalog[rows[side][Number(box.dataset.index)].rule.key].help);
      }
      if(el.closest('.guard')){
        const flag=el.closest('.guard').querySelector('[data-flag]').dataset.flag;
        tip(({targetOn:q.unit==='$'?'Sell after a close at or above the selected price.':'Sell after a close that reaches the selected percentage gain from entry.',stop:'Sell after a close that loses this percentage from entry. An overnight gap may increase the loss.',trailing:'Sell after a drop from the highest close since entry, using entry price as the initial peak.',timeOn:'Entry day counts as day one. The next open after this many trading sessions is the exit.'})[flag]+' Exit limits work independently of the sell checklist.');
      }
      if(el.dataset.param==='days')tip('Require the buy checklist to pass for this many consecutive closes while flat. A crossover normally lasts just one session.');
    });
    function finish(save,asCopy=false){
      if(!preview())return;
      q.customName=$('ruleName').value.trim()||data.symbol+' · '+C.catalog[q.rules.buy.items[0].key].title;
      const index=q.customId?state.saved.findIndex(a=>a.p.customId===q.customId):-1;
      if(save){
        if(asCopy||index<0){
          if(asCopy&&q.customName===p.customName)q.customName=(q.customName.slice(0,53)+' copy');
          q.customId=crypto.randomUUID();
        }
        const entry={name:q.customName,p:clone(q)};
        if(index>=0&&!asCopy)state.saved[index]=entry;else state.saved.unshift(entry);
      }
      p=clone(q);
      closeDialog();window.market.open('strategy');setPanel(true);sync();$('sidebar').scrollTop=0;$('main').scrollTop=0;
      window.reboundGuide?.loaded();
      if(save)toast('Saved to Library → My strategies');
    }
    $('runRules').onclick=()=>finish(false);
    $('saveRules').onclick=()=>finish(true);
    if(existing)$('copyRules').onclick=()=>finish(true,true);
    populate();
  }
  function wire(){
    $('createStrategy').onclick=()=>open(false);
    for(const id of ['editStrategy','buySummary','sellSummary'])$(id).onclick=()=>open(true);
  }
  return {open,wire,sidebar,copyAs,explain};
})();

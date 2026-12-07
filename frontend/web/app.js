// UI state: data is fetched from the server; HTML is updated without reloading.
const $ = id => document.getElementById(id);
let categories = [];
const label = value => String(value ?? '').replace(/^./, c => c.toUpperCase());
const colors = ['#28775b','#5da389','#e0a64f','#7b86bc','#c47c69','#87a7ce','#a4b86d','#aa83ae','#a1aba5'];
const money = value => new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(Number(value)||0);
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today = () => {const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const state = {page:'dashboard', month:today().slice(0,7), transactions:[], filteredTransactions:null, budgets:[], summary:null, evaluation:null, editId:null, register:false, revision:0};
const options = (first='') => first+categories.map(c=>`<option value="${esc(c)}">${esc(label(c))}</option>`).join('');
$('month').value=state.month;
function setCategories(list){categories=list; $('filter').innerHTML=options('<option value="">All categories</option>'); $('budget-category').innerHTML=options(); $('expense-category').innerHTML=options('<option value="">Auto — let server categorize</option>');}
function status(message='',bad=false){$('status').textContent=message;$('status').hidden=!message;$('status').classList.toggle('bad',bad);}
function errorHandler(error){if(error.status===401){logout();$('auth-error').textContent='Please sign in again.';}else status(error.message,true);}
async function busy(button, work){button.disabled=true;try{await work();}finally{button.disabled=false;}}
async function openApp(user){const list=await api.request('/categories');setCategories(list);$('auth').hidden=true;$('shell').hidden=false;$('user-email').textContent=user.name+' · '+user.email;showPage('dashboard');}
function logout(){resetAssistant();if($('expense-dialog').open)$('expense-dialog').close();api.saveToken('');$('import-result').textContent='';$('search').value='';state.revision++;state.transactions=[];state.filteredTransactions=null;state.budgets=[];state.summary=null;state.evaluation=null;$('evaluation-content').replaceChildren();$('shell').hidden=true;$('auth').hidden=false;$('auth-form').reset();$('auth-error').textContent='';status();}
$('logout').onclick=logout;window.addEventListener('session-expired',()=>{logout();$('auth-error').textContent='Session expired. Please sign in again.';});
$('auth-toggle').onclick=()=>{state.register=!state.register;$('name-wrap').hidden=!state.register;$('auth-form').elements.name.disabled=!state.register;$('auth-form').elements.name.required=state.register;$('auth-title').textContent=state.register?'Create an account':'Welcome back';$('auth-submit').textContent=state.register?'Register':'Sign in';$('auth-toggle').textContent=state.register?'Already have an account? Sign in':'Create an account';$('auth-error').textContent='';};
$('auth-form').onsubmit=event=>{event.preventDefault();busy($('auth-submit'),async()=>{try{const data=Object.fromEntries(new FormData(event.target));const result=await api.request(state.register?'/auth/register':'/auth/login',{method:'POST',body:data});api.saveToken(result.token);await openApp(result.user);}catch(e){$('auth-error').textContent=e.message;}});};
function showPage(page){state.page=page;document.querySelectorAll('.page').forEach(el=>el.hidden=el.id!==page);document.querySelectorAll('[data-page]').forEach(el=>{el.classList.toggle('active',el.dataset.page===page);if(el.dataset.page===page)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});$('page-title').textContent={dashboard:'Dashboard',transactions:'Transactions',budgets:'Budgets',assistant:'AI Assistant',evaluation:'AI Evaluation'}[page];$('month-wrap').hidden=page==='budgets'||page==='assistant'||page==='evaluation';if(page!=='assistant')refresh();}
$('nav').onclick=e=>{const button=e.target.closest('[data-page]');if(button)showPage(button.dataset.page);};document.querySelectorAll('[data-go]').forEach(el=>el.onclick=()=>showPage(el.dataset.go));
$('month').onchange=()=>{if($('month').value){state.month=$('month').value;refresh();}};
async function refresh(){const rev=++state.revision;status('Loading…');try{const month=encodeURIComponent(state.month);if(state.page==='evaluation'){ $('evaluation-content').innerHTML=''; const evaluation=await api.request('/evaluation').catch(e=>{if(e.status===404)return null;throw e;});if(rev!==state.revision)return;state.evaluation=evaluation;renderEvaluation();}else{const [transactions,budgets,summary]=await Promise.all([api.request(`/transactions?month=${month}&limit=500`),api.request('/budgets'),api.request(`/dashboard/summary?month=${month}`)]);if(rev!==state.revision)return;Object.assign(state,{transactions,budgets,summary,filteredTransactions:null});if(state.page==='transactions'&&$('filter').value){const filtered=await api.request(`/transactions?month=${month}&limit=500&category=${encodeURIComponent($('filter').value)}`);if(rev!==state.revision)return;state.filteredTransactions=filtered;}renderDashboard();renderTransactions();renderBudgets();}status();}catch(e){if(rev===state.revision){if(state.page==='evaluation')$('evaluation-content').innerHTML='<article class="panel empty">Evaluation data could not be loaded.</article>';else ['summary','warnings','spending-chart','budget-progress','recent','transaction-table','budget-table'].forEach(id=>$(id).innerHTML='<p class="empty">Data could not be loaded.</p>');errorHandler(e);}}}
function empty(message){return `<p class="empty">${esc(message)}</p>`;}
function table(headers,rows){return rows.length?`<div class="table-scroll"><table><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`:empty('No records to display.');}
function renderDashboard(){
  const s=state.summary, hasBudget=s.budgetTotal>0;
  const items=[['Total spending',money(s.total),'Expenses in selected month'],['Monthly budget',hasBudget?money(s.budgetTotal):'Not set','Sum of category limits'],['Remaining budget',hasBudget?money(s.budgetTotal-s.total):'—','Total budget minus spending'],['Predicted spending',s.forecastTotal==null?'—':money(s.forecastTotal),'Month-end estimate']];
  $('summary').innerHTML=items.map(([name,value,note])=>`<article class="metric"><span class="muted">${name}</span><strong>${esc(value)}</strong><small>${note}</small></article>`).join('');
  const alerts=s.categories.flatMap(c=>[...(c.status==='over'?[`${label(c.category)} is over budget (${money(c.spent)} of ${money(c.limit)}).`]:c.status==='warning'?[`${label(c.category)} has used ${c.percent}% of its budget.`]:[]),...(c.forecastOver?[`${label(c.category)} is on pace to go over budget (forecast ${money(c.forecast)}).`]:[])]);
  $('warnings').innerHTML=alerts.length?`<div class="warning"><strong>Budget alerts</strong>${alerts.map(w=>`<div>${esc(w)}</div>`).join('')}</div>`:`<div class="warning ok"><strong>${hasBudget?'No budget warnings':'Set a budget to get started'}</strong></div>`;
  renderChart(s.categories.map(c=>({category:c.category,amount:c.spent})));
  $('budget-progress').innerHTML=s.categories.length?s.categories.map(c=>{const p=Math.max(0,Math.min(100,Number(c.percent)||0));const cls=['ok','warning','over','no_budget'].includes(c.status)?c.status:'no_budget';return `<div class="progress-row"><div class="progress-label"><strong>${esc(label(c.category))}</strong><span>${money(c.spent)} / ${c.limit==null?'No budget':money(c.limit)}</span></div><div class="track"><div class="fill ${cls}" style="width:${p}%"></div></div><small class="muted">${c.percent==null?'No limit set':esc(c.percent)+'% used'} · ${esc(cls.replace('_',' '))}${c.forecastOver?' · On pace to go over':''}</small></div>`;}).join(''):empty('No spending or budgets for this month.');
  $('recent').innerHTML=transactionTable([...state.transactions].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5),false);
}
function renderChart(data){const total=data.reduce((sum,d)=>sum+Number(d.amount),0);if(!total){$('spending-chart').innerHTML=empty('Add an expense to see your spending breakdown.');return;}let offset=0;const circumference=2*Math.PI*48;const segments=data.filter(d=>d.amount>0).map((d,i)=>{const length=d.amount/total*circumference;const color=colors[categories.indexOf(d.category)]||colors[i%colors.length];const svg=`<circle cx="60" cy="60" r="48" fill="none" stroke="${color}" stroke-width="15" stroke-dasharray="${length} ${Math.max(0,circumference-length)}" stroke-dashoffset="${-offset}" transform="rotate(-90 60 60)"/>`;offset+=length;return {svg,color,...d};});$('spending-chart').innerHTML=`<div class="chart"><svg viewBox="0 0 120 120" role="img" aria-label="Spending by category donut chart">${segments.map(d=>d.svg).join('')}<text x="60" y="58" font-size="10" text-anchor="middle" fill="#20352e" font-weight="700">${esc(money(total))}</text><text x="60" y="72" font-size="8" text-anchor="middle" fill="#62746b">Total spent</text></svg><div class="legend">${segments.map(d=>`<div class="legend-row"><span class="dot" style="background:${d.color}"></span><span>${esc(label(d.category))}</span><strong>${money(d.amount)}</strong></div>`).join('')}</div></div>`;}
function transactionTable(transactions,actions=true){return table(['Date','Description','Category','Amount',...(actions?['Actions']:[])],transactions.map(t=>`<tr><td>${esc(t.date)}</td><td><strong>${esc(t.description)}</strong></td><td><span class="tag">${esc(label(t.category||'Uncategorized'))}</span></td><td class="num">${money(t.amount)}</td>${actions?`<td><button class="table-action" data-edit="${esc(t.id)}">Edit</button><button class="table-action danger" data-delete="${esc(t.id)}">Delete</button></td>`:''}</tr>`));}
function renderTransactions(){const search=$('search').value.toLowerCase().trim(),category=$('filter').value;const result=(state.filteredTransactions||state.transactions).filter(t=>(!category||t.category===category)&&String(t.description||'').toLowerCase().includes(search)).sort((a,b)=>b.date.localeCompare(a.date));$('transaction-table').innerHTML=transactionTable(result);}
$('search').oninput=renderTransactions;$('filter').onchange=refresh;$('clear-filters').onclick=()=>{$('search').value='';$('filter').value='';refresh();};
function expenseDialog(transaction){state.editId=transaction?.id??null;const form=$('expense-form');form.reset();$('expense-title').textContent=transaction?'Edit expense':'Add expense';$('expense-category').innerHTML=options(transaction?'':'<option value="">Auto — let server categorize</option>');form.elements.date.value=transaction?.date||(state.month===today().slice(0,7)?today():`${state.month}-01`);if(transaction){for(const key of ['amount','description','category'])form.elements[key].value=transaction[key]??'';}$('expense-error').textContent='';$('expense-dialog').showModal();}
$('add-expense').onclick=()=>expenseDialog();$('close-dialog').onclick=$('cancel-expense').onclick=()=>$('expense-dialog').close();
$('transaction-table').onclick=async e=>{const edit=e.target.closest('[data-edit]'),del=e.target.closest('[data-delete]');if(edit)expenseDialog(state.transactions.find(t=>String(t.id)===edit.dataset.edit));if(del&&confirm('Delete this expense?'))await busy(del,async()=>{try{await api.request(`/transactions/${encodeURIComponent(del.dataset.delete)}`,{method:'DELETE'});await refresh();}catch(e){errorHandler(e);}});};
$('expense-form').onsubmit=e=>{e.preventDefault();const button=e.target.querySelector('[type=submit],button.primary');busy(button,async()=>{try{const data=Object.fromEntries(new FormData(e.target));data.amount=Number(data.amount);if(!data.category)delete data.category;const result=await api.request(state.editId===null?'/transactions':`/transactions/${encodeURIComponent(state.editId)}`,{method:state.editId===null?'POST':'PATCH',body:data});$('expense-dialog').close();state.month=data.date.slice(0,7);$('month').value=state.month;await refresh();if(api.token)status(`${result.warning?result.warning+' ':''}Expense saved in ${label(result.transaction.category)}${result.categorizedBy==='ai'?' (categorized by AI)':result.categorizedBy?' ('+result.categorizedBy+')':''}.`);}catch(e){if(e.status!==401)$('expense-error').textContent=e.message;}});};
$('csv-form').onsubmit=e=>{e.preventDefault();busy(e.target.querySelector('button'),async()=>{try{const result=await api.request('/transactions/import',{method:'POST',body:e.target.elements.file.files[0],headers:{'Content-Type':'text/csv'}});$('import-result').innerHTML=`<strong>Imported ${esc(result.imported)} · Skipped ${esc(result.skipped)} · Errors ${result.errors.length}</strong>${result.errors.map(x=>`<p class="error">Row ${esc(x.row)}: ${esc(x.reason)}</p>`).join('')}${result.warnings.map(w=>`<p class="warning">${esc(w)}</p>`).join('')}`;e.target.reset();await refresh();}catch(e){errorHandler(e);}});};
function renderBudgets(){$('budget-table').innerHTML=table(['Category','Limit','Actions'],state.budgets.map(b=>`<tr><td>${esc(label(b.category))}</td><td>${money(b.limit)}</td><td><button class="table-action" data-budget="${esc(b.category)}">Edit</button></td></tr>`));}
$('budget-table').onclick=e=>{const btn=e.target.closest('[data-budget]');if(btn){const b=state.budgets.find(x=>x.category===btn.dataset.budget);$('budget-form').elements.category.value=b.category;$('budget-form').elements.limit.value=b.limit;$('budget-form').elements.limit.focus();}};
$('budget-form').onsubmit=e=>{e.preventDefault();busy(e.target.querySelector('button'),async()=>{try{const data=Object.fromEntries(new FormData(e.target));data.limit=Number(data.limit);await api.request('/budgets',{method:'PUT',body:data});e.target.reset();await refresh();}catch(e){errorHandler(e);}});};
// Read the actual evaluation/results.json schema returned unchanged by GET /api/evaluation.
function renderEvaluation(){
  const r=state.evaluation, target=$('evaluation-content');
  if(!r){target.innerHTML='<article class="panel"><h2>No evaluation results yet</h2><p class="muted">Actual results will appear here once available.</p></article>';return;}
  const ai=r.methods?.ai, rules=r.methods?.rules;
  const aiAccuracy=r.summary?.ai?.accuracy ?? ai?.accuracy;
  const rulesAccuracy=r.summary?.rules?.accuracy ?? rules?.accuracy;
  const aiF1=r.summary?.ai?.macroF1 ?? ai?.macro?.f1;
  const rulesF1=r.summary?.rules?.macroF1 ?? rules?.macro?.f1;
  const pct=x=>typeof x==='number'&&Number.isFinite(x)?`${(x*100).toFixed(1)}%`:'Not reported';
  const val=x=>typeof x==='number'&&Number.isFinite(x)?String(x):'Not reported';
  const cost=r.cost?.usdPer100Requests;
  const rows=[
    ['Test-set size',val(r.testSet?.size)],
    ['AI accuracy',pct(aiAccuracy)],
    ['Keyword rules accuracy',pct(rulesAccuracy)],
    ['Macro precision',pct(ai?.macro?.precision)],
    ['Macro recall',pct(ai?.macro?.recall)],
    ['AI macro F1 score',pct(aiF1)],
    ['Keyword rules macro F1 score',pct(rulesF1)],
    ['Mean latency (ms)',val(r.latency?.meanMs)],
    ['P95 latency (ms)',val(r.latency?.p95Ms)],
    ['Cost per 100 requests (USD)',typeof cost==='number'&&Number.isFinite(cost)?`$${cost.toFixed(4)}`:'Not reported']
  ];
  const per=ai?.perCategory;
  const byCategory=per&&typeof per==='object'?table(['Category','Precision','Recall','F1','Support'],Object.entries(per).map(([cat,v])=>`<tr><td>${esc(label(cat))}</td><td>${esc(pct(v?.precision))}</td><td>${esc(pct(v?.recall))}</td><td>${esc(pct(v?.f1))}</td><td>${esc(val(v?.support))}</td></tr>`)):empty('No per-category metrics reported.');
  const cm=ai?.confusionMatrix, labels=cm?.labels;
  // The backend stores rows by actual label, with each column keyed by predicted label.
  // Sparse matrices can omit zero-count cells or the unused 'invalid' row.
  const matrix=Array.isArray(labels)?labels.map(actual=>labels.map(predicted=>cm.matrix?.[actual]?.[predicted]??0)):[];
  const valid=Array.isArray(labels)&&labels.length>0&&cm.matrix&&typeof cm.matrix==='object'&&
    matrix.every((row,i)=>row.every(n=>Number.isInteger(n)&&n>=0)&&
      (!Number.isInteger(per?.[labels[i]]?.support)||row.reduce((a,b)=>a+b,0)===per[labels[i]].support))&&
    matrix.flat().reduce((a,b)=>a+b,0)===r.testSet?.size;
  let heatmap=empty('Confusion matrix not reported or incomplete.');
  if(valid){const max=Math.max(1,...matrix.flat());heatmap=`<div class="table-scroll"><table class="matrix"><thead><tr><th>Actual ↓ / Predicted →</th>${labels.map(l=>`<th>${esc(label(l))}</th>`).join('')}</tr></thead><tbody>${labels.map((l,i)=>`<tr><th scope="row">${esc(label(l))}</th>${matrix[i].map(n=>`<td style="background:rgba(40,119,91,${n/max*.85});color:${n/max>.6?'#fff':'#20352e'}">${n}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;}
  const comparisons=[['AI model',aiAccuracy],['Keyword rules',rulesAccuracy]];
  const bars=comparisons.map(([name,x])=>`<div class="progress-row"><div class="progress-label"><strong>${esc(name)}</strong><span>${esc(pct(x))}</span></div>${typeof x==='number'&&Number.isFinite(x)?`<div class="track"><div class="fill" style="width:${Math.min(100,Math.max(0,x*100))}%;background:${name==='AI model'?'#28775b':'#879c92'}"></div></div>`:''}</div>`).join('');
  const difference=Number.isFinite(aiAccuracy)&&Number.isFinite(rulesAccuracy)?(aiAccuracy-rulesAccuracy)*100:null;
  const comparisonNote=difference===null?'Accuracy comparison unavailable.':`The AI model ${difference>=0?'outperformed':'underperformed'} keyword rules by ${Math.abs(difference).toFixed(1)} percentage points on this test set.`;
  // Two horizontal bars per category, using actual F1 values from both methods.
  const groupCategories=[...new Set([...Object.keys(per||{}),...Object.keys(rules?.perCategory||{})])];
  const f1Bar=(name,x,color)=>`<div style="display:grid;grid-template-columns:75px minmax(0,1fr) 80px;gap:8px;align-items:center;font-size:12px"><span>${esc(name)}</span><div class="track" style="height:12px" role="img" aria-label="${esc(name+' F1: '+pct(x))}">${Number.isFinite(x)?`<div class="fill" style="width:${Math.min(100,Math.max(0,x*100))}%;background:${color}"></div>`:''}</div><span style="text-align:right">${esc(pct(x))}</span></div>`;
  const f1Chart=groupCategories.length?groupCategories.map(cat=>`<div class="progress-row"><strong>${esc(label(cat))}</strong>${f1Bar('AI',per?.[cat]?.f1,'#28775b')}${f1Bar('Rules',rules?.perCategory?.[cat]?.f1,'#879c92')}</div>`).join(''):empty('No category F1 results reported.');
  const failures=Array.isArray(r.mistakes)&&r.mistakes.length?table(['Description','Expected','AI prediction','Rules prediction'],r.mistakes.slice(0,3).map(m=>`<tr><td>${esc(m.description)}</td><td>${esc(m.expected)}</td><td>${esc(m.ai)}</td><td>${esc(m.rules)}</td></tr>`)):empty('No failure examples reported.');
  target.innerHTML=`<article class="panel"><h2>Evaluation results</h2><p class="muted">Model: ${esc(r.model?.name||'Not reported')}</p>${table(['Metric','Result'],rows.map(([k,v])=>`<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`))}<h2>Accuracy comparison</h2>${bars}<p class="evaluation-notes">${esc(comparisonNote)}</p><h2>Per-category metrics</h2>${byCategory}<h2>F1 by category: AI vs. keyword rules</h2><p class="muted">F1 balances precision and recall. Each pair uses the same 0–100% scale.</p><div>${f1Chart}</div><h2>Confusion matrix heatmap</h2><p class="muted">Rows: actual categories. Columns: predicted categories. Darker cells represent higher counts.</p>${heatmap}<h2>Failure examples</h2>${failures}<details><summary>Raw evaluation results</summary><pre>${esc(JSON.stringify(r,null,2))}</pre></details></article>`;
}

// The assistant uses the authenticated SSE endpoint, not the JSON-only API helper.
let assistantRun = null;
let assistantPending = null;
const assistantText = value => typeof value === 'string' ? value : JSON.stringify(value, null, 2) ?? '';
function assistantEntry(title, value, bad=false){
  const card=document.createElement('div'); card.className=bad?'warning':'notice'; card.style.marginBottom='0';
  const heading=document.createElement('strong'); heading.textContent=title;
  const detail=document.createElement('div'); detail.style.whiteSpace='pre-wrap'; detail.textContent=assistantText(value);
  card.append(heading,detail); $('assistant-trace').append(card);
}
function assistantControls(){
  const running=!!assistantRun;
  $('assistant-ask').disabled=running;
  $('assistant-goal').disabled=running;
  $('assistant-approve').disabled=running||!assistantPending;
  $('assistant-decline').disabled=running;
  $('assistant-approval').hidden=!assistantPending;
}
function resetAssistant(){
  if(assistantRun)assistantRun.abort();
  assistantRun=null;assistantPending=null;
  $('assistant-trace').replaceChildren();$('assistant-status').textContent='';
  $('assistant-proposal').textContent='';$('assistant-form').reset();assistantControls();
}
// An SSE event may span multiple network chunks; decode and buffer until a blank line.
async function readAssistantStream(body,onEvent){
  if(!body)throw new Error('No response stream was received.');
  const reader=body.getReader(),decoder=new TextDecoder();
  let buffer='';
  function dispatch(block){
    let event='message';const data=[];
    for(const line of block.split(/\r\n|\n|\r/)){
      if(!line||line.startsWith(':'))continue;
      const colon=line.indexOf(':');const key=colon<0?line:line.slice(0,colon);
      let value=colon<0?'':line.slice(colon+1);if(value.startsWith(' '))value=value.slice(1);
      if(key==='event')event=value;if(key==='data')data.push(value);
    }
    if(data.length)onEvent(event,JSON.parse(data.join('\n')));
  }
  function drain(){let match;while((match=buffer.match(/\r\n\r\n|\n\n|\r\r/))){const block=buffer.slice(0,match.index);buffer=buffer.slice(match.index+match[0].length);dispatch(block);}}
  try{while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});drain();}buffer+=decoder.decode();drain();if(buffer.trim())dispatch(buffer);}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
async function runAssistant(goal,approve=false){
  if(assistantRun)return;
  goal=goal.trim();if(!goal||goal.length>500){$('assistant-status').textContent='Enter a goal of 1–500 characters.';return;}
  const token=api.token;if(!token){logout();return;}
  const controller=new AbortController();assistantRun=controller;assistantPending=null;
  if(!approve)$('assistant-trace').replaceChildren();
  else assistantEntry('Approved request','Running your goal again with budget-change permission.');
  assistantControls();$('assistant-status').textContent='Working…';
  let proposal=null,finished=false,failed=false;
  try{
    const response=await fetch(API_BASE+'/agent',{method:'POST',headers:{'Content-Type':'application/json','Accept':'text/event-stream','Authorization':`Bearer ${token}`},body:JSON.stringify({goal,approve}),signal:controller.signal});
    if(!response.ok){const data=await response.json().catch(()=>null);if(response.status===401&&api.token===token){logout();$('auth-error').textContent='Session expired. Please sign in again.';return;}throw new Error(data?.error||(response.status===501?'The assistant is not enabled on the server yet.':`Request failed (${response.status}).`));}
    if(!response.headers.get('content-type')?.includes('text/event-stream'))throw new Error('The server did not return an assistant event stream.');
    await readAssistantStream(response.body,(event,data)=>{
      if(assistantRun!==controller||api.token!==token)return;
      switch(event){
        case 'meta':if(data.brain)assistantEntry('Assistant started',data.brain);break;
        case 'action':assistantEntry(`Step ${data.step??''} · ${data.name==='get_spending'?'Checking your spending':data.name==='list_transactions'?'Reviewing transactions':data.name==='set_budget'?'Preparing budget change':data.name??'Action'}`,data.args??{});break;
        case 'observation':assistantEntry(data.result?.error?'Tool error':'Result',data.result??{},!!data.result?.error);break;
        case 'needs_approval':proposal={goal,name:data.name,args:data.args};assistantEntry('Approval required',`${data.name}: ${assistantText(data.args)}`);break;
        case 'answer':assistantEntry('Assistant reply',data.text??'');break;
        case 'done':finished=true;break;
        case 'error':failed=true;assistantEntry('Assistant error',data.message??'Unknown error',true);break;
      }
    });
    if(assistantRun!==controller||api.token!==token)return;
    if(failed){$('assistant-status').textContent='The assistant reported an error.';}
    else if(!finished){$('assistant-status').textContent='The stream ended early. Check your budgets before trying again.';}
    else if(proposal){assistantPending=proposal;const args=proposal.args??{};$('assistant-proposal').textContent=proposal.name==='set_budget'&&args.category&&Number.isFinite(Number(args.limit))?`Set ${args.category} budget to ${money(args.limit)}?`:`${proposal.name}: ${assistantText(args)}`;$('assistant-status').textContent='Waiting for your approval.';}
    else $('assistant-status').textContent='Request complete.';
  }catch(e){if(assistantRun===controller&&!controller.signal.aborted){assistantEntry('Request failed',e.message,true);$('assistant-status').textContent='Request failed.';}}
  finally{if(assistantRun===controller){try{if(approve&&api.token===token)await refresh();}finally{if(assistantRun===controller){assistantRun=null;assistantControls();}}}}
}
$('assistant-form').onsubmit=e=>{e.preventDefault();if(!assistantRun)runAssistant($('assistant-goal').value);};
$('assistant-approve').onclick=()=>{if(assistantPending&&!assistantRun){const goal=assistantPending.goal;runAssistant(goal,true);}};
$('assistant-decline').onclick=()=>{if(assistantPending&&!assistantRun){assistantPending=null;$('assistant-status').textContent='Budget change not approved.';assistantControls();}};
assistantControls();
(async()=>{if(api.token){try{await openApp(await api.request('/auth/me'));}catch(e){logout();$('auth-error').textContent=e.message;}}})();

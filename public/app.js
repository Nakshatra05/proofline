import {sample,normalize,audit,labels,reasons,markets,rates,classify} from './audit.js'
import {plot,ring,colors} from './charts.js'
import {icon as i} from './icons.js'
import {buyerStatement,standaloneStatement} from './statement.js'
import {api} from './billing-client.js'
const $=s=>document.querySelector(s)
const drawer=$('#drawer')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const num=n=>n.toLocaleString('en-US')
const date=s=>new Date(s).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const money=(v,cc=state.currency)=>new Intl.NumberFormat('en-US',{style:'currency',currency:cc}).format(v/100)
const btn=(act,text,cls='',attrs='')=>`<button class="${cls}" data-act="${act}" ${attrs}>${text}</button>`
const ib=(act,key,title)=>btn(act,i(key),'icon',`aria-label="${title}" title="${title}"`)
const pill=(key,title=labels[key])=>`<span class="pill ${key}"><em></em>${esc(title)}</span>`
const pair=(k,v)=>`<div class="pair"><span>${k}</span><strong>${v}</strong></div>`
const link=(url,text)=>/^https:\/\/([a-z0-9-]+\.)*stripe\.com\//i.test(url)?`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${text} ${i('external',14)}</a>`:''
const demoCase='8454'
const entry=new URL(location.href)
const demoCurrency=entry.searchParams.get('demo')
const openDemo=Object.hasOwn(markets,demoCurrency)
const initial=(currency='usd')=>({rows:sample(),currency,source:'Sample data',inv:null,token:null})
let state,online=null,view='Overview',filter='',query='',page=0,a,credits,counts,customer,net,busy=false,destroyChart,noticeTimer
let backgroundStatus
let zendeskConnection={available:false,workspace:null}
const cache='proofline-3'
try{state=JSON.parse(sessionStorage.getItem(cache));audit(state.rows,state.currency)}catch{state=initial(openDemo?demoCurrency:'usd')}
function save(){
 try{sessionStorage.setItem(cache,JSON.stringify(state))}catch{toast('Storage full. Keep this page open until export.')}
}
function toast(text){
 clearTimeout(noticeTimer);$('#toast').textContent=text;$('#toast').classList.add('show')
 noticeTimer=setTimeout(()=>$('#toast').classList.remove('show'),4400)
}
function calc(){
 a=audit(state.rows,state.currency)
 customer=markets[state.currency]
 credits=new Set(state.inv?.credits.map(c=>c.row)||[])
 net=a.total-credits.size*a.rate
 counts={...a.counts,verified:a.counts.verified-credits.size}
 if(credits.size)counts.credited=credits.size
}
const status=r=>credits.has(r.id)?'credited':r.status
const charge=r=>status(r)==='verified'?a.rate:0
const mode=()=>online===null?'Connecting':state.inv?.sim?'Simulation':online?'Stripe sandbox':'Offline demo'
function header(){
 $('#head').innerHTML=`<a class="brand" href="/"><img src="/logo.svg" alt="">Proofline</a>
 <nav>${['Overview','Conversations','Invoice'].map((t,j)=>btn(t,i(['dashboard','chat','invoice'][j])+t,view===t?'active':'')).join('')}</nav>
 <div class="tools">${btn('help',`<em></em>${mode()}`,'env '+(online&&!state.inv?.sim?'on':''))}${ib('help','help','How Proofline works')}${btn('workspace','NG','avatar','aria-label="Workspace settings"')}</div>`
}
function render(){
 destroyChart?.()
 calc();header()
 const dates=date(a.rows.at(-1).time)+' – '+date(a.rows[0].time)+', '+a.rows[0].time.slice(0,4)
 $('#app').innerHTML=`<div class="intro"><div><h1>${view==='Overview'?'Billing overview':view==='Invoice'?'Invoice & settlement':'Conversations'}</h1>
 <div class="context">${btn('workspace',i('building',16)+customer.name+i('down',14),'plain')}<b></b>${i('calendar',15)} ${dates}</div></div>
 <div class="actions">${btn('import',i('upload')+'Import usage')}${view==='Invoice'?btn('new',i('plus')+'New batch','primary'):btn('Invoice',(state.inv?'View invoice':'Review invoice')+i('arrow'),'primary')}</div></div>
 ${blockedCases()}${view==='Overview'?overviewLead()+overview():''}${view==='Invoice'?invoicePage():ledger()}
 <footer><span>${i('shield',15)} ${esc(state.source)} · ${num(a.rows.length)} conversations</span>${btn('help','How billing works '+i('right',14),'plain')}</footer>`
 if(view==='Overview')destroyChart=plot($('#chart'),a.rows,a.rate,v=>money(v),date,credits)
 if(view!=='Invoice')table()
}
function blockedCases(){
 const ids=state.conflicts??[]
 if(!ids.length||state.inv)return ''
 const canRemove=state.rows.some(row=>!ids.includes(row.caseId))
 return `<section class="sample-guide"><span class="sample-guide-icon">${i('shield',23)}</span><div>
 <h2>${num(ids.length)} ${ids.length===1?'case is':'cases are'} already billed or reserved</h2>
 <p>${ids.slice(0,5).map(esc).join(', ')}${ids.length>5?' and '+num(ids.length-5)+' more':''}. These cases are blocked from a new invoice.</p></div>
 ${canRemove?btn('omit-billed','Keep new cases only','primary'):btn('import','Import another batch','primary')}</section>`
}
function overviewLead(){
 if(state.source==='Sample data')return `<section class="sample-guide" aria-labelledby="sample-guide-title">
 <span class="sample-guide-icon">${i('shield',23)}</span>
 <div><h2 id="sample-guide-title">Follow case #${demoCase} from fix to invoice</h2>
 <p>See the action that restored access, the customer’s reply and the billing decision.</p></div>
 ${btn('row:'+demoCase,'Inspect sample case '+i('arrow'),'primary')}
 </section>`
 return `<div class="explain">${i('spark',17)}<span>Only verified AI support resolutions are billed. Reopened cases get a refund.</span>${btn('rules','How it works '+i('right',14),'plain')}</div>`
}
function overview(){
 return `<section class="grid">
 <article class="card revenue"><div class="row"><h2>${state.inv?.status==='paid'?'Net billed':'Billable revenue'}</h2>${btn('workspace',state.currency.toUpperCase()+i('down',14),'currency')}</div>
 <div class="value">${money(net)} <small>${pill(state.inv?.status||'draft',state.inv?.status==='paid'?'Paid':state.inv?.status==='open'?'Awaiting payment':'Draft')}</small></div>
 <div class="muted">${num(counts.verified)} verified resolutions × ${money(a.rate)} each</div>
 <div id="chart"></div><div class="keys"><span><b></b>Billable revenue</span><span><b></b>All conversations</span></div></article>
 <article class="card breakdown"><div class="row"><h2>Resolution breakdown</h2>${ib('rules','help','View billing rules')}</div>
 <div class="donut">${ring(counts,a.rows.length)}
 <div class="legend">${Object.entries(counts).map(([k,n])=>btn('filter:'+k,`<em style="background:${colors[k]}"></em>${labels[k]}<strong>${num(n)}</strong>`,'plain')).join('')}</div></div>
 <div class="saving"><span class="shield">${i('shield',21)}</span><div><strong>${money(a.rows.length*a.rate-net)} excluded</strong><p>${num(a.rows.length-counts.verified)} conversations at no charge</p></div>${ib('filter:excluded','right','See excluded conversations')}</div></article></section>`
}
function ledger(){
 return `<article class="card ledger"><div class="row bar"><h2>${view==='Overview'?'Conversation ledger':'All conversations'} <small id="count"></small></h2>
 <div class="actions"><label class="search">${i('search')}<input type="search" id="q" placeholder="Search conversations" aria-label="Search conversations" value="${esc(query)}"></label>
 <label class="select">${i('filter')}<select id="filter" aria-label="Filter by outcome">${Object.entries({'':'All outcomes',excluded:'Excluded',...labels}).map(([k,v])=>`<option value="${k}" ${filter===k?'selected':''}>${v}</option>`).join('')}</select>${i('down',14)}</label>
 ${ib('csv','download','Export filtered CSV')}</div></div><div id="table"></div></article>`
}
const filtered=()=>a.rows.filter(r=>(!filter||(filter==='excluded'?status(r)!=='verified':status(r)===filter))&&[r.name,r.subject,r.caseId,'#'+r.id,r.reply].some(s=>s.toLowerCase().includes(query.toLowerCase().trim())))
function table(){
 const all=filtered(),n=all.length,size=10
 page=Math.max(0,Math.min(page,Math.ceil(n/size)-1))
 $('#count').textContent=num(n)
 $('#table').innerHTML=`<div class="tr th"><span>Conversation</span><span>Customer</span><span>Outcome</span><span>Closed (UTC)</span><span>Amount</span><span></span></div>
 ${all.slice(page*size,page*size+size).map((r,j)=>btn('row:'+r.id,`<span class="topic"><span>${esc(r.subject)}</span><small>#${r.id}</small></span>
 <span class="person"><b class="av c${r.name.charCodeAt(0)%6}">${esc(r.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase())}</b>${esc(r.name)}</span>
 <span>${pill(status(r))}</span><span class="time">${date(r.time)}, ${r.time.slice(11,16)}</span><span class="amount ${charge(r)?'':'zero'}">${money(charge(r))}</span>${i('right',16)}`,'tr')).join('')||`<div class="empty">No conversations match. ${btn('clear','Clear filters','plain')}</div>`}
 <div class="row pages"><span>${n?page*size+1:0}–${Math.min(n,(page+1)*size)} of ${num(n)}</span><div class="actions">${btn('prev',i('left',15),'icon','aria-label="Previous page" '+(!page?'disabled':''))}${btn('next',i('right',15),'icon','aria-label="Next page" '+((page+1)*size>=n?'disabled':''))}</div></div>`
}
function modal(title,html){
 drawer.innerHTML=`<div class="row modalhead"><h2 id="drawer-title">${title}</h2>${ib('close','close','Close')}</div><div class="inside">${html}</div>`
 if(!drawer.open)drawer.showModal()
 drawer.scrollTop=0
}
function detail(id){
 const r=a.rows.find(row=>row.id===id),s=status(r)
 const c=state.inv?.credits.find(x=>x.row===id)
 const paid=state.inv?.status==='paid'&&s==='verified'
 const requested=state.inv?.reviews?.includes(id)
 modal('Conversation #'+id,`<div class="row">${pill(s)}<strong>${money(charge(r))}</strong></div>
 <h3>${esc(r.subject)}</h3><p>${esc(r.name)} · ${r.caseId} · ${date(r.time)}, ${r.time.slice(11,16)} UTC</p>
 <div class="box"><h4>${i('spark')} Resolution evidence</h4>
 ${pair('Backend action',r.success?esc(r.action):'Not completed')}${pair('Human handoff',r.handoff?'Yes':'No')}
 ${r.source?sourceEvidence(r.source):`<label for="reply">Customer’s final reply</label><textarea id="reply" maxlength="240" ${state.inv?'readonly':''}>${esc(r.reply)}</textarea>
 <div id="score">${modelText(r.model)}</div>${!state.inv?btn('edit:'+id,'Re-evaluate reply '+i('retry'),'wide'):''}`}</div>
 <div class="box"><h4>${i('shield')} Billing decision</h4><p>${s==='review'&&r.source?.reopenedAt?'The source ticket reopened. This case is excluded from a new invoice.':reasons[s]}</p>
 ${r.prior?btn('row:'+r.prior,'Open original #'+r.prior+i('right'),'plain'):''}
 ${c?pair('Credit note',esc(c.id))+pair('Reversal',money(c.amount)):''}</div>
 ${paid&&requested?(state.inv.sourceReviews?.includes(id)?'<div class="box"><h4>Zendesk recorded a reopen</h4><p>The helpdesk audit confirms this ticket returned to an active status.</p></div>':'<div class="box"><h4>Buyer requested a review</h4><p>The buyer reported that the problem came back.</p></div>'):''}
 ${paid?btn('confirm:'+id,(requested?'Approve refund ':'Reopen & refund ')+money(a.rate),'primary wide'):btn('Invoice',(state.inv?'View invoice':'Review invoice')+' '+i('arrow'),'primary wide')}
 ${paid&&!state.inv.sim?btn('share-review:'+id,'Share buyer review link '+i('external',15),'wide'):''}`)
}
function sourceEvidence(source){
 const ticket='Zendesk ticket #'+source.ticket
 return `<h4>${source.mode==='example'?'Zendesk audit example':'Zendesk audit history'}</h4>
 ${pair('Source ticket',source.mode==='example'?esc(ticket):`<a href="https://${esc(source.workspace)}.zendesk.com/agent/tickets/${esc(source.ticket)}" target="_blank" rel="noopener noreferrer">${esc(ticket)} ↗</a>`)}
 ${pair('Action recorded',esc(source.actionAt??'Missing'))}
 ${pair('Requester confirmed',esc(source.confirmedAt??'Missing'))}
 ${pair('Ticket status',esc(source.status))}
 ${source.reopenedAt?pair('Reopen recorded',esc(source.reopenedAt)):''}`
}
const modelText=m=>`<p>${m.positive?'Positive confirmation':m.blocked?'Ambiguous or negative reply':'Insufficient confirmation'} · model score ${m.score}/100</p>`
function workspace(){
 modal('Customer contract',`<p>Choose an overseas buyer to price this batch. Each contract fixes a price per verified resolution in the buyer’s currency.</p>
 ${Object.entries(markets).map(([cc,b])=>btn('market:'+cc,`<span><strong>${b.name}</strong><small>${b.market} · ${cc.toUpperCase()}</small></span><strong>${money(rates[cc],cc)} / case</strong>${state.currency===cc?i('check'):''}`,'contract '+(cc===state.currency?'current':''),state.inv?'disabled':'')).join('')}
 <p>${state.inv?'The issued invoice locks this contract. Start a new batch to switch.':'These are separate local price agreements, independent of spot exchange rates.'}</p>
 ${btn('new','Start a new sample batch','wide')}${btn('rules','Billing rules '+i('right'),'plain')}`)
}
function rules(){
 modal('How billing works',`<h3>One fix, one charge.</h3><p>Proofline lets an AI support vendor in India bill overseas buyers for independently resolved cases.</p>
 <div class="box"><h4>${i('spark')} Verify the outcome</h4><p>A small English naïve Bayes classifier scores the final reply. Negation and question checks can veto a positive score. We also require a successful action, no human handoff and a unique case in this batch.</p></div>
 <div class="box"><h4>${i('invoice')} Collect in local currency</h4><p>Pick a US, UK or German contract. Proofline reports usage to Stripe Billing, creates one itemized invoice and checks the payment before showing net proceeds.</p></div>
 <div class="box"><h4>${i('retry')} Reopen a paid case</h4><p>Issue a credit note, refund the original currency and reverse one unit of usage. A second attempt on the same case cannot create another credit in this run.</p></div>
 <p>${online?'Stripe sandbox uses test funds only.':'Simulation only. No Stripe requests or funds.'} Sample records are fictional. Only import synthetic test data. This browser tab holds the current batch.</p>${btn('Invoice','Review invoice '+i('arrow'),'primary wide')}`)
}

function settlement(inv){
 const s=inv.settlement,g=s?.gross
 const pending=`<p>Stripe hasn’t returned the balance entry yet. Refresh to check the FX rate and fees.</p>`
 if(!g)return inv.sim?'<p>Settlement and FX data are available only with a Stripe sandbox payment.</p>':pending
 const rows=s.refunds.filter(r=>r.balance?.currency===g.currency)
 const settled=rows.length===inv.credits.length
 const adjusted=g.net+rows.reduce((sum,r)=>sum+r.balance.net,0)
 return `${pair('Charge converted',money(g.amount,g.currency))}${g.fx?pair('Stripe FX rate','1 '+state.currency.toUpperCase()+' = '+g.fx+' '+g.currency.toUpperCase()):''}
 ${pair('Processing fees',money(g.fee,g.currency))}${rows.map(r=>pair('Refund impact',money(r.balance.net,g.currency))).join('')}
 ${settled?pair('Net balance impact',money(adjusted,g.currency)):pending}<p>${esc(g.status)} · ${esc(g.id)}</p>`
}
function buyerReviews(inv,eligible){
 if(inv?.status!=='paid'||inv.sim)return ''
 const requests=inv.reviews??[]
 return `<article class="card buyer-requests">
 <h2>${i('chat',20)} Buyer review</h2>
 <p>Share a link to the evidence and charge for one case. If the buyer reports a reopened issue, review it here before approving a refund.</p>
 ${state.reviewShared&&!requests.length?'<p class="muted">No buyer requests yet.</p>':''}
 ${requests.map(row=>credits.has(row)
  ?pair('Case #'+esc(row),pill('credited','Credit issued'))
  :btn('row:'+row,'Review case #'+esc(row)+' '+i('arrow',15),'wide')).join('')}
 ${eligible?btn('share-review:'+eligible.id,'Share case #'+esc(eligible.id)+' with buyer '+i('external',15),'wide'):''}
 ${state.rows[0]?.source?btn('zendesk:update','Check Zendesk for reopens '+i('retry',15),'wide'):''}
 </article>`
}
function invoicePage(){
 const inv=state.inv, paid=inv?.status==='paid', sim=inv?.sim||!online, n=a.counts.verified, total=a.rows.length
 const eligible=a.rows.find(r=>status(r)==='verified')
 const label=paid?'Paid':inv?'Awaiting payment':'Draft'
 return `<section class="billgrid"><article class="card bill">
 <div class="row"><div class="brand"><img src="/logo.svg" alt="">Proofline</div>${pill(inv?.status||'draft',label)}</div>
 <h3>${esc(inv?.number||'Invoice preview')}</h3><p>AI customer support services · ${state.currency.toUpperCase()} · ${esc(mode())}</p>
 <div class="addresses"><div><small>Billed from</small><strong>Proofline</strong>India</div>
 <div><small>Billed to</small><strong>${customer.name}</strong>${customer.city}, ${customer.market}</div></div>
 <div class="box">${pair(num(total)+' conversations × '+money(a.rate),money(total*a.rate))}
 ${['handoff','repeat','review'].filter(k=>a.counts[k]).map(k=>pair(labels[k]+' ('+num(a.counts[k])+')','−'+money(a.counts[k]*a.rate))).join('')}
 <hr>${pair(num(n)+' verified resolutions',money(a.total))}
 ${inv?.credits.map(c=>pair('Credit · #'+esc(c.row),'−'+money(c.amount))).join('')||''}</div>
 <div class="row total">${paid?'Net billed':'Amount due'}<strong>${money(net)}</strong></div>
 <div class="links">${btn('statement','Buyer statement '+i('book',15),'plain')}${btn('csv','Usage CSV '+i('download',15),'plain')}${inv?link(inv.pdf,'Invoice PDF')+btn('json','Audit record '+i('download',15),'plain'):btn('workspace','Change contract '+i('right',15),'plain')}</div>
 ${inv?.credits.map(c=>`<p>${link(c.pdf,'Credit note')||'Credit note'} · ${esc(c.id)}<br>${esc(c.refund||'')}</p>`).join('')||''}
 </article>
 <div class="aside"><article class="card">
 <h2>${i(paid?'shield':'card',20)} ${paid?'Payment received':inv?'Collect payment':'Issue invoice'}</h2>
 ${!inv?`<p>${online?'Send '+num(n)+' units to Stripe Billing and finalize a '+state.currency.toUpperCase()+' sandbox invoice. No email is sent.':'Preview locally without creating any Stripe objects or moving money.'}</p>
 ${btn('issue',(online?'Create Stripe invoice':'Simulate invoice')+i('arrow'),'primary wide',!n||online===null||state.conflicts?.length?'disabled':'')}`:paid?`
 <p>${sim?'Simulated payment.':'Stripe confirmed '+money(inv.paid)+'.'} ${credits.size?credits.size+(credits.size===1?' credit issued.':' credits issued.'):'Reopen a paid case to reverse exactly one unit.'}</p>
 ${eligible?btn('confirm:'+eligible.id,'Reopen #'+eligible.id+' & refund '+money(a.rate),'wide'):''}
 ${btn('Conversations','Choose another case '+i('right'),'plain')}`:`
 <p>Use a test Visa ending in 4242${sim?' to simulate the payment.':' or open the Stripe-hosted invoice to pay manually.'}</p>
 ${btn('pay',i('card')+(sim?'Simulate payment':'Pay '+money(a.total)+' with test Visa'),'primary wide')}
 ${link(inv.url,'Open hosted invoice')}`}
 ${inv&&!sim?btn('status',i('retry',15)+' Refresh from Stripe','plain refresh'):''}
 <div id="error" role="alert"></div></article>
 ${buyerReviews(inv,eligible)}
 ${paid?`<article class="card"><h2>${i('building',19)} Seller settlement</h2>${settlement(inv)}</article>`:''}
 <article class="card trace"><h2>${i('code',20)} ${inv?.sim?'Simulation log':'Billing trail'}</h2>
 <p>${num(n)} verified · ${num(total-n)} excluded before billing</p>
 ${inv&&!inv.sim?meterPanel(inv):''}
 ${inv&&!inv.sim?Object.entries({'Billing meter':inv.meter,'Usage event':inv.event,Customer:inv.customer,Invoice:inv.id,Payment:inv.settlement?.intent,Charge:inv.settlement?.charge,'Audit SHA-256':inv.hash}).filter(([,v])=>v).map(([k,v])=>`<div>${k}<code>${esc(v)}</code></div>`).join(''):`<p>${inv?'No Stripe objects created.':'The audit locks when you issue the invoice. Only totals and a digest go to Stripe alongside the sample buyer details.'}</p>`}</article>
 </div></section>`
}
function navigate(t){
 drawer.close();view=t;page=0;query='';filter='';render();window.scrollTo(0,0)
}
function exportData(name,text,type){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([text],{type}));a.download='proofline-'+name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function csv(){
 const field=v=>'"'+String(v).replace(/^\s*[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"'
 const rows=filtered().map(r=>[r.id,r.caseId,r.time,r.name,r.subject,status(r),r.model.score,state.currency,charge(r),state.inv?.id||''])
 exportData('audit.csv','id,case_id,closed_utc,customer,subject,outcome,model_score,currency,net_minor,invoice_id\r\n'+rows.map(r=>r.map(field).join(',')).join('\r\n'),'text/csv')
}
async function shareReview(row){
 busy=true
 try{
  const {review,expiresAt}=await api({op:'review_link',invoice:state.inv.id,token:state.token,rows:state.rows,currency:state.currency,row})
  const url=new URL('/review',location.origin)
  url.hash=review
  state.reviewShared=true
  save()
  const expiry=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(expiresAt)
  modal('Share case #'+esc(row),`<p>The buyer can see the verification checks and charge for this case and report that the problem returned. The link contains access to this case and expires ${esc(expiry)}.</p>
  <label class="review-link-label" for="review-link">Buyer review link</label>
  <input class="review-link" id="review-link" type="url" value="${esc(url.href)}" readonly>
  <a class="review-open" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">Open buyer view ${i('external',15)}</a>
  ${btn('copy-review','Copy link','wide')}`)
 }catch(error){toast(error.message)}
 finally{busy=false}
}
async function transact(op,row,silent=false){
 if(busy||(!online&&!state.inv?.sim&&op!=='issue'))return
 busy=true
 drawer.close()
 const prev=state.inv
 const retryingUsage=op==='reopen'&&prev?.credits.some(c=>c.row===row)
 if(!silent){
  document.querySelectorAll('button').forEach(b=>b.disabled=true)
  $('#toast').classList.add('wait')
  toast(({issue:'Preparing invoice…',reopen:retryingUsage?'Retrying the usage update…':'Issuing credit…',status:'Checking payment…',pay:'Confirming payment…'})[op])
 }
 let error
 try{
  if(prev?.sim||(!prev&&online===false)){
   if(op==='issue')state.inv={sim:true,id:'local',number:'Simulation',credits:[],status:'open'}
   if(op==='pay')prev.status='paid'
   if(op==='reopen'&&!credits.has(row))prev.credits.push({row,id:'Simulated credit',amount:a.rate})
  }else{
   if(!state.token){state.token=(await api({op:'start'})).token;save()}
   state.inv=await api({op,token:state.token,rows:state.rows,currency:state.currency,invoice:prev?.id,row})
  }
  save()
 }catch(e){
  error=e.message
  if(e.cases?.length){state.conflicts=e.cases;save()}
 }
 finally{busy=false;$('#toast').classList.remove('wait')}
 if(silent&&(error||(state.inv?.status===prev?.status&&state.inv?.metered===prev?.metered&&
  state.inv?.credits.length===prev?.credits.length&&JSON.stringify(state.inv?.reviews??[])===JSON.stringify(prev?.reviews??[])&&
  !!state.inv?.settlement?.gross===!!prev?.settlement?.gross)))return
 if(op!=='status'&&!error)navigate('Invoice')
 else render()
 if(error){
  toast(error)
  if($('#error'))$('#error').textContent=error
 }else toast(({issue:'Invoice ready',pay:'Payment confirmed',reopen:retryingUsage?'Usage correction sent to Stripe.':'Case reopened. One unit credited.',status:state.inv.status==='paid'?'Payment confirmed':'Invoice refreshed'})[op])
}
function newBatch(){
 modal('Start a new batch?',`<p>This replaces the current tab’s audit with fresh sample data. Existing Stripe objects remain in the sandbox. Download your current record first if needed.</p>${btn('json','Download current record','wide')}${btn('reset','Start new batch','primary wide')}`)
}
async function checkCases(){
 if(!online)return
 if(!state.token){state.token=(await api({op:'start'})).token;save()}
 const {cases}=await api({op:'check_cases',token:state.token,rows:state.rows,currency:state.currency})
 state.conflicts=cases
 save()
}
async function imported(rows,source){
 state={...initial(state.currency),rows,source}
 save()
 try{await checkCases()}catch(error){navigate('Overview');toast(error.message);return}
 navigate('Overview')
 toast(state.conflicts?.length?'Previously billed cases blocked':num(rows.length)+' conversations audited')
}
function zendeskDialog(update){
 const source=state.rows[0]?.source
 const mode=update?'update':'import'
 modal(update?'Check Zendesk for reopens':'Import from Zendesk',`<p>${update?'Read the latest audit for tickets on this paid invoice. Matching reopen events go to the review queue for your approval.':'Import a ticket, successful action, requester confirmation, and reopen history from a Zendesk test workspace.'}</p>
 ${!update||source?.mode==='example'?btn('zendesk-example:'+mode,update?'Replay example reopen':'Load Zendesk example','wide'):''}
 ${zendeskConnection.workspace?`<div class="box zendesk-fields">
 <p>Connected to ${esc(zendeskConnection.workspace)}.zendesk.com</p>
 <label>Action checkbox field ID<input id="zd-action" inputmode="numeric"></label>
 <label>Human handoff checkbox field ID<input id="zd-handoff" inputmode="numeric"></label>
 <label>Ticket IDs, up to five<input id="zd-tickets" value="${update?esc(state.rows.map(r=>r.source.ticket).join(', ')):''}" placeholder="2701, 2702"></label></div>
 ${btn('zendesk-read:'+mode,update?'Check ticket updates':'Read Zendesk tickets','primary wide')}`:
 zendeskConnection.available?`<div class="box zendesk-fields"><label>Zendesk subdomain<input id="zd-workspace" maxlength="62" value="${update&&source?.mode==='live'?esc(source.workspace):''}" placeholder="your-sandbox"></label></div>
 ${btn('zendesk-connect','Authorize on Zendesk','primary wide')}`:'<p>Connected imports become available when this deployment has an authorized Zendesk OAuth app.</p>'}`)
}
async function connectZendesk(){
 busy=true
 try{
  const {url}=await api({op:'zendesk_connect',workspace:$('#zd-workspace').value})
  save()
  location.assign(url)
 }catch(error){toast(error.message)}
 finally{busy=false}
}
async function readHelpdesk(update,example){
 busy=true
 try{
  if(!online)throw Error('Zendesk imports are available in the connected Stripe sandbox.')
  let payload={op:'zendesk_example',reopened:update}
  if(!example){
   payload={op:'zendesk_import',actionField:$('#zd-action').value,
    handoffField:$('#zd-handoff').value,ticketIds:$('#zd-tickets').value}
  }
  toast(example?'Loading Zendesk example…':'Reading Zendesk ticket audits…')
  const {rows}=await api(payload)
  if(update){
   const previous=state.inv.reviews?.length??0
   state.inv=await api({op:'source_reopen',token:state.token,rows:state.rows,sourceRows:rows,currency:state.currency,invoice:state.inv.id})
   save()
   navigate('Invoice')
   toast(state.inv.reviews.length>previous?'Reopened ticket added for review':'No new reopens for this invoice')
  }else await imported(rows,example?'Zendesk example':'Zendesk import')
 }catch(error){toast(error.message)}
 finally{busy=false}
}
document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-act]')
 if(!button)return
 const [act,id]=button.dataset.act.split(':')
 if(backgroundStatus)await backgroundStatus
 if(busy)return
 switch(act){
 case 'Overview':case 'Conversations':case 'Invoice':navigate(act);break
 case 'workspace':workspace();break
 case 'market':if(!state.inv){state.currency=id;state.token=null;save();drawer.close();render()}break
 case 'rules':case 'help':rules();break
 case 'verify':await verifyAudit();break
 case 'tamper':await verifyAudit(true);break
 case 'close':drawer.close();break
 case 'row':detail(id);break
 case 'edit':{
  if(state.inv)return
  const reply=$('#reply').value.trim()
  if(!reply)return toast('Add a customer reply first.')
  state.rows.find(r=>r.id===id).reply=reply;state.token=null;save();render();detail(id);toast('Audit updated · '+money(net)+' billable');break
 }
 case 'filter':filter=id;page=0;query='';render();$('.ledger').scrollIntoView({behavior:'smooth'});break
 case 'clear':query=filter='';page=0;render();break
 case 'prev':case 'next':page+=act==='prev'?-1:1;table();break
 case 'csv':csv();break
 case 'share-review':await shareReview(id);break
 case 'copy-review':{
  const field=$('#review-link')
  try{await navigator.clipboard.writeText(field.value);toast('Buyer link copied')}
  catch{field.select();toast('Buyer link selected for copying')}
  break
 }
 case 'statement':modal('Buyer statement',buyerStatement(a,state.inv,customer)+btn('statement-download','Download statement '+i('download'),'primary wide'));break
 case 'statement-download':exportData('buyer-statement.html',standaloneStatement(buyerStatement(a,state.inv,customer)),'text/html;charset=utf-8');break
 case 'json':exportData('record.json',JSON.stringify({customer,currency:state.currency,invoice:state.inv,rows:a.rows},null,2),'application/json');break
 case 'import':modal('Import conversations',`<p>Read Zendesk ticket audits or import synthetic test conversations from JSON. Use a stable case ID across billing runs.</p>
 <div class="box"><h4>${i('shield')} Test data only</h4><p>Up to 2,000 rows and 2 MB. The batch stays in this tab until you issue an invoice, when the server rechecks the evidence. Importing replaces this view.</p></div>
 ${btn('zendesk:import','Import from Zendesk '+i('arrow'),'primary wide')}${btn('sample','Download sample JSON '+i('download'),'wide')}${btn('choose','Choose JSON file '+i('upload'),'wide')}`);break
 case 'zendesk':zendeskDialog(id==='update');break
 case 'zendesk-example':await readHelpdesk(id==='update',true);break
 case 'zendesk-connect':await connectZendesk();break
 case 'zendesk-read':await readHelpdesk(id==='update',false);break
 case 'omit-billed':await imported(state.rows.filter(row=>!state.conflicts.includes(row.caseId)),state.source);break
 case 'sample':exportData('sample.json',JSON.stringify(sample().slice(-15),null,2),'application/json');break
 case 'choose':$('#file').click();break
 case 'new':newBatch();break
 case 'reset':state=initial(state.currency);save();navigate('Overview');break
 case 'confirm':modal('Reopen case #'+id,`<p>${esc(a.rows.find(r=>r.id===id)?.subject)}</p><div class="box">${pair('Current net',money(net))}${pair('Refund to original card',money(a.rate))}${pair('New net',money(net-a.rate))}</div><p>${state.inv.sim?'This reversal is simulated.':'This creates a Stripe sandbox credit note and refund, and subtracts one unit from the usage meter.'}</p>${btn('reopen:'+id,'Confirm refund '+i('retry'),'primary wide')}`);break
 case 'issue':case 'pay':case 'reopen':case 'status':await transact(act,id)
 }
})
document.addEventListener('input',e=>{
 if(e.target.id==='q'){query=e.target.value;page=0;table()}
 if(e.target.id==='filter'){filter=e.target.value;page=0;table()}
 if(e.target.id==='reply')$('#score').innerHTML=modelText(classify(e.target.value))
})
$('#file').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 try{
  if(file.size>2000000)throw Error('Please choose a file smaller than 2 MB.')
  const rows=normalize(JSON.parse(await file.text()))
  await imported(rows,rows[0]?.source?'Zendesk import':'Imported data')
 }catch(e){toast(e instanceof SyntaxError?'Invalid JSON. Use the sample template.':e.message)}
}
drawer.onclick=e=>{if(e.target===drawer&&e.clientX<drawer.getBoundingClientRect().left)drawer.close()}
render()
if(openDemo){
 entry.searchParams.delete('demo')
 history.replaceState(history.state,'',entry)
 if(state.source==='Sample data'){
  save()
  detail(demoCase)
 }
}
try{
 const res=await fetch('/api/billing')
 const capabilities=await res.json()
 online=capabilities.enabled===true
 zendeskConnection=capabilities.zendesk??zendeskConnection
}catch{online=false}
render()
if(entry.searchParams.has('zendesk')){
 const connection=entry.searchParams.get('zendesk')
 entry.searchParams.delete('zendesk')
 history.replaceState(history.state,'',entry)
 zendeskDialog(state.inv?.status==='paid'&&!!state.rows[0]?.source)
 if(connection==='retry')toast('Zendesk authorization failed. Try connecting again.')
}
function sync(){
 const inv=state.inv
 if(!busy&&online&&!drawer.open&&!document.hidden&&view==='Invoice'&&inv&&!inv.sim&&
  (state.reviewShared||inv.status==='open'||inv.metered!==counts.verified||!inv.settlement?.gross)){
  backgroundStatus=transact('status',null,true).finally(()=>{backgroundStatus=null})
 }
}
window.addEventListener('focus',sync)
drawer.addEventListener('close',sync)
setInterval(sync,12000)


function meterPanel(inv){
 const matches=inv.metered===counts.verified
 const retries=matches?[]:inv.credits.filter(credit=>credit.row&&credit.usageRecorded===false)
 return `<section class="meter">
 <h4>${i('shield')} Usage reconciliation</h4>
 ${pair('Proofline units',num(counts.verified))}${pair('Stripe meter',inv.metered==null?'Pending':num(inv.metered))}
 ${matches?pill('paid','Counts match'):pill('open','Awaiting reconciliation')}
 ${retries.map(credit=>btn('reopen:'+credit.row,'Retry usage for case #'+esc(credit.row),'wide')).join('')}
 ${btn('verify','Verify audit against Stripe '+i('arrow',15),'wide')}
 </section>`
}
async function verifyAudit(tamper=false){
 const rows=structuredClone(state.rows)
 if(tamper)rows[0].reply+='*'
 const auditData=audit(rows,state.currency)
 const text=JSON.stringify([auditData.currency,auditData.rate,auditData.rows])
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),v=>v.toString(16).padStart(2,'0')).join('')
 const match=hash===state.inv.hash
 modal('Audit integrity',`${match?pill('paid','Exact match'):pill('credited','Evidence changed')}
 <h3>${match?'The evidence matches the invoice.':'The evidence no longer matches.'}</h3>
 <p>${tamper?'One customer reply was changed in a temporary copy. Your saved data and payment are unchanged.':'The server stored a SHA-256 digest on the Stripe invoice at issuance. This browser independently recomputes it using the original batch, currency, unit price and decisions.'}</p>
 <div class="box"><h4>${i('lock')} Stripe invoice metadata</h4><code>${esc(state.inv.hash)}</code></div>
 <div class="box"><h4>${i('code')} ${tamper?'Edited copy':'Local evidence'}</h4><code>${hash}</code></div>
 <p>Credits are tracked separately. This check detects changes after issuance. It cannot prove that the original inputs were truthful.</p>
 ${tamper?btn('verify','Restore original evidence','wide primary'):btn('tamper','Test a changed reply','wide')}
 ${btn('close','Done','plain')}`)
}

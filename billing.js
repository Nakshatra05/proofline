import {createHmac,createHash,randomUUID,timingSafeEqual} from 'node:crypto'
import {audit,markets,rates,sample} from './public/audit.js'
import {validZendeskProof} from './zendesk.js'
const eventName='proofline_verified_v1'
const sessionLength=12*3600000
const sha=s=>createHash('sha256').update(s).digest('hex')
const reviewKey=row=>'pl_review_'+sha(row).slice(0,24)
const pendingReview=value=>value==='open'||value==='zendesk'
const invoiceId=/^in_[A-Za-z0-9]+$/
const demoCases=new Map(sample().map(row=>[row.id,row.caseId]))
export class Problem extends Error{
 constructor(message,status=400){super(message);this.status=status}
}
export function stripeClient(key){
 if(!key?.startsWith('sk_test_'))throw new Problem('Connect a Stripe sandbox to continue.',503)
 return async(path,fields,idempotency)=>{
  const headers={Authorization:'Bearer '+key,'Stripe-Version':'2025-06-30.basil'}
  if(fields)headers['Idempotency-Key']='pl1-'+idempotency
  const response=await fetch('https://api.stripe.com/v1/'+path,{
   method:fields?'POST':'GET',headers,body:fields?new URLSearchParams(fields):undefined,signal:AbortSignal.timeout(11000)
  })
  const obj=await response.json()
  if(!response.ok){
   const request=response.headers.get('request-id')
   console.error('Stripe',path.split('?')[0],response.status,obj.error?.code,obj.error?.param,request)
   if(obj.error?.code==='card_declined')throw new Problem('Card declined. No payment taken. Try another test card.',402)
   throw new Problem('Stripe could not complete '+path.split('/')[0]+'. '+(request?'Reference '+request:'Check the sandbox configuration.'),502)
  }
  if(obj.livemode)throw new Problem('Only sandbox objects are supported.',403)
  return obj
 }
}
export function service(key,call,now=Date.now,{ledger,workspace,requireLedger=false}={}){
 const sign=(value,scope='proofline-v1')=>createHmac('sha256',key).update(scope+':'+value).digest('hex')
 function start(){
  const id=randomUUID()+'.'+now()
  return id+'.'+sign(id)
 }
 function verify(token){
  const [id,time,mac,...rest]=String(token).split('.')
  if(rest.length||!id||!/^\d{13}$/.test(time)||!/^[a-f0-9]{64}$/.test(mac)||!timingSafeEqual(Buffer.from(sign(id+'.'+time)),Buffer.from(mac)))throw new Problem('Invalid session. Start a new batch.',403)
  if(now()-Number(time)>sessionLength)throw new Problem('Session expired. Start a new batch.',403)
  return id
 }
 async function meter(){
  const meters=await call('billing/meters?limit=100')
  const existing=meters.data.find(m=>m.event_name===eventName)
  return existing||call('billing/meters',{
   display_name:'Proofline · Verified resolutions',event_name:eventName,'default_aggregation[formula]':'sum',
   'customer_mapping[type]':'by_id','customer_mapping[event_payload_key]':'stripe_customer_id','value_settings[event_payload_key]':'value'
  },'meter-'+eventName)
 }
 async function record(customer,value,ref){
  const identifier=sha(ref).slice(0,32)
  await call('billing/meter_events',{event_name:eventName,identifier,'payload[stripe_customer_id]':customer,'payload[value]':value},'usage-'+identifier)
  return identifier
 }
 async function issuedCredits(invoice){
  if(!invoice.post_payment_credit_notes_amount)return []
  const {data}=await call('credit_notes?limit=100&invoice='+invoice.id)
  return data.filter(credit=>credit.status==='issued')
 }
 async function meterTotal(invoice){
  try{
   const start=Math.floor(invoice.created/60)*60
   const end=(Math.floor(now()/60000)+1)*60
   const path='billing/meters/'+invoice.metadata.meter+'/event_summaries'
   const summary=await call(path+'?customer='+invoice.customer+'&start_time='+start+'&end_time='+end)
   if(summary.data.length)return summary.data.reduce((sum,item)=>sum+Number(item.aggregated_value),0)
  }catch{ /* Stripe aggregates usage asynchronously. */ }
  return null
 }
 async function buyerReview(body){
  const [invoiceRef,row,expiry,mac,...rest]=String(body.review).split('.')
  const scope=[invoiceRef,row,expiry].join('.')
  if(rest.length||!invoiceId.test(invoiceRef)||!/^[A-Za-z0-9_-]{1,40}$/.test(row)||!/^\d{13}$/.test(expiry)||
    !/^[a-f0-9]{64}$/.test(mac)||!timingSafeEqual(Buffer.from(sign(scope,'proofline-buyer-v1')),Buffer.from(mac))){
   throw new Problem('This buyer review link is invalid.',403)
  }
  if(now()>Number(expiry))throw new Problem('This review link has expired. Ask the vendor for a new link.',403)
  let invoice=await call('invoices/'+invoiceRef)
  const {currency}=invoice
  if(invoice.status!=='paid'||!invoice.metadata?.proofline_run||!Object.hasOwn(rates,currency)||invoice.amount_paid!==invoice.total){
   throw new Problem('This invoice is unavailable for buyer review.',403)
  }
  const notes=await issuedCredits(invoice)
  const credit=notes.find(note=>note.metadata?.row_hash===sha(row))
  const request=reviewKey(row)
  if(body.op==='buyer_request'&&!credit&&!pendingReview(invoice.metadata[request])){
   const requestCount=Object.keys(invoice.metadata).filter(key=>key.startsWith('pl_review_')).length
   if(requestCount>=40)throw new Problem('This invoice has reached its buyer review limit.',409)
   invoice=await call('invoices/'+invoiceRef,{['metadata['+request+']']:'open'},'buyer-'+sha(invoiceRef+'.'+row))
  }
  const unitAmount=rates[currency]
  const creditedAmount=notes.reduce((sum,note)=>sum+note.amount,0)
  const corrected=notes.filter(note=>note.amount===unitAmount&&note.metadata?.row_hash).length
  return {
   row,currency,unitAmount,buyer:markets[currency].name,invoiceNumber:invoice.number,
   state:credit?'credited':pendingReview(invoice.metadata[request])?'requested':'ready',
   reviewOrigin:invoice.metadata[request]==='zendesk'?'zendesk':null,
   creditAmount:credit?.amount??0,paid:invoice.amount_paid,net:invoice.amount_paid-creditedAmount,
   remaining:invoice.total/unitAmount-corrected,metered:credit?await meterTotal(invoice):null
  }
 }
 async function run(body){
  if(body.op==='start')return {token:start()}
  if(body.op==='buyer_status'||body.op==='buyer_request')return buyerReview(body)
  if(!['issue','pay','reopen','status','review_link','check_cases','source_reopen'].includes(body.op))throw new Problem('Unknown action.')
  const id=verify(body.token)
  let a
  try{a=audit(body.rows,body.currency)}catch(e){throw new Problem(e.message)}
  const hash=sha(JSON.stringify([a.currency,a.rate,a.rows]))
  const ref=id+'-'+hash
  const source=a.rows.find(row=>row.source)?.source
  if(source&&a.rows.some(row=>row.source?.workspace!==source.workspace||row.source?.mode!==source.mode||!validZendeskProof(row,key))){
   throw new Problem('Zendesk evidence has changed or includes multiple workspaces. Import the tickets again.',403)
  }
  const demo=!source&&a.rows.length===demoCases.size&&a.rows.every(row=>demoCases.get(row.id)===row.caseId)
  const scope=source?.mode==='live'?'zendesk:'+source.workspace:'browser:'+workspace
  const cases=a.rows.filter(row=>row.status==='verified').map(row=>row.caseId)
  const track=!demo&&ledger
  const owner=sha(ref)
  if(body.op==='check_cases'){
   if(demo||!cases.length)return {cases:[]}
   if(!track)throw new Problem('The durable case ledger is unavailable. Try again before billing.',503)
   return {cases:await ledger.conflicts(scope,cases,owner)}
  }
  if(!a.total)throw new Problem('At least one verified resolution is required.')
  const post=(path,params,action)=>call(path,params,ref+'-'+action)
  let invoice
  if(body.op==='issue'){
   if(!demo&&requireLedger&&!track)throw new Problem('The durable case ledger is unavailable. Try again before billing.',503)
   const prior=track&&await ledger.reserve(scope,cases,owner)
   if(prior){
    invoice=await call('invoices/'+prior)
   }else{
   const m=await meter()
   const b=markets[a.currency]
   const customer=await post('customers',{name:b.name,email:'billing@proofline.example','metadata[proofline_run]':id,
    'address[country]':b.country,'address[city]':b.city,'address[line1]':b.line,'address[state]':b.state,
    'address[postal_code]':b.postal,'preferred_locales[0]':b.locale},'customer')
   const draft=await post('invoices',{
    customer:customer.id,currency:a.currency,collection_method:'send_invoice',days_until_due:14,auto_advance:false,
    'payment_settings[payment_method_types][0]':'card',pending_invoice_items_behavior:'exclude',
    description:a.counts.verified+' verified resolutions · '+(a.rows.length-a.counts.verified)+' excluded · Proofline',
    'metadata[proofline_run]':id,'metadata[audit_sha256]':hash,'metadata[meter]':m.id
   },'draft')
   await post('invoiceitems',{customer:customer.id,invoice:draft.id,currency:a.currency,unit_amount_decimal:a.rate,quantity:a.counts.verified,
    description:'Verified AI support resolution','metadata[audit_sha256]':hash},'line')
   await record(customer.id,a.counts.verified,ref)
   await post('invoices/'+draft.id+'/finalize',{auto_advance:false},'final')
   invoice=await call('invoices/'+draft.id)
   }
  }else{
   if(!invoiceId.test(body.invoice))throw new Problem('Invalid invoice.')
   invoice=await call('invoices/'+body.invoice)
  }
  if(invoice.metadata?.proofline_run!==id||invoice.metadata.audit_sha256!==hash||invoice.total!==a.total||invoice.currency!==a.currency)throw new Problem('Invoice does not match the signed session and usage.',403)
  if(body.op==='issue'&&track)await ledger.complete(scope,cases,owner,invoice.id)
  if(body.op==='review_link'){
   if(invoice.status!=='paid'||invoice.amount_paid!==a.total)throw new Problem('Pay the invoice before sharing a case for review.')
   if(!a.rows.some(row=>row.id===body.row&&row.status==='verified'))throw new Problem('Only verified resolutions can be shared.')
   const expiresAt=Number(body.token.split('.')[1])+sessionLength
   const scope=[invoice.id,body.row,expiresAt].join('.')
   return {review:scope+'.'+sign(scope,'proofline-buyer-v1'),expiresAt}
  }
  if(body.op==='pay'&&invoice.status==='open'){
   const method=await post('payment_methods/pm_card_visa/attach',{customer:invoice.customer},'attach')
   invoice=await post('invoices/'+invoice.id+'/pay',{payment_method:method.id},'pay')
  }
  let notes=await issuedCredits(invoice)
  if(body.op==='source_reopen'){
   if(!source||invoice.status!=='paid'||invoice.amount_paid!==a.total)throw new Problem('A paid Zendesk invoice is required.')
   let updates
   try{updates=audit(body.sourceRows,body.currency).rows}catch{throw new Problem('Import the latest Zendesk evidence again.')}
   if(updates.some(row=>row.source?.workspace!==source.workspace||row.source?.mode!==source.mode||!validZendeskProof(row,key))){
    throw new Problem('The update does not match the Zendesk workspace on this invoice.',403)
   }
   const candidates=updates.filter(update=>a.rows.some(row=>row.id===update.id&&row.status==='verified'&&
    update.source.reopenedAt&&row.source.confirmedAt&&update.source.reopenedAt>row.source.confirmedAt)&&
    !pendingReview(invoice.metadata[reviewKey(update.id)])&&!notes.some(note=>note.metadata?.row_hash===sha(update.id)))
   const requestCount=Object.keys(invoice.metadata).filter(name=>name.startsWith('pl_review_')).length
   if(requestCount+candidates.length>40)throw new Problem('This invoice has reached its review limit.',409)
   if(candidates.length){
    const fields=Object.fromEntries(candidates.map(row=>['metadata['+reviewKey(row.id)+']','zendesk']))
    invoice=await post('invoices/'+invoice.id,fields,'source-review-'+sha(JSON.stringify(fields)))
   }
  }
  if(body.op==='reopen'){
   if(invoice.status!=='paid'||invoice.amount_paid!==a.total)throw new Problem('Pay the invoice before reopening a case.')
   if(!a.rows.some(r=>r.id===body.row&&r.status==='verified'))throw new Problem('Only verified resolutions can be credited.')
   const rowKey=sha(body.row)
   let credit=notes.find(c=>c.metadata?.row_hash===rowKey)
   if(!credit){
    if(notes.length>=50)throw new Problem('Batch credit limit reached.')
    credit=await post('credit_notes',{invoice:invoice.id,reason:'order_change',memo:'Resolution reopened · '+rowKey.slice(0,10),
     'lines[0][type]':'invoice_line_item','lines[0][invoice_line_item]':invoice.lines.data[0].id,'lines[0][quantity]':1,
     refund_amount:a.rate,'metadata[row_hash]':rowKey},'credit-'+rowKey)
   }
   if(!credit.metadata?.proofline_meter_event){
    const adjustment=await record(invoice.customer,-1,ref+'-reverse-'+rowKey)
    await post('credit_notes/'+credit.id,{'metadata[proofline_meter_event]':adjustment},'credit-meter-'+rowKey)
   }
   invoice=await call('invoices/'+invoice.id)
   notes=await issuedCredits(invoice)
  }
  let settlement
  if(invoice.status==='paid'){
   try{
    const payments=await call('invoice_payments?invoice='+invoice.id+'&status=paid')
    const intent=payments.data.find(p=>p.payment?.payment_intent)?.payment.payment_intent
    if(intent){
     const pi=await call('payment_intents/'+intent+'?expand[]=latest_charge.balance_transaction&expand[]=latest_charge.refunds.data.balance_transaction')
     const charge=pi.latest_charge
     const compact=b=>b?.id?{id:b.id,amount:b.amount,fee:b.fee,net:b.net,currency:b.currency,fx:b.exchange_rate,status:b.status}:null
     settlement={intent,charge:charge.id,gross:compact(charge.balance_transaction),
      refunds:(charge.refunds?.data||[]).map(r=>({id:r.id,status:r.status,balance:compact(r.balance_transaction)}))}
    }
   }catch{ /* Payment is authoritative even if the asynchronous balance entry is pending. */ }
  }
  const metered=await meterTotal(invoice)
  const ids=new Map(a.rows.map(r=>[sha(r.id),r.id]))
  return {id:invoice.id,number:invoice.number,status:invoice.status,customer:invoice.customer,meter:invoice.metadata.meter,
   event:sha(ref).slice(0,32),hash,settlement,metered,amount:invoice.total,paid:invoice.amount_paid,url:invoice.hosted_invoice_url,pdf:invoice.invoice_pdf,
   reviews:a.rows.filter(r=>r.status==='verified'&&pendingReview(invoice.metadata[reviewKey(r.id)])).map(r=>r.id),
   sourceReviews:a.rows.filter(r=>r.status==='verified'&&invoice.metadata[reviewKey(r.id)]==='zendesk').map(r=>r.id),
   credits:notes.map(c=>({id:c.id,row:ids.get(c.metadata?.row_hash),amount:c.amount,refund:c.refunds?.[0]?.refund,
    pdf:c.pdf,usageRecorded:!!c.metadata?.proofline_meter_event}))}
 }
 return {run}
}

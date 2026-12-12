import {createHmac,createHash,randomUUID,timingSafeEqual} from 'node:crypto'
import {audit,markets} from './public/audit.js'
const eventName='proofline_verified_v1'
const sha=s=>createHash('sha256').update(s).digest('hex')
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
export function service(key,call,now=Date.now){
 const sign=value=>createHmac('sha256',key).update('proofline-v1:'+value).digest('hex')
 function start(){
  const id=randomUUID()+'.'+now()
  return id+'.'+sign(id)
 }
 function verify(token){
  const [id,time,mac,...rest]=String(token).split('.')
  if(rest.length||!id||!/^\d{13}$/.test(time)||!/^[a-f0-9]{64}$/.test(mac)||!timingSafeEqual(Buffer.from(sign(id+'.'+time)),Buffer.from(mac)))throw new Problem('Invalid session. Start a new batch.',403)
  if(now()-Number(time)>12*3600000)throw new Problem('Session expired. Start a new batch.',403)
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
 async function run(body){
  if(body.op==='start')return {token:start()}
  const id=verify(body.token)
  let a
  try{a=audit(body.rows,body.currency)}catch(e){throw new Problem(e.message)}
  if(!a.total)throw new Problem('At least one verified resolution is required.')
  const hash=sha(JSON.stringify([a.currency,a.rate,a.rows]))
  const ref=id+'-'+hash
  const post=(path,params,action)=>call(path,params,ref+'-'+action)
  let invoice
  if(body.op==='issue'){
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
  }else{
   if(!/^in_[A-Za-z0-9]+$/.test(body.invoice))throw new Problem('Invalid invoice.')
   invoice=await call('invoices/'+body.invoice)
  }
  if(invoice.metadata?.proofline_run!==id||invoice.metadata.audit_sha256!==hash||invoice.total!==a.total||invoice.currency!==a.currency)throw new Problem('Invoice does not match the signed session and usage.',403)
  if(body.op==='pay'&&invoice.status==='open'){
   const method=await post('payment_methods/pm_card_visa/attach',{customer:invoice.customer},'attach')
   invoice=await post('invoices/'+invoice.id+'/pay',{payment_method:method.id},'pay')
  }
  const credits=async()=> (await call('credit_notes?limit=100&invoice='+invoice.id)).data.filter(c=>c.status==='issued')
  let notes=invoice.post_payment_credit_notes_amount?await credits():[]
  if(body.op==='reopen'){
   if(invoice.status!=='paid'||invoice.amount_paid!==a.total)throw new Problem('Pay the invoice before reopening a case.')
   if(!a.rows.some(r=>r.id===body.row&&r.status==='verified'))throw new Problem('Only verified resolutions can be credited.')
   const rowKey=sha(body.row)
   const existing=notes.find(c=>c.metadata.row_hash===rowKey)
   if(!existing){
    if(notes.length>=50)throw new Problem('Batch credit limit reached.')
    await post('credit_notes',{invoice:invoice.id,reason:'order_change',memo:'Resolution reopened · '+rowKey.slice(0,10),
     'lines[0][type]':'invoice_line_item','lines[0][invoice_line_item]':invoice.lines.data[0].id,'lines[0][quantity]':1,
     refund_amount:a.rate,'metadata[row_hash]':rowKey},'credit-'+rowKey)
   }
   await record(invoice.customer,-1,ref+'-reverse-'+rowKey)
   notes=await credits()
  }
  if(!['issue','pay','reopen','status'].includes(body.op))throw new Problem('Unknown action.')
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
  let metered=null
  try{
   const start=Math.floor(invoice.created/60)*60
   const end=(Math.floor(now()/60000)+1)*60
   const summary=await call('billing/meters/'+invoice.metadata.meter+'/event_summaries?customer='+invoice.customer+'&start_time='+start+'&end_time='+end)
   if(summary.data.length)metered=summary.data.reduce((sum,s)=>sum+Number(s.aggregated_value),0)
  }catch{ /* The usage summary can lag a successful write. */ }
  const ids=new Map(a.rows.map(r=>[sha(r.id),r.id]))
  return {id:invoice.id,number:invoice.number,status:invoice.status,customer:invoice.customer,meter:invoice.metadata.meter,
   event:sha(ref).slice(0,32),hash,settlement,metered,amount:invoice.total,paid:invoice.amount_paid,url:invoice.hosted_invoice_url,pdf:invoice.invoice_pdf,
   credits:notes.map(c=>({id:c.id,row:ids.get(c.metadata.row_hash),amount:c.amount,refund:c.refunds?.[0]?.refund,pdf:c.pdf}))}
 }
 return {run}
}

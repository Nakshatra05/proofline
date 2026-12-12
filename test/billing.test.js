import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,audit,normalize,classify} from '../public/audit.js'
import {service,stripeClient} from '../billing.js'

const batch=sample()
test('fixture totals and international pricing in minor units',()=>{
 for(const [currency,value] of Object.entries({usd:122000,eur:112240,gbp:97600})){
  const a=audit(batch,currency)
  assert.equal(a.total,value)
  assert.deepEqual(a.counts,{verified:976,handoff:169,repeat:113,review:97})
  assert.equal(a.rows.find(row=>row.id==='8454')?.status,'verified')
 }
})
test('one charge per case even if a retry arrives first',()=>{
 const first={...batch.at(-1),id:'a'}, retry={...first,id:'b'}
 const a=audit([retry,first])
 assert.equal(a.counts.verified,1)
 assert.equal(a.rows[0].prior,'a')
 assert.equal(audit([{...first,success:false},retry]).total,125)
 assert.equal(audit([{...first,handoff:true}]).total,0)
})
test('ambiguous acknowledgements do not qualify',()=>{
 for(const reply of ['thanks but it failed','not fixed thanks','really?','okay','thanks','still broken','can’t log in']){
  assert.equal(classify(reply).positive,false,reply)
 }
 assert.equal(classify('thanks that worked').positive,true)
})
test('invalid uploads fail closed',()=>{
 const r=batch[1]
 for(const rows of [[],null,[r,r],[{...r,id:'a/b'}],[{...r,success:1}],[{...r,time:'invalid'}],Array(2001).fill(r)])assert.throws(()=>normalize(rows))
 assert.throws(()=>audit([r],'constructor'))
})
test('live keys cannot initiate requests',()=>{
 assert.throws(()=>stripeClient('sk_live_example'))
 assert.throws(()=>stripeClient(''))
})
function fixture({interruptUsage=false}={}){
 let time=1797058000000
 const notes=[],usage=[],cache=new Map()
 let invoice
 const calls=[]
 async function stripe(path,fields,key){
  if(key&&cache.has(key))return cache.get(key)
  calls.push({path,fields,key})
  let r
  if(path==='billing/meters?limit=100')r={data:[]}
  else if(path==='billing/meters')r={id:'mtr_one'}
  else if(path.includes('/event_summaries?'))r={data:[{aggregated_value:usage.reduce((a,b)=>a+b,0)}]}
  else if(path==='customers')r={id:'cus_123'}
  else if(path==='invoices')r=invoice={id:'in_123',customer:fields.customer,created:Math.floor(time/1000),currency:fields.currency,metadata:{meter:fields['metadata[meter]'],proofline_run:fields['metadata[proofline_run]'],audit_sha256:fields['metadata[audit_sha256]']},lines:{data:[{id:'il_123'}]}}
  else if(path==='invoiceitems'){invoice.total=fields.quantity*fields.unit_amount_decimal;r={id:'ii_1'}}
  else if(path==='billing/meter_events'){
   if(interruptUsage&&fields['payload[value]']===-1){
    interruptUsage=false
    throw Error('Meter write interrupted')
   }
   usage.push(fields['payload[value]']);r={}
  }
  else if(path==='invoices/in_123/finalize'){invoice.status='open';r=invoice}
  else if(path==='invoices/in_123'){
   for(const [field,value] of Object.entries(fields??{}))invoice.metadata[field.slice(9,-1)]=value
   r=invoice
  }
  else if(path==='payment_methods/pm_card_visa/attach')r={id:'pm_123'}
  else if(path==='invoices/in_123/pay'){invoice.status='paid';invoice.amount_paid=invoice.total;r=invoice}
  else if(path.startsWith('invoice_payments?'))r={data:[]}
  else if(path.startsWith('credit_notes?'))r={data:notes}
  else if(path==='credit_notes'){
   invoice.post_payment_credit_notes_amount=fields.refund_amount
   r={id:'cn_123',status:'issued',metadata:{row_hash:fields['metadata[row_hash]']},amount:fields.refund_amount,refunds:[{refund:'re_123'}]}
   notes.push(r)
  }else if(path==='credit_notes/cn_123'){
   notes[0].metadata.proofline_meter_event=fields['metadata[proofline_meter_event]']
   r=notes[0]
  }else throw Error(path)
  if(key)cache.set(key,r)
  return r
 }
 const {run}=service('test',stripe,()=>time)
 return {run,calls,notes,usage,expire:()=>time+=43200001}
}
async function input(f){
 const {token}=await f.run({op:'start'})
 return {rows:batch.slice(-6),currency:'usd',token,invoice:'in_123'}
}
test('issue, retry, pay, credit and reconcile without duplicate charges',async()=>{
 const f=fixture(),b=await input(f)
 const draft=await f.run({...b,op:'issue'})
 assert.equal(draft.metered,3)
 await f.run({...b,op:'issue'})
 await assert.rejects(f.run({...b,op:'reopen',row:'8454'}),/Pay the invoice/)
 const paid=await f.run({...b,op:'pay'})
 assert.equal(paid.paid,375)
 await f.run({...b,op:'pay'})
 await assert.rejects(f.run({...b,op:'reopen',row:'8453'}),/Only verified/)
 for(let i=0;i<2;i++){
  const result=await f.run({...b,op:'reopen',row:'8454'})
  assert.equal(result.metered,2)
  assert.equal(result.credits[0].refund,'re_123')
 }
 assert.equal(f.notes.length,1)
 assert.deepEqual(f.usage,[3,-1])
 assert.equal(f.calls.filter(c=>c.path.endsWith('/pay')).length,1)
 assert.ok(!JSON.stringify(f.calls).includes('Olivia Bennett'))
})
test('tampered evidence, wrong session, expiry and malformed invoice references rejected',async()=>{
 const f=fixture(),b=await input(f)
 await f.run({...b,op:'issue'})
 await assert.rejects(f.run({...b,op:'pay',token:b.token+'x'}),/Invalid session/)
 await assert.rejects(f.run({...await input(f),op:'pay'}),/does not match/)
 await assert.rejects(f.run({...b,op:'pay',invoice:'in_1/other'}),/Invalid invoice/)
 await assert.rejects(f.run({...b,op:'pay',currency:'eur'}),/does not match/)
 const rows=structuredClone(b.rows)
 rows[0].reply+='!'
 await assert.rejects(f.run({...b,op:'pay',rows}),/does not match/)
 f.expire()
 await assert.rejects(f.run({...b,op:'pay'}),/expired/)
})
test('a buyer can report one paid case and see the vendor credit without gaining refund access',async()=>{
 const f=fixture(),b=await input(f),row='8454'
 await f.run({...b,op:'issue'})
 await assert.rejects(f.run({...b,op:'review_link',row}),/Pay the invoice/)
 await f.run({...b,op:'pay'})
 await assert.rejects(f.run({...b,op:'review_link',row:'8453'}),/Only verified/)
 const {review}=await f.run({...b,op:'review_link',row})
 const buyer={review,op:'buyer_status'}
 const initial=await f.run(buyer)
 assert.equal(initial.state,'ready')
 assert.equal(initial.row,row)
 assert.equal(initial.unitAmount,125)
 assert.doesNotMatch(JSON.stringify(initial),/Olivia Bennett|I can log in again|cus_123|in_123|proofline_run/)
 await assert.rejects(f.run({...buyer,review:review.replace('.8454.','.8452.')}),/invalid/)
 await assert.rejects(f.run({...b,op:'reopen',row,token:review}),/Invalid session/)
 const requests=await Promise.all([f.run({...buyer,op:'buyer_request'}),f.run({...buyer,op:'buyer_request'})])
 assert.ok(requests.every(result=>result.state==='requested'))
 assert.equal(f.notes.length,0)
 assert.equal(f.calls.filter(call=>call.path==='invoices/in_123'&&call.fields).length,1)
 assert.deepEqual((await f.run({...b,op:'status'})).reviews,[row])
 await f.run({...b,op:'reopen',row})
 const credited=await f.run(buyer)
 assert.equal(credited.state,'credited')
 assert.equal(credited.creditAmount,125)
 assert.equal(credited.net,250)
 assert.equal(credited.metered,credited.remaining)
 assert.equal((await f.run({...buyer,op:'buyer_request'})).state,'credited')
 f.expire()
 await assert.rejects(f.run(buyer),/expired/)
})
test('an interrupted usage correction is retryable after the credit without issuing a second refund',async()=>{
 const f=fixture({interruptUsage:true}),b=await input(f),row='8454'
 await f.run({...b,op:'issue'})
 await f.run({...b,op:'pay'})
 await assert.rejects(f.run({...b,op:'reopen',row}),/interrupted/)
 const partial=await f.run({...b,op:'status'})
 assert.equal(partial.credits[0].usageRecorded,false)
 assert.equal(partial.metered,3)
 const complete=await f.run({...b,op:'reopen',row})
 assert.equal(complete.credits[0].usageRecorded,true)
 assert.equal(complete.metered,2)
 assert.equal(f.notes.length,1)
 assert.deepEqual(f.usage,[3,-1])
})

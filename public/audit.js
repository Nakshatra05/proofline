// Same inference and pricing code runs in the browser and again at the trust boundary.
const training = [
 ['thanks that worked','that fixed it thank you','perfect all sorted','resolved now thanks','yes it is working','got it thanks','it arrived thank you','great I can see it now','yes that solved my issue','thank you that did the trick','I can log in again thanks','confirmed this is correct','done all good','received it looks right','it works now','yes everything is fixed','perfect thanks'],
 ['still broken','no that did not work','it failed again','please help me','I am waiting','I need a human','nothing changed','wrong order','I cannot see it','it is not resolved','not working still','same issue again','where is my money','I need an agent please','no it is missing','not fixed yet','I still have a problem']
]
const words=s=>s.toLowerCase().match(/[a-z]+/g)||[]
const vocab=new Set()
const models=training.map(examples=>{
 const counts=new Map(), all=examples.flatMap(words)
 for(const w of all){vocab.add(w);counts.set(w,(counts.get(w)||0)+1)}
 return w=>Math.log(((counts.get(w)||0)+1)/(all.length+vocab.size))
})
export function classify(text){
 const known=words(text).filter(w=>vocab.has(w))
 const score=known.reduce((s,w)=>s+models[0](w)-models[1](w),0)
 const blocked=/\b(no|not|never|can['’]?t|isn['’]?t|didn['’]?t|don['’]?t|won['’]?t|still|but|broken|failed|wrong|missing|unresolved|however|except|yet|hasn['’]?t)\b|\?/i.test(text)
 return {positive:known.length>=2&&!blocked&&score>=1.1,blocked,score:Math.round(100/(1+Math.exp(-score)))}
}
export const rates={usd:125,eur:115,gbp:100}
export const markets={
 usd:{name:'Northstar Supply',market:'United States',country:'US',city:'San Francisco',line:'45 Market Street',postal:'94105',state:'CA',locale:'en-US'},
 gbp:{name:'Finch & Co',market:'United Kingdom',country:'GB',city:'London',line:'14 King Street',postal:'SW1Y 6QU',state:'London',locale:'en-GB'},
 eur:{name:'Linden Studio',market:'Germany',country:'DE',city:'Berlin',line:'Friedrichstraße 24',postal:'10969',state:'Berlin',locale:'de'}
}
export const labels={verified:'Verified',handoff:'Escalated',repeat:'Duplicate',review:'Unconfirmed',credited:'Credited'}
export const reasons={
 verified:'The operation succeeded and the customer confirmed the fix. This is the first verified outcome for the case.',
 handoff:'A human agent took over. The AI did not complete this case independently.',
 repeat:'A prior verified conversation already covers this case. A retry cannot generate a second charge.',
 review:'The operation failed or the customer did not clearly confirm a fix. No charge applies.',
 credited:'The case reopened after payment. A one-unit credit reverses the original charge.'
}
export function normalize(input){
 if(!Array.isArray(input)||input.length<1||input.length>2000)throw Error('Choose between 1 and 2,000 conversations.')
 const ids=new Set()
 return input.map((r,i)=>{
  const fail=()=>{throw Error('Check conversation '+(i+1)+'. Use unique IDs, ISO timestamps, text fields and true/false flags.')}
  if(!r||!['id','caseId','subject','name','time','reply','action'].every(k=>typeof r[k]==='string'&&r[k].trim()&&r[k].length<=240))fail()
  if(![r.id,r.caseId].every(x=>/^[A-Za-z0-9_-]{1,40}$/.test(x))||ids.has(r.id)||typeof r.success!=='boolean'||typeof r.handoff!=='boolean'||!/^(19|20)\d\d-\d\d-\d\dT.*Z$/.test(r.time)||!Number.isFinite(Date.parse(r.time)))fail()
  ids.add(r.id)
  const {id,caseId,subject,name,time,reply,action,success,handoff}=r
  const result={id,caseId,subject,name,time:new Date(time).toISOString(),reply,action,success,handoff}
  if(r.source){
   const {provider,mode,workspace,ticket,status,actionAt,confirmedAt,reopenedAt,proof}=r.source
   const validTime=value=>value===null||(typeof value==='string'&&/^\d{4}-\d\d-\d\dT.*Z$/.test(value)&&Number.isFinite(Date.parse(value)))
   if(provider!=='zendesk'||!['live','example'].includes(mode)||typeof workspace!=='string'||!/^[a-z0-9][a-z0-9-]{0,61}$/.test(workspace)||
    typeof ticket!=='string'||!/^[1-9]\d{0,15}$/.test(ticket)||caseId!=='ZD-'+ticket||
    !['new','open','pending','hold','solved','closed'].includes(status)||![actionAt,confirmedAt,reopenedAt].every(validTime)||
    typeof proof!=='string'||!/^[a-f0-9]{64}$/.test(proof))fail()
   result.source={provider,mode,workspace,ticket,status,actionAt,confirmedAt,reopenedAt,proof}
  }
  return result
 })
}
export function audit(input,currency='usd'){
 if(!Object.hasOwn(rates,currency))throw Error('Unsupported currency')
 const seen=new Map(), counts={verified:0,handoff:0,repeat:0,review:0}
 const rows=normalize(input).sort((a,b)=>a.time.localeCompare(b.time)||a.id.localeCompare(b.id)).map(r=>{
  const model=classify(r.reply), prior=seen.get(r.caseId)
  const sourceOpen=r.source&&(!['solved','closed'].includes(r.source.status)||r.source.reopenedAt)
  const status=r.handoff?'handoff':prior?'repeat':!r.success||!model.positive||sourceOpen?'review':'verified'
  if(status==='verified')seen.set(r.caseId,r.id)
  counts[status]++
  return {...r,model,prior,status}
 }).reverse()
 return {rows,counts,total:counts.verified*rates[currency],rate:rates[currency],currency}
}
const topics=[
 ['Reset two-factor authentication','Recovery link redeemed','I can log in again thanks'],
 ['Change shipping address','Delivery address updated','Perfect all sorted'],
 ['Refund for duplicate charge','Duplicate payment refunded','Got it thanks'],
 ['Upgrade workspace plan','Pro plan activated','Yes it is working'],
 ['Replace damaged item','Replacement shipment created','Perfect thanks'],
 ['Recover account access','Session restored','That fixed it thank you'],
 ['Cancel renewal','Auto-renewal disabled','Confirmed this is correct'],
 ['Update billing details','Billing profile updated','Great I can see it now'],
 ['Apply discount code','Cart discount applied','Thanks that worked'],
 ['Resend order receipt','Receipt delivered','Received it looks right'],
 ['Restore team access','Membership restored','It works now'],
 ['Track missing delivery','Tracking link delivered','Yes that solved my issue']
]
export function sample(){
 const first='Olivia James Amelia Noah Sofia Leo Ava Jack Mia Theo Aria Luca Emma Daniel Isla Ethan Chloe Henry Maya Sam Ines Alex Nora Ben Sienna Finn Lily Omar'.split(' ')
 const last='Bennett Chen Laurent Thompson Martinez Wilson Park Davis Rossi Walker Harris Mehta Lewis Reed Miller Kim Martin Silva Patel Woods Garcia Thomas Hall Singh'.split(' ')
 const volumes=[24,33,29,40,38,35,47,43,31,36,42,37,49,53,46,43,39,51,57,49,53,47,41,52,55,48,58,63,52,64]
 const data=[]
 let seed=109
 const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
 for(let d=0;d<30;d++){
  for(let j=0;j<volumes[d];j++){
   const n=data.length, id=String(7100+n), x=rnd(), end=d===29?volumes[d]-1-j:999
   const type=['ok','handoff','ok','repeat','review','ok'][end]||(x<.72?'ok':x<.84?'handoff':x<.93&&n?'repeat':'review')
   const t=end<6?end:Math.floor(rnd()*topics.length)
   const [subject,action,reply]=topics[t]
   const name=end<6?['Olivia Bennett','James Chen','Sofia Laurent','Olivia Bennett','Noah Davis','Mia Park'][end]:first[Math.floor(rnd()*first.length)]+' '+last[Math.floor(rnd()*last.length)]
   const prev=type==='repeat'?data.findLast(r=>r.success&&!r.handoff&&classify(r.reply).positive):null
   data.push({id,caseId:prev?.caseId||'CS-'+id,subject:prev?.subject||subject,name:prev?.name||name,
    time:new Date(Date.UTC(2026,10,13+d,8,Math.floor(j*(d===29?220:720)/volumes[d]))).toISOString(),
    action:prev?.action||action,reply:type==='handoff'?'I need a human please':type==='review'?'Thanks but it is still broken':prev?.reply||reply,
    success:type!=='handoff',handoff:type==='handoff'})
  }
 }
 return data
}

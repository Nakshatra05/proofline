// Illustrated replay of the December sandbox run. No network requests or new Stripe objects.
import {sample,audit} from './audit.js'
const data=audit(sample()),n=data.counts.verified
const usd=v=>'$'+(v/100).toLocaleString('en-US',{minimumFractionDigits:2})
const ink='#171619',paper='#fffcf4',lime='#bcf967',violet='#b29bff',white='#ffffff',coral='#ffbe8d'
const pages=[
 ['The problem','What counts as a fix?','An AI vendor in India bills a US retailer $1.25 per resolved case.','The retailer needs a way to check each charge.'],
 ['Evidence','Verify the outcome.','Case #8454 has a successful recovery action and a positive reply.','A lightweight text classifier checks the reply. The action must also succeed.'],
 ['Exclusions','Count each case once.','Human handoffs, duplicate cases and uncertain replies stay off the bill.','The buyer can inspect each decision in the conversation ledger.'],
 ['Stripe Billing','Meter the verified work.','Proofline reports a single batch to Stripe Billing and creates a USD invoice.','A fingerprint on the invoice ties it to the evidence used at billing time.'],
 ['Collection','Follow the payment.','The buyer pays in dollars. Stripe reports the seller’s balance in rupees.','These are sandbox figures from the test payment. No funds moved.'],
 ['Reopened case','Reverse a failed fix.','The buyer reopens #8454. The original $1.25 charge is credited.','One action issues a credit note, refunds the card and subtracts one unit.'],
 ['Reconciliation','Check both sides.','Stripe’s meter and Proofline now agree on 975 resolutions.','The original evidence stays intact. The credit has its own record.'],
 ['Proofline','Bill only for real fixes.','Try the same flow in the interactive Stripe sandbox.','proofline-billing.vercel.app/app']
]
export function drawFrame(c,seconds){
 const idx=Math.min(7,Math.floor(seconds/7.5)),u=seconds-idx*7.5
 const [tag,title,a,b]=pages[idx]
 const ease=x=>1-(1-Math.max(0,Math.min(1,x)))**3
 const font=typeof window==='undefined'?'"Segoe UI","Arial"':'DM, Arial'
 function text(t,x,y,s=30,w=700,color=ink,align='left',max=1300){
  c.fillStyle=color;c.font=(w>=700?700:400)+' '+s+'px '+font;c.textAlign=align;c.textBaseline='middle';c.fillText(String(t),x,y,max)
 }
 function box(x,y,w,h,color,shadow=false,r=18){
  const draw=(x,y,bg)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=bg;c.fill();c.strokeStyle=ink;c.lineWidth=3;c.stroke()}
  if(shadow)draw(x+6,y+7,ink)
  draw(x,y,color)
 }
 function line(x1,y1,x2,y2,w=3,color=ink){
  c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=color;c.lineWidth=w;c.stroke()
 }
 function label(x,y,value,bg,width=200){
  box(x,y,width,52,bg,false,10);text(value,x+width/2,y+26,23,800,ink,'center',width-20)
 }
 function entry(index,field,value,bg=white){
  const v=ease((u-.25-index*.57)*1.7)
  c.save();c.globalAlpha=v;c.translate(0,(1-v)*26)
  const y=241+index*91
  box(147,y,1146,74,bg,index===3,12)
  text(field,180,y+37,29,600);text(value,1259,y+37,31,800,ink,'right',570)
  c.restore()
 }
 c.save()
 c.fillStyle=paper;c.fillRect(0,0,1440,810)
 box(74,42,48,48,lime,false,10)
 line(84,66,95,77,6);line(94,77,113,55,6)
 text('Proofline',137,67,36,900)
 text('STRIPE SANDBOX   /   ANIMATED WALKTHROUGH',1364,68,19,750,ink,'right')
 line(0,120,1440,120)
 for(let j=0;j<8;j++){
  const x=75+j*163
  line(x,767,x+149,767,7,'#dbd7cf');line(x,767,x+149*ease(j<idx?1:j===idx?u/7.5:0),767,7,'#7153d2')
 }
 c.translate(40*(1-ease(u*2.7)),0)
 text(title,75,175,54,900,ink,'left',970)
 label(1044,149,'0'+(idx+1)+'  /  '+tag,violet,320)
 if(idx===0||idx===7){
  const cards=idx===0?[['Conversations','1,355',violet],['Verified','976',lime],['Excluded','379',white]]:[['Paid','$1,220.00',white],['Refunded','$1.25',violet],['Net billed','$1,218.75',lime]]
  cards.forEach(([k,v,bg],j)=>{
   const x=76+j*437,viz=ease((u-.3-j*.37)*1.4),y=270+(1-viz)*65+Math.sin(u*1.8+j)*4
   c.save();c.globalAlpha=viz
   box(x,y,405,266,bg,true)
   text(k,x+30,y+58,31,700)
   text(v,x+30,y+153,71,900,ink,'left',345)
   line(x+32,y+215,x+370,y+215,3)
   c.restore()
  })
 }else if(idx===1){
  entry(0,'Ticket #8454','Reset two-factor authentication',violet)
  entry(1,'Backend action','Recovery link redeemed')
  entry(2,'Customer reply','“I can log in again thanks”')
  entry(3,'Verified resolution','+ $1.25',lime)
 }else if(idx===2){
  entry(0,'Escalated to a human','169 cases',coral)
  entry(1,'Already resolved','113 duplicates',violet)
  entry(2,'Unconfirmed fix','97 cases')
  entry(3,'Excluded from buyer invoice',usd((data.rows.length-n)*data.rate),lime)
 }else if(idx===3){
  entry(0,'US contract','Northstar Supply',violet)
  entry(1,'Meter event',n+' verified resolutions')
  entry(2,'Price per resolution',usd(data.rate))
  entry(3,'Stripe invoice',usd(data.total),lime)
 }else if(idx===4){
  entry(0,'Test Visa payment',usd(data.total),lime)
  entry(1,'Stripe conversion','1 USD = 92.4085 INR')
  entry(2,'Fees','INR 8,380.97')
  entry(3,'Pending net balance impact','INR 104,357.40',violet)
 }else if(idx===5){
  entry(0,'Reopen #8454','Account access failed again',coral)
  entry(1,'Stripe credit note','1 resolution')
  entry(2,'Refund to original card','$1.25 USD')
  entry(3,'Stripe meter adjustment','−1 resolution',lime)
 }else{
  entry(0,'Stripe meter  /  Proofline audit','975  /  975',lime)
  entry(1,'Refund impact','− INR 115.51')
  entry(2,'Pending net balance impact','INR 104,241.89')
  entry(3,'Net billed to Northstar Supply',usd(data.total-data.rate),violet)
 }
 text(a,720,655,32,800,ink,'center',1310)
 text(b,720,705,26,550,'#494454','center',1270)
 c.restore()
}

import {service,stripeClient,Problem} from '../billing.js'
const limits=new Map()
export default async function handler(req,res){
 res.setHeader('Content-Type','application/json')
 res.setHeader('Cache-Control','no-store')
 const key=process.env.STRIPE_SECRET_KEY
 const enabled=key?.startsWith('sk_test_')||false
 try{
  if(req.method==='GET')return res.end(JSON.stringify({enabled}))
  if(req.method!=='POST'||req.headers['x-proofline']!=='1'||!/^application\/json\b/.test(req.headers['content-type'])||req.headers['sec-fetch-site']==='cross-site')throw new Problem('Invalid request',403)
  const ip=req.headers['x-real-ip']||req.socket?.remoteAddress
  const window=Math.floor(Date.now()/60000)
  if(limits.get('window')!==window){limits.clear();limits.set('window',window)}
  const count=(limits.get(ip)||0)+1
  limits.set(ip,count)
  if(count>60)throw new Problem('Slow down and retry in a minute.',429)
  let body=req.body
  if(!body){
   const chunks=[]
   for await(const part of req)chunks.push(part)
   body=JSON.parse(Buffer.concat(chunks).toString())
  }
  if(JSON.stringify(body).length>2500000)throw new Problem('Batch too large.',413)
  const result=await service(key,stripeClient(key)).run(body)
  res.end(JSON.stringify(result))
 }catch(e){
  res.statusCode=e.status||500
  res.end(JSON.stringify({error:e.status?e.message:'Could not confirm the operation. Retry to reconcile with Stripe.'}))
 }
}

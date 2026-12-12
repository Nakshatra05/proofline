import {service,stripeClient,Problem} from '../billing.js'
import {randomUUID} from 'node:crypto'
import {blobCaseLedger} from '../case-ledger.js'
import {importZendesk,zendeskExample} from '../zendesk.js'
import {authorizeZendesk,zendeskSession,zendeskSettings} from '../zendesk-oauth.js'
const limits=new Map()
function browserWorkspace(req,res){
 const cookie=String(req.headers.cookie??'').match(/(?:^|;\s*)pl_case_workspace=([a-f0-9-]{36})(?:;|$)/)?.[1]
 if(cookie)return cookie
 const id=randomUUID()
 const secure=process.env.VERCEL?'; Secure':''
 res.setHeader('Set-Cookie','pl_case_workspace='+id+'; Path=/; Max-Age=31536000; HttpOnly; SameSite=Strict'+secure)
 return id
}
export default async function handler(req,res){
 res.setHeader('Content-Type','application/json')
 res.setHeader('Cache-Control','no-store')
 const key=process.env.STRIPE_SECRET_KEY
 const enabled=key?.startsWith('sk_test_')||false
 try{
  if(req.method==='GET'){
   browserWorkspace(req,res)
   return res.end(JSON.stringify({enabled,caseLedger:!!process.env.BLOB_READ_WRITE_TOKEN,
    zendesk:{available:!!zendeskSettings(),workspace:zendeskSession(req,key)?.workspace??null}}))
  }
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
  const client=stripeClient(key)
  if(body.op==='zendesk_connect'){
   const connection=authorizeZendesk(body.workspace,zendeskSettings(),key)
   res.setHeader('Set-Cookie',connection.cookie)
   return res.end(JSON.stringify({url:connection.url}))
  }
  if(body.op==='zendesk_import'){
   const session=zendeskSession(req,key)
   if(!session)throw new Problem('Connect your Zendesk sandbox first.',403)
   return res.end(JSON.stringify({rows:await importZendesk(body,session,key)}))
  }
  if(body.op==='zendesk_example')return res.end(JSON.stringify({rows:zendeskExample(key,body.reopened===true)}))
  const token=process.env.BLOB_READ_WRITE_TOKEN
  const result=await service(key,client,Date.now,{
   requireLedger:true,workspace:browserWorkspace(req,res),ledger:token?blobCaseLedger(token):null
  }).run(body)
  res.end(JSON.stringify(result))
 }catch(e){
  res.statusCode=e.status||500
  res.end(JSON.stringify({error:e.status?e.message:'Could not confirm the operation. Retry to reconcile with Stripe.',cases:e.caseIds}))
 }
}

import { completeZendesk, zendeskSettings } from '../zendesk-oauth.js'

export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 if(req.method!=='GET')return res.writeHead(405).end()
 try{
  const key=process.env.STRIPE_SECRET_KEY
  if(!key?.startsWith('sk_test_'))throw Error('Sandbox is unavailable')
  res.setHeader('Set-Cookie',await completeZendesk(req,zendeskSettings(),key))
  return res.writeHead(303,{Location:'/app?zendesk=connected'}).end()
 }catch{
  return res.writeHead(303,{Location:'/app?zendesk=retry'}).end()
 }
}

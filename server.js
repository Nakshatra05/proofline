import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import handler from './api/billing.js'
import zendeskCallback from './api/zendesk-callback.js'
createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname
 if(path==='/api/billing')return handler(req,res)
 if(path==='/api/zendesk-callback')return zendeskCallback(req,res)
 const file=path==='/'?'/index.html':path==='/app'?'/app.html':path==='/review'?'/review.html':path
 const type={js:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml',json:'application/json',woff2:'font/woff2'}[file.split('.').pop()]
 if(type&&/^\/[a-z0-9-]+\.[a-z0-9]+$/.test(file)){
  try{
   const data=await readFile(new URL('./public'+file,import.meta.url))
   res.setHeader('Content-Type',type+'; charset=utf-8')
   return res.end(data)
  }catch{}
 }
 res.writeHead(404).end()
}).listen(Number(process.env.PORT||3025),'127.0.0.1')

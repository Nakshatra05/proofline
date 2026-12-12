import {icon} from './icons.js'
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon,el.classList.contains('symbol')?26:20))
const canvas=document.querySelector('canvas')
const ctx=canvas.getContext('2d')
const tau=Math.PI*2,ink='#161515',lime='#bdff58',purple='#ab91ff'
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let angle=.67,target=angle,tilt=.51,goal=.51,drag=null,over=false,visible=true,last=0,phase=0
const p=(x,y,z)=>[302+Math.cos(angle)*x-Math.sin(angle)*y,250+(Math.sin(angle)*x+Math.cos(angle)*y)*tilt-z*Math.sqrt(1-tilt*tilt)]
function shape(points,fill,stroke=ink,width=3,closed=true){
 ctx.beginPath()
 points.forEach(([x,y],n)=>n?ctx.lineTo(x,y):ctx.moveTo(x,y))
 if(closed)ctx.closePath()
 if(fill){ctx.fillStyle=fill;ctx.fill()}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
}
function poly(coords,color,stroke=ink,width=3,close=true){shape(coords.map(v=>p(...v)),color,stroke,width,close)}
function rect(x,y,w,h,r=0){
 const coords=[]
 for(const [u,v,a] of [[x+w-r,y+h-r,0],[x+r,y+h-r,1],[x+r,y+r,2],[x+w-r,y+r,3]]){
  for(let i=0;i<=(r?10:0);i++){
   const t=(a+i/10)*tau/4
   coords.push([u+r*Math.cos(t),v+r*Math.sin(t)])
  }
 }
 return coords
}
const circle=(x,y,r,n=56)=>Array.from({length:n},(_,j)=>[x+r*Math.cos(tau*j/n),y+r*Math.sin(tau*j/n)])
function surface(z,fn){
 ctx.save()
 const [x,y]=p(0,0,z)
 ctx.transform(Math.cos(angle),Math.sin(angle)*tilt,-Math.sin(angle),Math.cos(angle)*tilt,x,y)
 fn()
 ctx.restore()
}
function solid(coords,z,h,fill,side,edge=3){
 // Orthographic projection of the top and outward-facing walls of a convex extrusion.
 const bottom=coords.map(v=>[...v,z-h]),top=coords.map(v=>[...v,z])
 poly(bottom,side,ink,edge)
 const n=coords.length
 for(let j=0;j<n;j++){
  const k=(j+1)%n,[x,y]=coords[j],[u,v]=coords[k],nx=v-y,ny=x-u
  if(nx*Math.sin(angle)+ny*Math.cos(angle)<0)continue
  const shade=nx/Math.hypot(nx,ny)
  const color=typeof side==='function'?side(shade):side
  const quad=[bottom[j],bottom[k],top[k],top[j]]
  poly(quad,color,color,1)
  poly(quad.slice(0,2),null,ink,edge,false)
  const previous=coords[(j+n-1)%n]
  if((y-previous[1])*Math.sin(angle)-(x-previous[0])*Math.cos(angle)<=0)poly([bottom[j],top[j]],null,ink,edge,false)
  const next=coords[(j+2)%n]
  if((next[1]-v)*Math.sin(angle)-(next[0]-u)*Math.cos(angle)<=0)poly([bottom[k],top[k]],null,ink,edge,false)
 }
 poly(top,fill,ink,edge)
}
function star(x,y,size,color=ink,rot=0,n=4,inner=.28){
 const pts=Array.from({length:n*2},(_,j)=>{
  const t=rot+Math.PI*j/n,r=size*(j%2?inner:1)
  return [x+r*Math.cos(t),y+r*Math.sin(t)]
 })
 shape(pts,color,ink,2.8)
}
function stamp(x,y,t){
 ctx.save();ctx.translate(x,y);ctx.rotate(-.15+.07*Math.sin(t))
 star(3,6,51,ink,0,14,.84)
 star(0,0,51,lime,0,14,.84)
 shape([[-22,0],[-6,15],[23,-15]],null,ink,9,false)
 ctx.restore()
}
function receipt(z){
 if(Math.cos(angle)<.04)return
 const start=112
 const point=(x,v)=>[x,start+v,z-15-Math.max(0,v-24)*.42]
 const paper=[point(-67,0),point(67,0),point(67,24)]
 for(let j=0;j<=20;j++)paper.push(point(67-j*6.7,j%2?102:110))
 paper.push(point(-67,24))
 poly(paper,'#fffef6',ink,2.8)
 const [x,y]=p(...point(0,24)),k=.42*Math.sqrt(1-tilt*tilt)
 ctx.save()
 ctx.transform(Math.cos(angle),Math.sin(angle)*tilt,-Math.sin(angle),Math.cos(angle)*tilt+k,x,y)
 ctx.fillStyle=ink;ctx.font='900 33px DM, Arial';ctx.textAlign='center';ctx.fillText('$1.25',0,40)
 for(let j=0;j<32;j++){
  const w=[1.3,3,1,1.7][j%4]
  ctx.fillRect(j*3.15-49,51,w,13)
 }
 ctx.restore()
}
function layer(z,index){
 const style=[['#bcfa68',s=>'hsl(86 78% '+(56-13*s)+'%)'],['#fffdf4',s=>'hsl(42 18% '+(87-17*s)+'%)'],['#b49bff',s=>'hsl(257 76% '+(72-14*s)+'%)']][index]
 const h=index===0?40:28
 solid(rect(-139,-111,278,222,28),z-9,h-2,ink,ink)
 solid(rect(-139,-111,278,222,28),z,h,style[0],style[1],3.2)
 surface(z,()=>{
  shape(rect(-128,-100,256,200,22),null,'#161515',1.5)
  for(const x of [-111,111])for(const y of [-82,82]){
   shape(circle(x,y,4.4),'#fff',ink,1.9)
   shape([[x-2,y+2],[x+2,y-2]],null,ink,1.6,false)
  }
 })
 if(Math.sin(angle)>0){
  for(let j=0;j<10;j++){
   const y=-8+j*7
   poly([[139,y,z-6],[139,y+2.5,z-6],[139,y+2.5,z-h+6],[139,y,z-h+6]],ink,ink,1)
  }
  for(let j=0;j<3;j++){
   const y=-74+j*15
   poly(circle(y,z-h/2,4.7).map(([a,b])=>[139,a,b]),j===0?lime:'#fff',ink,1.7)
  }
 }
 if(Math.cos(angle)>0){
  if(index===0){
   poly([[-80,111,z-10],[80,111,z-10],[80,111,z-26],[-80,111,z-26]],ink)
   receipt(z)
  }else{
   for(let j=0;j<3;j++){
    const x=-98+j*16
    poly(circle(x,z-14,5).map(([a,b])=>[a,111,b]),[lime,'white',ink][j],ink,2)
   }
   poly([[39,111,z-11],[108,111,z-11],[108,111,z-16],[39,111,z-16]],ink,ink,1)
  }
 }
 if(index===2){
  const bubble=rect(-76,-66,152,118,32)
  bubble.splice(11,0,[1,52],[-36,78],[-36,52])
  solid(bubble,z+14,12,'white',ink,3.5)
  surface(z+14,()=>{for(const x of [-34,0,34])shape(circle(x,-7,10),ink,ink,2)})
 }else{
  solid(rect(-84,-64,168,128,25),z+8,8,index===1?lime:purple,ink,3)
  surface(z+8,()=>{
   shape([[-43,0],[-12,29],[42,-30]],null,ink,15,false)
  })
 }
}
function draw(t){
 ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,600,560)
 ctx.lineJoin='round';ctx.lineCap='round'
 const bob=Math.sin(t)*5,spread=Math.sin(t+.3)*5
 const z0=-112+bob,z1=5+bob+spread,z2=128+bob+2*spread
 ctx.save()
 ctx.translate(299,476);ctx.scale(1,.25)
 const shadow=ctx.createRadialGradient(0,0,10,0,0,214)
 shadow.addColorStop(0,'#32204644');shadow.addColorStop(1,'#35234800')
 ctx.fillStyle=shadow;ctx.fillRect(-230,-225,460,450);ctx.restore()
 star(79,134+bob,24,'#ffdc5c',.18)
 star(110,99+bob,10,ink,.12)
 star(506,402-bob,24,purple,-.12)
 star(541,379-bob,10,ink,.1)
 ctx.save();ctx.setLineDash([5,7])
 for(const x of [-107,107])for(const y of [-83,83])poly([[x,y,z0],[x,y,z2]],null,ink,1.8,false)
 ctx.restore()
 layer(z0,0);layer(z1,1);layer(z2,2)
 stamp(464,119-bob,t)
 ctx.save();ctx.translate(98,339+bob);ctx.rotate(-.25)
 for(let n=-1;n<=1;n++)shape([[-16,n*13],[-32,n*23]],null,ink,4,false)
 ctx.restore()
}
function animate(now){
 if(visible&&now-last>32){
  const dt=Math.min(60,now-last);last=now
  if(!reduced.matches)phase+=dt/960
  angle+=(target-angle)*.14
  tilt+=(goal-tilt)*.14
  draw(phase)
 }
 requestAnimationFrame(animate)
}
new IntersectionObserver(([entry])=>visible=entry.isIntersecting).observe(canvas)
function spin(){target+=tau}
document.querySelector('#spin').onclick=spin
canvas.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();target+=e.key==='ArrowRight'?.17:-.17}}
canvas.onpointerdown=e=>{drag={x:e.clientX,start:angle};canvas.setPointerCapture(e.pointerId)}
canvas.onpointermove=e=>{
 const r=canvas.getBoundingClientRect()
 if(drag)target=drag.start+(e.clientX-drag.x)*.012
 else if(!reduced.matches&&Math.abs(target-angle)<.25){
  target=.67+Math.round((angle-.67)/tau)*tau+((e.clientX-r.left)/r.width-.5)*.42
  goal=.51+((e.clientY-r.top)/r.height-.5)*.12
 }
}
canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;target=.67+Math.round((target-.67)/tau)*tau;goal=.51}
canvas.onpointerleave=()=>{if(!drag){goal=.51;target=.67+Math.round((target-.67)/tau)*tau}}
requestAnimationFrame(animate)

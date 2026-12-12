export function plot(el,rows,rate,money,date,credited){
 const days=new Map()
 for(const r of [...rows].reverse()){
  const d=r.time.slice(0,10)
  if(!days.has(d))days.set(d,{date:d,all:0,net:0})
  const point=days.get(d)
  point.all+=rate
  if(r.status==='verified'&&!credited.has(r.id))point.net+=rate
 }
 const points=[...days.values()]
 const draw=()=>{
  const w=el.clientWidth,h=el.clientHeight
  if(!w||!h)return
  const left=48, right=w-19,bottom=h-28
  const peak=Math.max(...points.map(p=>p.all))/100
  const step=[1,2,4,5,10,15,20,25,30,40,50,100,150,200,250,500,750,1000].find(n=>4*n>=peak)||1000
  const max=step*400
  const x=i=>points.length===1?(left+right)/2:left+(right-left)*i/(points.length-1)
  const y=v=>bottom-(bottom-10)*v/max
  function path(key){
   let d='M'+x(0)+' '+y(points[0][key])
   for(let i=1;i<points.length;i++){
    const a=x(i-1),b=x(i),k=(b-a)*.4
    d+=' C'+(a+k)+' '+y(points[i-1][key])+' '+(b-k)+' '+y(points[i][key])+' '+b+' '+y(points[i][key])
   }
   return d
  }
  const end=points.length-1,ticks=Math.min(w<460?4:7,points.length)
  el.innerHTML=`<svg width="100%" height="100%" aria-label="Daily billable revenue compared with all conversations at contract rate" role="img">
   <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#9662ff" stop-opacity=".24"/><stop offset="100%" stop-color="#9662ff" stop-opacity=".015"/></linearGradient></defs>
   ${Array.from({length:5},(_,i)=>`<path d="M${left} ${y(i*step*100)} H${right}" stroke="#e5e8f0" stroke-dasharray="${i?'3 4':'0'}"/><text x="0" y="${y(i*step*100)+4}">${money(i*step*100).replace('.00','')}</text>`).join('')}
   ${Array.from({length:ticks},(_,i)=>Math.round(i*end/Math.max(1,ticks-1))).map(i=>`<text x="${x(i)}" text-anchor="middle" y="${h-4}">${date(points[i].date)}</text>`).join('')}
   <path d="${path('net')} L${x(end)} ${bottom} L${x(0)} ${bottom} Z" fill="url(#fade)"/>
   <path d="${path('all')}" fill="none" stroke="#9692a1" stroke-width="2" stroke-dasharray="5 5"/>
   <path d="${path('net')}" fill="none" stroke="#643bd2" stroke-width="2.8" stroke-linecap="round"/>
   <circle cx="${x(end)}" cy="${y(points[end].net)}" r="5" stroke="white" stroke-width="2" fill="#643bd2"/>
   <g id="cursor" visibility="hidden"><path d="M0 5 V${bottom}" stroke="#8690a9" stroke-dasharray="3 3"/><circle r="5" stroke="white" stroke-width="2" fill="#643bd2"/></g>
   </svg><div id="tip" hidden></div>`
  const tip=el.querySelector('#tip'),cursor=el.querySelector('#cursor')
  el.onpointermove=e=>{
   const i=Math.min(end,Math.max(0,Math.round((e.clientX-el.getBoundingClientRect().left-left)*end/(right-left))))
   const p=points[i]
   cursor.setAttribute('visibility','visible')
   cursor.setAttribute('transform','translate('+x(i)+',0)')
   cursor.querySelector('circle').setAttribute('cy',y(p.net))
   tip.hidden=false
   tip.style.left=Math.min(w-164,Math.max(0,x(i)+(x(i)>w/2?-166:12)))+'px'
   tip.innerHTML=`<strong>${date(p.date)}</strong><div>Billable <b>${money(p.net)}</b></div><div>All activity <b>${money(p.all)}</b></div>`
  }
  el.onpointerleave=()=>{tip.hidden=true;cursor.setAttribute('visibility','hidden')}
 }
 const obs=new ResizeObserver(draw)
 obs.observe(el)
 draw()
 return ()=>obs.disconnect()
}
export const colors={verified:'#9270ed',handoff:'#bafa63',repeat:'#ffae6f',review:'#c2c9d9',credited:'#e98099'}
export function ring(counts,total){
 let start=0
 return `<div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true">${Object.entries(counts).map(([key,n])=>{
  const portion=n/total*100
  const offset=start
  start+=portion
  return `<circle cx="60" cy="60" r="51" fill="none" stroke="${colors[key]}" stroke-width="14" pathLength="100" stroke-dasharray="${Math.max(0,portion-(n===total?0:Math.min(.7,portion*.1)))} 100" stroke-dashoffset="-${offset}" transform="rotate(-90 60 60)"/>`
 }).join('')}</svg><div><strong>${(counts.verified*100/total).toFixed(1)}%</strong><span>Billable</span></div></div>`
}

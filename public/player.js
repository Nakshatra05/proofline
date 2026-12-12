import {drawFrame} from './tour.js'
const dialog=document.querySelector('#tour')
const play=dialog.querySelector('#pause'),range=dialog.querySelector('input'),timer=dialog.querySelector('span')
const ctx=dialog.querySelector('canvas').getContext('2d')
let current=0,start=0,handle,playing=false
function paint(){
 drawFrame(ctx,current)
 range.value=current
 timer.textContent=current>=60?'1:00':'0:'+String(Math.floor(current)).padStart(2,'0')
}
function tick(now){
 if(!playing)return
 current=Math.min(60,Math.max(0,(now-start)/1000))
 paint()
 if(current===60)stop()
 else handle=requestAnimationFrame(tick)
}
function stop(){
 playing=false
 cancelAnimationFrame(handle)
 play.textContent=current>=60?'Replay':'Play'
}
function run(){
 if(current>=60)current=0
 play.textContent='Pause'
 start=performance.now()-current*1000
 playing=true
 handle=requestAnimationFrame(tick)
}
document.querySelector('#watch').onclick=()=>{
 dialog.showModal()
 current=0
 paint()
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)stop()
 else run()
}
dialog.onclose=stop
dialog.querySelector('#close').onclick=()=>dialog.close()
range.oninput=()=>{
 current=Number(range.value)
 start=performance.now()-current*1000
 paint()
 if(current===60)stop()
}
play.onclick=()=>playing?stop():run()

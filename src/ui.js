import { Engine, EVENTS } from './engine.js';
import { FACTORS, DT, WORLD, mean, clamp } from './model.js';
import { status, WEIGHTS } from './stability.js';
const $=id=>document.getElementById(id);
let engine=new Engine(42), selected=engine.universes[0].id, running=false, accumulator=0,lastFrame=performance.now(),lastRender=0;
const colors = {Stable:'#56e3d1',Warning:'#f3b85b',Unstable:'#ff9770',Critical:'#ff7379','Collapse risk':'#b79aff'};
const color=u=>colors[status(u.stability)];
const fmt=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):'—';
const getSelected=()=>engine.universes.find(u=>u.id===selected);
const canvas=$('map'), m=canvas.getContext('2d'), hist=$('history'),h=hist.getContext('2d');
const mapScale=canvas.width/WORLD.width;
const point=u=>({x:canvas.width/2+u.position.x*mapScale,y:canvas.height/2+u.position.y*mapScale,r:u.radius*mapScale});
function drawMap(){
  const w=canvas.width, ht=canvas.height;
  m.clearRect(0,0,w,ht);m.fillStyle='#071522';m.fillRect(0,0,w,ht);
  m.strokeStyle='#183149';m.lineWidth=1;
  for(let x=w/2%50;x<w;x+=50){m.beginPath();m.moveTo(x,0);m.lineTo(x,ht);m.stroke();}
  for(let y=ht/2%50;y<ht;y+=50){m.beginPath();m.moveTo(0,y);m.lineTo(w,y);m.stroke();}
  m.setLineDash([7,8]);m.strokeStyle='#324e66';m.beginPath();m.moveTo(w/2,0);m.lineTo(w/2,ht);m.moveTo(0,ht/2);m.lineTo(w,ht/2);m.stroke();m.setLineDash([]);
  // Pair lines reflect proximity / coupling, not collision prediction.
  for(const l of engine.links){
    if(l.coupling<.04)continue;
    const a=point(engine.universes.find(u=>u.id===l.a)),b=point(engine.universes.find(u=>u.id===l.b));
    m.strokeStyle=l.interference>15?'#ff9770':'#63a5c4';m.globalAlpha=.14+.6*l.coupling;m.lineWidth=1+4*l.coupling;
    m.setLineDash([7,8]);m.beginPath();m.moveTo(a.x,a.y);m.lineTo(b.x,b.y);m.stroke();m.setLineDash([]);m.globalAlpha=1;
  }
  for(const u of engine.universes){
    const {x,y,r}=point(u), c=color(u), active=u.id===selected;
    const grad=m.createRadialGradient(x-r*.25,y-r*.25,0,x,y,r);
    grad.addColorStop(0,c+'44');grad.addColorStop(1,c+'0b');
    m.fillStyle=grad;m.beginPath();m.arc(x,y,r,0,Math.PI*2);m.fill();
    m.strokeStyle=c;m.lineWidth=active?4:2.2;m.setLineDash(u.boundaryIntegrity<55?[10,6]:[]);m.stroke();m.setLineDash([]);
    m.strokeStyle=c+'45';m.lineWidth=1.3;m.beginPath();m.arc(x,y,r+8,0,Math.PI*2);m.stroke();
    if(active){m.strokeStyle='#d4fff9';m.lineWidth=1.5;m.setLineDash([5,7]);m.beginPath();m.arc(x,y,r+15,0,Math.PI*2);m.stroke();m.setLineDash([]);}
    m.textAlign='center';m.fillStyle='#e5edf6';m.font='600 17px system-ui';m.fillText(u.name,x,y-9);
    m.fillStyle=c;m.font='700 23px system-ui';m.fillText(fmt(u.stability,0)+'%',x,y+18);
    m.fillStyle='#adc2d5';m.font='12px system-ui';m.fillText(u.id,x,y+r+29);
    // Vector for motion, if significant.
    const vx=u.velocity.x*12,vy=u.velocity.y*12;if(Math.hypot(vx,vy)>2){m.strokeStyle=c;m.lineWidth=1.5;m.beginPath();m.moveTo(x,y);m.lineTo(x+vx,y+vy);m.stroke();}
  }
}
function drawHistory(u){
  const W=hist.width,H=hist.height, L=42,R=10,T=10,B=25,pw=W-L-R,ph=H-T-B;
  h.clearRect(0,0,W,H); h.fillStyle='#91a7bd';h.font='15px system-ui';h.textAlign='right';
  for(let i=0;i<=4;i++){const y=T+ph*i/4;h.fillText(String(100-i*25),L-6,y+5);h.strokeStyle='#253a4e';h.lineWidth=1;h.beginPath();h.moveTo(L,y);h.lineTo(W-R,y);h.stroke();}
  const series=u.stabilityHistory, start=Math.max(0,engine.time-60),end=Math.max(start+10,engine.time);
  h.textAlign='left';h.fillText(fmt(start,0)+'s',L,H-4);h.textAlign='right';h.fillText(fmt(end,0)+'s',W-R,H-4);
  if(series.length<2){h.fillStyle=color(u);h.beginPath();h.arc(L,T+(100-u.stability)*ph/100,4,0,Math.PI*2);h.fill();return;}
  h.strokeStyle=color(u);h.lineWidth=3;h.beginPath();
  series.filter(p=>p.time>=start).forEach((p,i)=>{const x=L+(p.time-start)/(end-start)*pw,y=T+(100-p.value)*ph/100;i?h.lineTo(x,y):h.moveTo(x,y);});h.stroke();
}
function makeFactorCards(){
  $('factorGrid').innerHTML=FACTORS.map(g=>'<article class="factor-card"><h3>'+g.label+' <span>'+Math.round(WEIGHTS[g.key]*100)+'% USI weight</span></h3>'+g.items.map(([key,label,unit,desc])=>'<div class="factor"><div class="factor-top"><span>'+label+'</span><strong id="f_'+key+'">—</strong></div><p>'+desc+'</p></div>').join('')+'</article>').join('');
  $('categories').innerHTML=FACTORS.map(g=>'<div class="category-row"><span>'+g.label+'</span><strong id="c_'+g.key+'">—</strong><div class="track"><i id="b_'+g.key+'"></i></div></div>').join('');
  $('eventType').innerHTML=EVENTS.map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('');
  $('universeList').innerHTML=engine.universes.map(u=>'<button class="universe-button" data-id="'+u.id+'"><span>'+u.name+'<span class="id">'+u.id+'</span></span><strong id="list_'+u.id+'">—</strong></button>').join('');
  for(const b of $('universeList').querySelectorAll('button')) b.addEventListener('click',()=>{selected=b.dataset.id;render();});
  eventHint();
}
function factorValue(u,key){
  const v=u[key];if(typeof v==='object') return '('+[v.x,v.y,v.z].map(x=>fmt(x,2)).join(', ')+')';
  if(key==='selfHealingCapacity')return fmt(v*100,0);
  return fmt(v,['dimensionalFrequency','temporalRecoveryRate','expansionRate','energyLeakage','stabilityTrend'].includes(key)?3:1);
}
function eventHint(){$('eventHint').textContent=EVENTS.find(e=>e[0]===$('eventType').value)?.[2]||'';}
function render(){
  const u=getSelected(),c=color(u);
  $('runStatus').textContent=running?'SIMULATION RUNNING':'SIMULATION PAUSED';$('play').textContent=running?'Ⅱ Pause':'▶ Play';$('step').disabled=running;
  $('count').textContent=engine.universes.length;$('meanStability').textContent=fmt(mean(engine.universes.map(x=>x.stability)))+'%';
  $('alerts').textContent=engine.universes.filter(x=>x.stability<80).length;
  $('simTime').textContent=fmt(engine.time,2)+' s';
  $('selectedProfile').textContent=u.name+' · '+u.id+' · '+u.profile;
  $('stateBadge').textContent=status(u.stability);$('stateBadge').style.color=c;
  $('selectedScore').textContent=fmt(u.stability);$('selectedScore').style.color=c;
  $('gaugeValue').textContent=fmt(u.stability,0);$('gaugeValue').style.color=c;$('gauge').style.background='conic-gradient('+c+' '+u.stability+'%,#233b50 '+u.stability+'%)';
  $('trend').textContent=(u.stabilityTrend>=0?'+':'')+fmt(u.stabilityTrend,2)+' pts/s · recent trend';
  $('factorsSubtitle').textContent=u.name+' · 6 categories · 5 variables per category';
  for(const g of FACTORS){
    const v=u.categories[g.key];$('c_'+g.key).textContent=fmt(v,0)+'%';$('b_'+g.key).style.width=v+'%';$('b_'+g.key).style.background=color({stability:v});
    for(const [key,,unit] of g.items)$('f_'+key).innerHTML=factorValue(u,key)+' <small>'+unit+'</small>';
  }
  for(const b of $('universeList').querySelectorAll('button')){const p=engine.universes.find(x=>x.id===b.dataset.id);b.classList.toggle('active',p.id===selected);b.setAttribute('aria-pressed',p.id===selected);const el=$('list_'+p.id);el.textContent=fmt(p.stability,0)+'%';el.style.color=color(p);}
  $('eventLog').innerHTML=engine.events.length?engine.events.slice(0,6).map(e=>'<div>'+fmt(e.time,2)+'s · '+e.id+' · '+e.label+'</div>').join(''):'<div class="empty">No disturbances injected.</div>';
  $('pairs').innerHTML=[...engine.links].sort((a,b)=>b.interference-a.interference).map(l=>'<tr><td>'+l.a+' ↔ '+l.b+'</td><td>'+fmt(l.distance)+'</td><td>'+fmt(l.gap)+'</td><td>'+fmt(l.resonance)+'</td><td>'+fmt(l.proximity)+'</td><td style="color:'+(l.interference>15?'#ff9770':'#91a7bd')+'">'+fmt(l.interference)+'</td></tr>').join('');
  drawMap();drawHistory(u);
}
canvas.addEventListener('click',e=>{
  const rect=canvas.getBoundingClientRect(),x=(e.clientX-rect.left)*canvas.width/rect.width,y=(e.clientY-rect.top)*canvas.height/rect.height;
  const u=[...engine.universes].reverse().find(u=>{const p=point(u);return Math.hypot(x-p.x,y-p.y)<=p.r+12});
  if(u){selected=u.id;render();}
});
$('play').addEventListener('click',()=>{running=!running;accumulator=0;lastFrame=performance.now();render();});
$('step').addEventListener('click',()=>{engine.step();render();});
$('reset').addEventListener('click',()=>{const seed=Number($('seed').value);const valid=Number.isInteger(seed)&&seed>=0&&seed<=4294967295?seed:42;$('seed').value=valid;engine.reset(valid);running=false;accumulator=0;render();});
$('speed').addEventListener('change',()=>{accumulator=0;});
$('eventType').addEventListener('change',eventHint);
$('inject').addEventListener('click',()=>{engine.inject(selected,$('eventType').value);render();});
$('export').addEventListener('click',()=>{
  const cols=FACTORS.flatMap(g=>g.items.map(i=>i[0]));
  const quote=x=>'"'+String(x).replaceAll('"','""')+'"';
  const rows=[['time_s','universe_id','name','stability','status',...cols],...engine.universes.map(u=>[engine.time,u.id,u.name,u.stability,status(u.stability),...cols.map(k=>typeof u[k]==='object'?JSON.stringify(u[k]):k==='selfHealingCapacity'?u[k]*100:u[k])])];
  const blob=new Blob([rows.map(r=>r.map(quote).join(',')).join('\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob), a=document.createElement('a');a.href=url;a.download='nexus-phase1-snapshot-'+engine.time.toFixed(2)+'s.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);
});
function frame(now){
  const dt=Math.min(.25,(now-lastFrame)/1000);lastFrame=now;
  if(running){accumulator+=dt*Number($('speed').value);while(accumulator>=DT){engine.step();accumulator-=DT;}if(now-lastRender>150){render();lastRender=now;}}
  requestAnimationFrame(frame);
}
makeFactorCards();render();requestAnimationFrame(frame);

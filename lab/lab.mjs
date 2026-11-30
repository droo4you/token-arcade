import {LEVELS,NOTES} from './levels.mjs';
import {STEP,create,update,falling,surfaceY,hazardX,levelAction} from './physics.mjs';
import {renderer} from './draw.mjs';

const $=id=>document.getElementById(id);
const btn=(label,fn,cls='')=>{const n=document.createElement('button');n.type='button';n.className=cls;n.textContent=label;n.onclick=fn;return n};
const node=(tag,text,cls='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n};
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const draw=renderer($('world'),reduce);
let s,index=0,last=0,bank=0,phase='menu',proofId='',proofUntil=0,seen=0, raf=0,courses=[];
const best={};
for(let i=0;i<10;i++){try{const t=+localStorage.getItem('rrlab-best-'+i);if(t>0)best[i]=t}catch{}}
const format=t=>t.toFixed(1)+'s';
const toggles={left:false,right:false,jump:false,action:false};
const trigger={jump:false,action:false};const heldKeys=new Set();const touch=new Map();
function keys(){
  toggles.left=heldKeys.has('a')||heldKeys.has('arrowleft')||[...touch.values()].includes('left');
  toggles.right=heldKeys.has('d')||heldKeys.has('arrowright')||[...touch.values()].includes('right');
  toggles.jump=heldKeys.has(' ')||heldKeys.has('arrowup')||heldKeys.has('w')||[...touch.values()].includes('jump');
  toggles.action=heldKeys.has('shift')||heldKeys.has('x')||[...touch.values()].includes('action');
  for(const k of Object.keys(toggles))$(k).dataset.down=toggles[k]?'1':'0';
}
function resetInput(){heldKeys.clear();touch.clear();keys();trigger.jump=trigger.action=false;}
for(const k of Object.keys(toggles)){
  const b=$(k);
  b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);touch.set(e.pointerId,k);keys();if(k in trigger)trigger[k]=true});
  const lift=e=>{touch.delete(e.pointerId);keys()};
  for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,lift);
  b.addEventListener('contextmenu',e=>e.preventDefault());
}
const tracked=['a','d','arrowleft','arrowright',' ','arrowup','w','shift','x'];
addEventListener('keydown',e=>{
  if(phase!=='game')return;
  const k=e.key.toLowerCase();
  if(tracked.includes(k)){
    e.preventDefault();heldKeys.add(k);keys();
    if(!e.repeat&&[' ','arrowup','w'].includes(k))trigger.jump=true;
    if(!e.repeat&&['shift','x'].includes(k))trigger.action=true;
  } else if(k==='r'){begin(index,false);}
  else if(k==='escape'){showMenu();}
});
addEventListener('keyup',e=>{heldKeys.delete(e.key.toLowerCase());keys();});
addEventListener('blur',resetInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden){resetInput();last=0;bank=0}});
function screen(where){
  phase=where;for(const id of ['menu','game','finish'])$(id).hidden=id!==where;
  scrollTo(0,0);resetInput();if(where!=='game')cancelAnimationFrame(raf);
}
function setRoute(i){const url=new URL(location.href);if(i==null)url.searchParams.delete('run');else url.searchParams.set('run',String(i+1));history.replaceState({},'',url);}
function showMenu(){screen('menu');setRoute(null);courses.forEach(({record,i})=>{record.textContent=best[i]?'BEST '+format(best[i]):LEVELS[i].place;record.classList.toggle('done',!!best[i]);});}
function begin(i,url=true){
  index=i;s=create(LEVELS[i],i);proofId='';proofUntil=0;seen=0;bank=0;last=0;cancelAnimationFrame(raf);
  screen('game');draw.reset();$('number').textContent='LEVEL 1 LAB  /  '+String(i+1).padStart(2,'0')+' OF 10';
  $('level').textContent=s.level.name;$('mechanic').textContent=s.level.skill;
  $('tip').textContent=matchMedia('(pointer: coarse)').matches?'Hold ▶ to run · tap Jump again in the air':'A/D to run · Space twice to double jump · Shift for action';
  $('action').textContent=levelAction(i);$('action').hidden=['GLIDE','KICK','BOUNCE'].includes(levelAction(i));
  $('skillHint').hidden=false;$('proof').hidden=true;if(url)setRoute(i);raf=requestAnimationFrame(loop);
}
function showFinish(){
  const t=s.t;if(!best[index]||t<best[index]){best[index]=t;try{localStorage.setItem('rrlab-best-'+index,String(t))}catch{}}
  screen('finish');$('finishTime').textContent='ROUTE '+String(index+1).padStart(2,'0')+' SAVED  /  '+format(t)+(s.falls?'  /  '+s.falls+' retries':'  /  clean run');
  $('finishName').textContent=s.level.name;
  $('recap').replaceChildren();
  const found=[...new Set(s.level.platforms.map(p=>p.note).filter(Boolean))];
  for(const id of found){const n=NOTES[id];const p=node('article','','recap');p.append(node('p',n[2],'kicker'),node('b',n[0]),node('p',n[1]));$('recap').append(p)}
  $('next').textContent='Next: '+LEVELS[(index+1)%10].name;
}
function loop(now){
  if(phase!=='game')return;
  const dt=last?Math.min((now-last)/1000,.065):0;last=now;bank+=dt;
  while(bank>=STEP){
    update(s,{axis:Number(toggles.right)-Number(toggles.left),jump:trigger.jump,held:toggles.jump,action:trigger.action,actionHeld:toggles.action},STEP);
    trigger.jump=false;trigger.action=false;bank-=STEP;
  }
  if(s.notes.size>seen){
    seen=s.notes.size;proofId=[...s.notes].at(-1);proofUntil=s.t+4.2;
    const n=NOTES[proofId];$('proofKind').textContent=n[2];$('proofName').textContent=n[0];$('proofText').textContent=n[1];
  }
  const lastPlatform=s.level.platforms.at(-1);
  $('progress').style.transform='scaleX('+Math.max(0,Math.min(1,(s.x-2.5)/(lastPlatform.a-1.4)))+')';
  const brief=s.t<2.3&&!proofId;
  if($('skillHint').hidden===brief)$('skillHint').hidden=!brief;
  const show=proofId&&s.t<proofUntil&&s.ground!==null;
  if($('proof').hidden===!!show)$('proof').hidden=!show;
  draw.frame(s,dt);
  if(s.done){showFinish();return;}
  raf=requestAnimationFrame(loop);
}
LEVELS.forEach((c,i)=>{
  const b=btn('',()=>begin(i),'course'),record=node('small',best[i]?'BEST '+format(best[i]):c.place,best[i]?'done':'');
  b.style.setProperty('--course',c.palette[0]);b.append(node('span','RUN '+String(i+1).padStart(2,'0'),'kicker'),node('b',c.name),record,node('small',c.description));$('routes').append(b);courses.push({record,i});
});
$('startPick').onclick=()=>begin(0);$('back').onclick=$('finishBack').onclick=showMenu;
$('retry').onclick=$('again').onclick=()=>begin(index,false);$('next').onclick=()=>begin((index+1)%10);
const query=+(new URLSearchParams(location.search).get('run')||0);if(Number.isInteger(query)&&query>=1&&query<=10)begin(query-1,false);

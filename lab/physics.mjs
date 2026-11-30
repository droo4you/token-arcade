export const STEP=1/120;
const approach=(a,b,n)=>Math.abs(a-b)<=n?b:a+Math.sign(b-a)*n;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const levelAction=i=>['STOMP','DASH','GLIDE','BOUNCE','KICK','SLIDE','HOOK','BRAKE','DASH','GLIDE'][i];
export const surfaceY=(p,t)=>p.y+(p.amp||0)*Math.sin(t*(p.rate||0)+(p.phase||0));
export function create(level,index) {
  return {level,index, x:2.5,y:0,vx:0,vy:0,t:0,ground:0,dir:1,air:1,coyote:.105,jumpBuffer:0,dash:0,ready:true,slide:false,hook:0,falls:0,checkpoint:0,started:false,done:false,notes:new Set(),tripped:new Map(),pulse:0,fx:'',swarmCD:0};
}
export const falling=(s,j)=>s.tripped.has(j) && s.t>=s.tripped.get(j);
const hookAt=s=>s.level.platforms.find(p=>p.hook)?.hook;
export const hazardX=(p,t)=>(p.a+p.b)/2+Math.sin(t*3+p.a)*((p.b-p.a)/2-.7);
export function resetFromFall(s) {
  const p=s.level.platforms[s.checkpoint];
  s.falls++;s.x=p.a+Math.min(1.25,(p.b-p.a)/2);s.y=surfaceY(p,s.t);
  Object.assign(s,{vx:0,vy:0,ground:s.checkpoint,air:1,coyote:.1,jumpBuffer:0,dash:0,ready:true,hook:0,slide:false,fx:'retry',pulse:.5});
  s.tripped.clear();
}
export function update(s,input,dt=STEP) {
  if(s.done)return;
  const {axis=0,jump=false,held=false,action=false,actionHeld=false}=input;
  if(!s.started && !(axis||jump||action)) return;
  s.started=true;
  const oldTime=s.t;s.t+=dt;
  const pp=s.level.platforms, skill=levelAction(s.index);
  s.pulse=Math.max(0,s.pulse-dt);s.swarmCD=Math.max(0,s.swarmCD-dt);
  if(axis) s.dir=Math.sign(axis);
  if(jump)s.jumpBuffer=.115;
  else s.jumpBuffer=Math.max(0,s.jumpBuffer-dt);
  if(s.ground!==null && falling(s,s.ground)) {s.ground=null;s.coyote=0;}
  let under=pp[s.ground], ground=!!under;
  s.coyote=ground?.105:Math.max(0,s.coyote-dt);
  s.slide=ground&&skill==='SLIDE'&&actionHeld&&Math.abs(s.vx)>1;
  if(action&&skill==='DASH'&&s.ready){s.ready=false;s.dash=.25;s.vx=s.dir*17.5; s.vy=ground?2:Math.max(0,s.vy)*.25;s.ground=null;ground=false;s.fx='dash';s.pulse=.28;}
  if(action&&skill==='STOMP'&&!ground){s.vy=-21;s.fx='stomp';s.pulse=.28;}
  const anchor=hookAt(s);
  if(action&&skill==='HOOK'&&anchor!=null&&Math.abs(s.x-anchor)<5&&s.y>-.5&&!s.hook&&s.ready){
    s.hook=.45;s.ready=false;s.ground=null;ground=false;s.vy=10.4;s.vx=12;s.fx='hook';s.pulse=.55;
  }
  const wall=pp.find(p=>p.kind==='wall' && s.y>p.y-4.7 && s.y<p.y+.05 &&
    (Math.abs(s.x-p.a)<.52 || Math.abs(s.x-p.b)<.52));
  if(s.jumpBuffer>0){
    let did=false;
    if(s.hook){s.hook=0;s.vy=11.8;s.vx=12.5;s.air=1;s.fx='hook';s.pulse=.32;did=true;}
    else if(ground||s.coyote>0){s.vy=11.6;s.air=1;did=true;}
    else if(skill==='KICK'&&wall){s.vy=12.9;s.air=1;s.vx=s.x>wall.a?7:-7;s.fx='wall';s.pulse=.34;did=true;}
    else if(s.air){s.vy=10.6;s.air--;did=true;}
    if(did){s.ground=null;s.coyote=0;s.jumpBuffer=0;ground=false;}
  }
  const belt=ground&&under.kind==='belt'?3:0;
  const max=s.slide?12.1:9.7;
  const target=(skill==='BRAKE'&&actionHeld?axis*2:axis*max)+belt;
  if(s.hook){s.hook=Math.max(0,s.hook-dt);s.vx=13;s.vy=Math.max(s.vy,3);}
  else if(s.dash){s.dash=Math.max(0,s.dash-dt);s.vx=s.dir*17.5; s.vy=Math.max(-1,s.vy);}
  else s.vx=approach(s.vx,target,(ground?(axis?48:57):(axis?31:15))*dt);
  const prevX=s.x, prevY=s.y;
  let nx=Math.max(.25,s.x+s.vx*dt);
  for (const p of pp) {
    if(p.kind==='wall'&&s.y>p.y-4.8&&s.y<p.y-.015){
      if(s.x<=p.a && nx>p.a-.13){nx=p.a-.13;s.vx=0;s.vy=Math.max(s.vy,-2);}
      if(s.x>=p.b && nx<p.b+.13){nx=p.b+.13;s.vx=0;s.vy=Math.max(s.vy,-2);}
    }
    if(p.kind==='awning'&&!s.slide&&s.y<p.y+1.2&&s.y>p.y-.4){
      const left=p.a+1.75,right=p.b-1.5;
      if(s.x<=left && nx>left-.18){nx=left-.18;s.vx=0;}
      if(s.x>=right && nx<right+.18){nx=right+.18;s.vx=0;}
    }
  }
  s.x=nx;
  if(ground&&nx>=under.a-.12&&nx<=under.b+.12){s.y=surfaceY(under,s.t);}
  else {
    s.ground=null;
    const glide=held&&s.air===0&&s.vy<0&&(skill==='GLIDE'||s.index===2);
    s.vy-=27.5*(glide?.23:1)*dt;if(glide)s.vy=Math.max(-3.2,s.vy);
    const ny=s.y+s.vy*dt;
    let surface=-1,yHit=-Infinity;
    if(s.vy<=0) pp.forEach((p,j)=>{
      const y=surfaceY(p,s.t), before=surfaceY(p,oldTime);
      if(!falling(s,j)&&nx>=p.a-.13&&nx<=p.b+.13&&prevY>=before-.18&&ny<=y+.045&&y>yHit){surface=j;yHit=y;}
    });
    if(surface>=0){
      s.ground=surface;s.y=yHit;s.vy=0;s.air=1;s.ready=true;s.dash=0;s.hook=0;
      const p=pp[surface];
      if((p.kind==='crumble'||p.kind==='ghost')&&!s.tripped.has(surface))s.tripped.set(surface,s.t+(p.kind==='ghost'?.14:.69));
      if(p.kind==='spring'){s.vy=20.3;s.ground=null;s.coyote=0;s.fx='bounce';s.pulse=.45;}
      else if(p.note&&!s.notes.has(p.note)){s.notes.add(p.note); s.checkpoint=surface;s.fx='story';s.pulse=.8;}
      else if(s.fx==='stomp'){s.fx='impact';s.pulse=.4;}
    } else s.y=ny;
  }
  under=pp[s.ground];
  if(under?.kind==='swarm'&&!s.swarmCD&&!s.dash&&Math.abs(s.x-hazardX(under,s.t))<.57){
    s.swarmCD=.8;s.ground=null;s.vy=6.5;s.vx=-4;s.fx='hit';s.pulse=.45;
  }
  if(under?.kind==='shutter'){
    const mid=(under.a+under.b)/2;
    if((prevX-mid)*(s.x-mid)<=0&&Math.cos(s.t*4.7)>.17&&s.y<under.y+.5){s.x=mid-.22;s.vx=-2;s.fx='hit';s.pulse=.23;}
  }
  if(under?.kind==='exit' && s.x>=under.a+1.1) s.done=true;
  if(s.y<-8)resetFromFall(s);
}

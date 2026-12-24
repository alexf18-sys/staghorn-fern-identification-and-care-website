/* Builds staghorn ferns out of numbers: every species in the guide gets its own shape from FERN.KIND.
   One unit is one foot. +z points out of the board towards the viewer, +y is up. */
(function(){
if(!window.THREE)return;
const V=THREE.Vector3,TAU=Math.PI*2;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* ---------- shape of each species ----------
   fronds: up/out/hang counts; len, w (widest part), forks (times it splits), first (where the first split sits, 0-1),
   spread (fork angle), droop (gravity), sp (where the spores sit); shield: type, r radius, h height above centre, lobes, cut depth, flare */
const KIND={
 bifurcatum:{up:5,out:6,hang:6,len:2.15,w:.3,forks:3,first:.46,spread:.4,droop:1.15,sp:'tips',fuzz:.35,gloss:.25,a:'#2f6b2c',b:'#86ad4a',shield:{t:'lobed',r:.78,h:1.15,lobes:7,cut:.2,flare:.35},pups:3},
 veitchii:{up:15,out:7,hang:1,len:1.45,w:.19,forks:2,first:.55,spread:.3,droop:.16,sp:'tips',fuzz:1,gloss:0,a:'#5f8a6c',b:'#b9cfb4',shield:{t:'lobed',r:.62,h:1.2,lobes:9,cut:.5,flare:.3},pups:2},
 hillii:{up:10,out:8,hang:3,len:1.5,w:.42,forks:2,first:.66,spread:.36,droop:.34,sp:'tips',fuzz:.05,gloss:.7,a:'#1d5a22',b:'#5e9a35',shield:{t:'round',r:.8,h:.8,lobes:5,cut:.05,flare:.1},pups:2},
 willinckii:{up:2,out:4,hang:14,len:3.3,w:.27,forks:4,first:.42,spread:.26,droop:2.4,sp:'tips',fuzz:.8,gloss:.05,a:'#4f8258',b:'#a5c39a',shield:{t:'lobed',r:.8,h:1.75,lobes:9,cut:.55,flare:.45},pups:2},
 stemaria:{up:0,out:3,hang:7,len:2.5,w:.85,forks:2,first:.5,spread:.5,droop:1.9,sp:'two',fuzz:.45,gloss:.15,a:'#3a6f34',b:'#8fb052',shield:{t:'tall',r:.85,h:1.6,lobes:4,cut:.06,flare:.5},pups:1},
 elephantotis:{up:0,out:2,hang:5,len:2.3,w:1.9,forks:0,first:1,spread:0,droop:1.7,sp:'patch',fuzz:.35,gloss:.2,a:'#4f8a35',b:'#b4cc66',shield:{t:'tall',r:.9,h:1.9,lobes:3,cut:.05,flare:.6},pups:1},
 ellisii:{up:4,out:6,hang:3,len:1.05,w:.36,forks:1,first:.74,spread:.34,droop:.7,sp:'tips',fuzz:.03,gloss:.8,a:'#3f8a26',b:'#9ccb48',shield:{t:'round',r:.55,h:.6,lobes:3,cut:.03,flare:.05},pups:2},
 madagascariense:{up:3,out:5,hang:4,len:.95,w:.42,forks:2,first:.5,spread:.45,droop:.9,sp:'tips',fuzz:.05,gloss:.65,a:'#2f7a2a',b:'#7fb842',shield:{t:'waffle',r:.6,h:.62,lobes:3,cut:.02,flare:0},pups:2},
 quadridichotomum:{up:3,out:4,hang:7,len:1.4,w:.32,forks:4,first:.4,spread:.36,droop:1.3,sp:'fork2',fuzz:.35,gloss:.2,a:'#357a33',b:'#8cb850',shield:{t:'tall',r:.6,h:1.25,lobes:4,cut:.08,flare:.4},pups:0},
 andinum:{up:0,out:2,hang:12,len:4.6,w:.36,forks:4,first:.45,spread:.24,droop:3.2,sp:'fork2',fuzz:.85,gloss:.05,a:'#5d8b72',b:'#b3cbb4',shield:{t:'lobed',r:.95,h:2.1,lobes:9,cut:.5,flare:.6},pups:1},
 alcicorne:{up:9,out:8,hang:2,len:1.6,w:.26,forks:2,first:.6,spread:.4,droop:.4,sp:'tips',fuzz:.05,gloss:.6,a:'#3c7f2a',b:'#96bd4a',shield:{t:'round',r:.62,h:.72,lobes:4,cut:.06,flare:.08},pups:3},
 coronarium:{up:0,out:2,hang:12,len:5.8,w:.52,forks:5,first:.25,spread:.24,droop:4,sp:'disc',fuzz:.05,gloss:.55,a:'#2f7030',b:'#83ad48',shield:{t:'lobed',r:1,h:2.6,lobes:8,cut:.6,flare:.6},pups:1},
 ridleyi:{up:12,out:6,hang:0,len:1.7,w:.24,forks:4,first:.38,spread:.4,droop:.2,sp:'disc',fuzz:.3,gloss:.35,a:'#3d7f3a',b:'#a0c45a',shield:{t:'ball',r:.75,h:.8,lobes:0,cut:0,flare:0},pups:0},
 wallichii:{up:0,out:3,hang:6,len:2.9,w:.95,forks:3,first:.42,spread:.5,droop:2,sp:'fork',fuzz:.45,gloss:.15,a:'#3f7a30',b:'#a4c052',shield:{t:'lobed',r:1.05,h:2.1,lobes:7,cut:.3,flare:.7},pups:0},
 holttumii:{up:0,out:2,hang:7,len:3.9,w:.95,forks:4,first:.32,spread:.42,droop:2.6,sp:'two',fuzz:.4,gloss:.2,a:'#3a7534',b:'#8fb254',shield:{t:'lobed',r:1.3,h:2.7,lobes:8,cut:.42,flare:.8},pups:0},
 superbum:{up:0,out:2,hang:9,len:4.8,w:.75,forks:5,first:.24,spread:.34,droop:3,sp:'fork',fuzz:.4,gloss:.2,a:'#3a7536',b:'#93b85a',shield:{t:'lobed',r:1.35,h:3,lobes:11,cut:.52,flare:.9},pups:0},
 grande:{up:0,out:2,hang:9,len:4.8,w:.85,forks:5,first:.26,spread:.38,droop:3,sp:'two',fuzz:.35,gloss:.25,a:'#397a33',b:'#9abf58',shield:{t:'lobed',r:1.4,h:3.2,lobes:9,cut:.58,flare:1},pups:0},
 wandae:{up:0,out:2,hang:8,len:5.2,w:.95,forks:4,first:.28,spread:.36,droop:3,sp:'two',fuzz:.3,gloss:.25,a:'#36722f',b:'#8ab04e',shield:{t:'frill',r:1.75,h:4,lobes:9,cut:.5,flare:1.1},pups:0}
};

/* ---------- geometry collector ---------- */
function Buf(){this.p=[];this.n=[];this.a=[];this.b=[];this.c=[];this.r=[];this.i=[];this.v=0}
Buf.prototype.vert=function(p,n,a,base,c,r){this.p.push(p.x,p.y,p.z);this.n.push(n.x,n.y,n.z);this.a.push(...a);this.b.push(base.x,base.y,base.z);this.c.push(c.x,c.y,c.z);this.r.push(...r);return this.v++};
Buf.prototype.geo=function(){const g=new THREE.BufferGeometry(),f=(k,d,n)=>g.setAttribute(k,new THREE.Float32BufferAttribute(d,n));f('position',this.p,3);f('normal',this.n,3);f('aA',this.a,4);f('aBase',this.b,3);f('aC',this.c,3);f('aR',this.r,3);g.setIndex(this.i);g.computeBoundingSphere();return g};

/* ---------- one antler frond: a ribbon that keeps splitting in two ---------- */
function frond(buf,o,R){
 const K=o.k,kind=o.kind,total=o.len,r3=[R()*TAU,o.delay,total],base=o.base.clone();
 const down=new V(0,-1,0),q=new THREE.Quaternion();
 const segLen=d=>{const f=kind.first;if(!kind.forks)return total;if(!d)return total*f;const k=.82;let s=0;for(let i=0;i<kind.forks;i++)s+=k**i;return total*(1-f)*k**(d-1)/s};
 function seg(P,T,S,w0,d,L0,row0,turn){
  const last=d>=o.forks,len=segLen(d)*lerp(.86,1.14,R())*(last?1.12:1),n=Math.max(4,Math.round((kind.forks?(d?5:9):26)*o.res*(last&&d?1.7:1))),ds=len/n;
  P=P.clone();T=T.clone();S=S.clone();let rows=[],wan=(R()-.5)*.5,flare=last?0:lerp(.34,.6,R())*(d?1:1.15),w=w0,start=buf.v;
  const narrow=d?.8:1;
  for(let i=0;i<=n;i++){
   const t=i/n,L=clamp((L0+len*t)/(total*1.04));
   let ww;
   if(!d&&kind.forks)ww=w0*lerp(.12,1,smooth(.02,1,t))*(1+flare*smooth(.5,1,t));
   else if(!d)ww=w0*Math.pow(Math.sin(clamp(t*.86+.08)*Math.PI*.62),1.25)*(t>.86?Math.sqrt(clamp(1-((t-.86)/.142)**2*.75)):1);
   else{ww=w0*lerp(1,narrow,smooth(0,.3,Math.sqrt(t)))*(1+flare*smooth(.45,1,t));if(last)ww=w0*lerp(1,narrow*.92,Math.sqrt(clamp(t*3)))*Math.sqrt(clamp(1-Math.pow(clamp((t-.35)/.65),2.1)))+.004}
   w=ww;
   const N=new V().crossVectors(S,T).normalize(),row=[],cup=o.cup*(1-.5*t);
   for(let j=0;j<=K;j++){
    const u=j/K*2-1;let p,nn;
    if(row0&&i===0){const s=row0(u);p=s.p;nn=s.n}
    else{const wav=Math.sin(L*22+u*2.4+r3[0])*o.ruf*u*u*ww+(kind.forks?0:Math.sin(u*13+r3[0])*.028*L*(1+L));
     p=P.clone().addScaledVector(S,u*ww/2).addScaledVector(N,(u*u-.3)*ww*cup+wav);
     nn=N.clone().addScaledVector(S,-u*cup*3.2-wav/ww*3).normalize()}
    const tipness=last?t:0;let sp=0;const m=1-smooth(.72,.98,Math.abs(u));
    if(kind.sp==='tips')sp=last?1:d===o.forks-1?smooth(.5,.62,t):0;
    else if(kind.sp==='fork')sp=m*(d===0?smooth(.66,.84,t):d===1?1-smooth(.12,.3,t):0);
    else if(kind.sp==='fork2')sp=m*(d===1?smooth(.45,.7,t):d===2?1-smooth(.15,.42,t):0);
    else if(kind.sp==='two')sp=m*(d===1?smooth(.25,.42,t):d===2?1-smooth(.08,.24,t):0);
    else if(kind.sp==='patch')sp=(1-smooth(.7,.9,Math.abs(u)))*smooth(.52,.62,t)*(1-smooth(.9,.97,t));
    row.push({i:buf.vert(p,nn,[L,u,tipness,sp],base,P,r3),p,n:nn});
   }
   rows.push(row);
   if(i<n){
    const t2=(i+1)/n;
    if(turn)T.applyAxisAngle(N,turn*(t2<.55?1/(.55*n):0));
    T.applyAxisAngle(N,wan*ds*.5*(R()+.2));
    const g=o.droop*ds/total*(.35+1.5*L)*(1-Math.abs(Math.min(0,T.y))**2*.85);T.addScaledVector(down,g).normalize();
    S.addScaledVector(T,-S.dot(T)).normalize();
    P.addScaledVector(T,ds);if(P.z<.16&&!o.free){P.z=.16;T.z=Math.max(T.z,.02);T.normalize()}
   }
  }
  for(let i=0;i<n;i++)for(let j=0;j<K;j++){const a=rows[i][j].i,b=rows[i][j+1].i,c=rows[i+1][j].i,e=rows[i+1][j+1].i;buf.i.push(a,b,c,b,e,c)}
  if(last)return;
  const end=rows[n],s=lerp(.4,.6,R()),N=new V().crossVectors(S,T).normalize(),samp=(a,b)=>u=>{const x=(lerp(a,b,(u+1)/2)+1)/2*K,j=Math.min(K-1,Math.floor(x)),f=x-j;return{p:end[j].p.clone().lerp(end[j+1].p,f),n:end[j].n.clone().lerp(end[j+1].n,f).normalize()}};
  const cut=-1+2*s,ang=o.spread*lerp(.8,1.25,R());
  seg(P.clone().addScaledVector(S,(-1+cut)/2*w/2),T,S,w*s,d+1,L0+len,samp(-1,cut),ang*(1.35-s*.7));
  seg(P.clone().addScaledVector(S,(1+cut)/2*w/2),T,S,w*(1-s),d+1,L0+len,samp(cut,1),-ang*(.65+s*.7));
  if(kind.sp==='disc'&&d===0){ /* separate spoon-shaped spore lobe */
   const T2=T.clone().addScaledVector(N,.9).normalize(),S2=S.clone();let P2=P.clone(),rows2=[];const ln=total*.11+.14,n2=8;
   for(let i=0;i<=n2;i++){const t=i/n2,ww=ln*(t<.3?.16+t*.4:.16+.9*Math.sqrt(clamp(1-((t-.68)/.335)**2))),N2=new V().crossVectors(S2,T2).normalize(),row=[];
    for(let j=0;j<=K;j++){const u=j/K*2-1,p=P2.clone().addScaledVector(S2,u*ww/2).addScaledVector(N2,(u*u-.3)*ww*.35);row.push(buf.vert(p,N2,[L0/total+.3,u,0,smooth(.3,.45,t)],base,P2,r3))}
    rows2.push(row);P2.addScaledVector(T2,ln/n2)}
   for(let i=0;i<n2;i++)for(let j=0;j<K;j++){const a=rows2[i][j],b=rows2[i][j+1],c=rows2[i+1][j],e=rows2[i+1][j+1];buf.i.push(a,b,c,b,e,c)}
  }
 }
 const T=o.dir.clone().normalize(),axis=new V(0,.3,1),N=axis.addScaledVector(T,-axis.dot(T)).normalize(),S=new V().crossVectors(T,N).normalize();
 S.applyAxisAngle(T,(R()-.5)*.5);
 seg(o.base,T,S,o.width,0,0,null,0);
}

/* ---------- one shield frond: a plate that hugs the board ---------- */
function shield(buf,o,R){
 const s=o.s,A=o.segs||144,Q=o.rings||22,seed=R()*100,r3=[R()*TAU,o.delay,s.r],ctr=o.c||new V(0,0,0);
 const nz=(x,f)=>Math.sin(x*f+seed)*.5+Math.sin(x*f*2.3+seed*1.7)*.3+Math.sin(x*f*5.1+seed*.6)*.2;
 const out=[];
 for(let j=0;j<=A;j++){
  const th=j/A*TAU-Math.PI/2,up=smooth(-.05,.9,Math.sin(th));
  let r=s.r*(1+.05*nz(th,3)*(1-up));
  if(s.h>s.r){
   const spread=Math.cos(th),x=(Math.PI/2-th),lob=Math.abs(Math.cos(x*s.lobes*.62+nz(x,2)*.35)),sub=Math.abs(Math.cos(x*s.lobes*1.9+1));
   const edge=1-s.cut*(1-Math.pow(lob,.55))-s.cut*.28*(1-Math.pow(sub,.7));
   r=lerp(r,lerp(s.r*1.12,s.h,Math.pow(clamp(1-spread*spread),.7))*edge*(1+.05*nz(x,9)),up);
  }else if(s.lobes)r*=1+s.cut*Math.cos(th*s.lobes*2)*.8*up;
  if(s.t==='frill')r*=1+(1-up)*.12*Math.sin(th*31+seed)*(.6+.4*Math.sin(th*7));
  if(o.ragged)r*=1+o.ragged*nz(th,13);
  out.push({th,r,up});
 }
 const start=buf.v,rows=[],dome=o.dome;
 const pos=(q,j)=>{const e=out[j%A===0&&j?0:j],k=q/Q,rr=e.r*Math.pow(k,.85),x=Math.cos(e.th)*rr,y=Math.sin(e.th)*rr,rel=rr/s.r;
  let z;
  if(s.t==='ball')z=dome*2.1*Math.sqrt(clamp(1-k*k*.98));
  else z=dome*Math.pow(clamp(1-Math.min(rel,1)**2.2),.6)+s.flare*e.up*Math.pow(clamp((rr-s.r*.6)/Math.max(.2,s.h-s.r*.6)),1.5)*(.9+.3*nz(e.th,5));
  z+=Math.sin(e.th*9+seed+k*3)*.035*k**3*(1+e.up*2.2)*s.r+(s.t==='frill'?(1-e.up)*.13*Math.sin(e.th*23)*k**5:0);
  if(s.t==='waffle')z+=.05*Math.pow(Math.abs(Math.sin(x*15+y*4)*Math.sin(y*15-x*3)),.6)*(1-k**4);
  if(s.t==='ball')z+=.028*Math.pow(Math.abs(Math.sin(e.th*11+Math.sin(k*9)*.35)),.5);
  return new V(x,y,z+(o.z||0)).add(ctr)};
 const zero=new V(ctr.x,ctr.y,ctr.z+(o.z||0));
 for(let q=0;q<=Q;q++){const row=[];for(let j=0;j<=A;j++){const p=pos(q,j),q1=pos(Math.min(Q,q+1),j),q0=pos(Math.max(0,q-1),j),t1=pos(q||1,(j+1)%(A)),t0=pos(q||1,(j+A-1)%A);
   const n=new V().crossVectors(q1.sub(q0),t1.sub(t0));n.z<0&&n.negate();if(n.lengthSq()<1e-9)n.set(0,0,1);n.normalize();
   row.push(buf.vert(p,n,[q/Q,out[j%A].th,smooth(.75,1,q/Q)*out[j%A].up,0],zero,p,r3))}rows.push(row)}
 for(let q=0;q<Q;q++)for(let j=0;j<A;j++){const a=rows[q][j],b=rows[q][j+1],c=rows[q+1][j],e=rows[q+1][j+1];buf.i.push(a,c,b,b,c,e)}
}

/* ---------- living materials ---------- */
const NOISE=`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){mat2 m=mat2(.8,.6,-.6,.8);float a=vn(p);p=m*p*2.1+3.;a=a*.55+vn(p)*.3;p=m*p*2.05+7.;return a+vn(p)*.15;}`;
const VDECL=`
attribute vec4 aA;attribute vec3 aBase;attribute vec3 aC;attribute vec3 aR;
uniform float uT,uGrow,uDroop,uCurl,uWind,uLift;
float liftA(vec3 v,float L){float a=atan(v.z,-v.y);return uLift*max(0.,2.35-a)*.86*smoothstep(0.,.3,L);}
varying vec4 vA;varying vec3 vP;varying float vPh;`;
const VMOVE=`
vec3 transformed=position;
{float L=aA.x;
 #ifndef SHIELD
 transformed=mix(transformed,aC,uCurl*smoothstep(.05,.7,L)*.72);
 #endif
 float g=clamp((uGrow*1.9-aR.y)/.9,0.,1.);float e=1.-pow(1.-g,3.);e*=1.+.09*sin(g*3.14159);
 transformed=mix(aBase,transformed,e);
 #ifndef SHIELD
 transformed.x=aBase.x+(transformed.x-aBase.x)*mix(.35,1.,g);
 if(uLift>0.){vec3 v=transformed-aBase;float a=liftA(position-aBase,L),c=cos(a),s=sin(a);v.yz=vec2(c*v.y+s*v.z,c*v.z-s*v.y);transformed=aBase+v;}
 float d=uDroop*L*(.35+L);
 transformed.y-=d*aR.z*.62;transformed.z=mix(transformed.z,.2+transformed.z*.35,clamp(d,0.,1.));transformed.x*=1.-d*.22;
 float w=L*L*uWind*min(aR.z,3.);
 transformed.x+=w*(sin(uT*.9+aR.x+L*2.2)*.045+sin(uT*2.3+aR.x*2.+L*5.)*.012);
 transformed.z+=w*(sin(uT*.7+aR.x*1.7+L*1.6)*.06);
 transformed.y+=w*sin(uT*1.1+aR.x*.7)*.018;
 #endif
}
vA=aA;vP=position;vPh=aR.x;`;
const shared={uT:{value:0},uSun:{value:new V(.4,.6,.7)},uSunC:{value:new THREE.Color('#ffe9b8')}};
function stress(){return{uGrow:{value:1},uDroop:{value:0},uLift:{value:0},uCurl:{value:0},uWind:{value:1},uBrown:{value:0},uYellow:{value:0},uBleach:{value:0},uBlack:{value:0},uFrost:{value:0},uHi:{value:0},uDim:{value:0}}}
function leafMat(k,st,isShield,brown){
 const U={...st,uT:shared.uT,uSun:shared.uSun,uSunC:shared.uSunC,cA:{value:new THREE.Color(k.a)},cB:{value:new THREE.Color(k.b)},uFuzz:{value:k.fuzz},uGloss:{value:k.gloss},uRib:{value:k.w>1.2?1:0},uDead:{value:brown||0},uHi:{value:0}};
 const m=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.7,metalness:0});
 m.defines={...(m.defines||{}),...(isShield?{SHIELD:1}:{})};
 const vtx=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>'+VDECL).replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
#ifndef SHIELD
if(uLift>0.){float a=liftA(position-aBase,aA.x),c=cos(a),s=sin(a);objectNormal.yz=vec2(c*objectNormal.y+s*objectNormal.z,c*objectNormal.z-s*objectNormal.y);}
#endif`).replace('#include <begin_vertex>',VMOVE)};
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);vtx(s);
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>'+NOISE+`
uniform vec3 cA,cB,uSun,uSunC;uniform float uRib,uFuzz,uGloss,uDead,uBrown,uYellow,uBleach,uBlack,uFrost,uHi,uDim;
varying vec4 vA;varying vec3 vP;varying float vPh;float gSp,gDead,gFz,gH,gFar;`)
  .replace('#include <color_fragment>',`#include <color_fragment>
{float L=vA.x,u=vA.y;bool under=!gl_FrontFacing;gFar=1.-smoothstep(.003,.012,length(fwidth(vP)));
 #ifdef SHIELD
  float th=u;float vein=pow(abs(sin(th*17.+sin(L*7.)*.5)),6.);float fork=pow(abs(sin(th*34.+L*3.)),8.)*smoothstep(.35,.6,L);
  float n=fb(vP.xy*3.+vPh);
  vec3 c=mix(cA,cB,smoothstep(.1,1.,L)*.55+n*.35);c=mix(c,cB*1.18,max(vein,fork)*mix(.16,.38,gFar));
  gH=max(vein,fork)*.7+n*.4;gSp=0.;
  float age=clamp(uDead+uBrown*smoothstep(.2,.9,L+n*.5-.2),0.,1.);
  vec3 dead=mix(vec3(.21,.105,.045),vec3(.46,.28,.14),n)*(.72+.5*vein);
  c=mix(c,dead,smoothstep(.35,.65,age+(n-.5)*.35));gDead=age;
 #else
  float mid=exp(-u*u*26.)*(1.-smoothstep(.05,.32,L));
  float vein=pow(abs(sin(vA.y*7.+vn(vec2(L*10.,vPh))*2.2)),4.)*(1.-smoothstep(.55,.95,L)*.6);vein=mix(vein,pow(abs(sin(u*20.+sin(L*5.+vPh)*.6)),7.),uRib);
  float n=fb(vec2(L*9.+vPh*3.,u*1.6+vPh));
  vec3 c=mix(cA,cB,clamp(.12+n*.55+L*.18+mid*.25,0.,1.));c*=.9+vein*(.14*gFar+uRib*.3);c*=1.+.1*smoothstep(.9,1.,abs(u));
  gH=vein*.22+n*.4;
  if(under)c=mix(c,vec3(.52,.62,.44),.5);
  c=mix(c,vec3(.78,.72,.2)*(.75+n*.5),uYellow*smoothstep(.15,.95,L*.7+n*.55));
  float dry=max(vA.z,smoothstep(.55,1.,L)*.75);float br=smoothstep(1.02-uBrown*1.12,1.12-uBrown*1.0,dry+(n-.5)*.35+.12*smoothstep(.6,1.,abs(u)))*step(.001,uBrown);
  c=mix(c,mix(vec3(.23,.12,.05),vec3(.55,.36,.17),n),br);
  float bl=smoothstep(.62,.7,fb(vP.xy*5.+vPh*2.)+uBleach*.27)*step(.001,uBleach);c=mix(c,mix(vec3(.9,.86,.62),vec3(.42,.22,.1),smoothstep(.72,.95,fb(vP.xy*5.+vPh*2.)+uBleach*.3)),bl);
  gSp=under?smoothstep(.35,.6,vA.w+(vn(vec2(L*90.,u*14.))-.5)*.3)*(1.-br):0.;
  c=mix(c,mix(vec3(.42,.13,.03),vec3(.78,.32,.09),vn(vP.xy*130.)),gSp);
  gDead=max(br,bl*.6);
 #endif
 float rot=smoothstep(1.02-uBlack*1.1,1.2-uBlack*1.1,1.-L+(fb(vP.xy*4.)-.5)*.5)*step(.001,uBlack);c=mix(c,vec3(.035,.026,.018),rot*.93);gDead=max(gDead,rot);
 float fr=smoothstep(.62,.95,fb(vP.xy*9.)+uFrost*.18+.3*smoothstep(.6,1.,abs(vA.y))*step(vA.y,1.01))*uFrost;c=mix(c*(1.-uFrost*.55),vec3(.8,.88,.95),fr*.6);
 gFz=uFuzz*(1.-gDead)*(1.-gSp);
 c=mix(c,vec3(.8,.86,.8),gFz*(.16+.2*vn(vP.xy*170.)));
 c=mix(c,vec3(dot(c,vec3(.33)))*.55,uDim);
 diffuseColor.rgb=c;}`)
  .replace('#include <roughnessmap_fragment>',`float roughnessFactor=mix(mix(.62,.3,uGloss),.95,max(max(gDead,gSp),uFuzz*.8));`)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
{vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);vec2 dh=vec2(dFdx(gH),dFdy(gH))*.011*gFar;vec3 r1=cross(dy,normal),r2=cross(normal,dx);float det=dot(dx,r1);
 vec3 gr=sign(det)*(dh.x*r1+dh.y*r2);vec3 pn=abs(det)*normal-gr;if(dot(pn,pn)>1e-20)normal=normalize(mix(normal,normalize(pn),.8));}`)
  .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
{vec3 Lv=normalize((viewMatrix*vec4(uSun,0.)).xyz),E=normalize(vViewPosition);
 float back=pow(clamp(dot(-normal,Lv),0.,1.),1.2),face=1.-clamp(dot(normal,E),0.,1.);
 float live=(1.-gDead)*(1.-gSp);
 totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.15,1.2,.5)*uSunC*back*.85*live*(1.-uFrost)*(1.-uDim);
 totalEmissiveRadiance+=diffuseColor.rgb*gSp*.4;
 totalEmissiveRadiance+=vec3(.75,.85,.74)*pow(face,2.6)*(.05+gFz*.32)*(1.-uDim);
 totalEmissiveRadiance+=vec3(.85,1.,.35)*uHi*(.035+.4*pow(face,2.5));}`);
 };
 m.customProgramCacheKey=()=>isShield?'sg-shield':'sg-frond';
 const dm=new THREE.MeshDepthMaterial({side:THREE.DoubleSide});dm.defines=isShield?{SHIELD:1}:{};
 dm.onBeforeCompile=s=>{Object.assign(s.uniforms,U);vtx(s)};dm.customProgramCacheKey=()=>isShield?'sg-shield-d':'sg-frond-d';
 return{m,dm,U};
}
function leafMesh(buf,mat){const me=new THREE.Mesh(buf.geo(),mat.m);me.customDepthMaterial=mat.dm;me.castShadow=me.receiveShadow=true;me.frustumCulled=false;me.userData.U=mat.U;return me}

/* ---------- wood, moss, hanger ---------- */
function woodMat(){const m=new THREE.MeshStandardMaterial({roughness:.78});m.onBeforeCompile=s=>{
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=position;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>'+NOISE+'\nvarying vec3 vW;float gW;')
  .replace('#include <color_fragment>',`#include <color_fragment>
{vec2 p=vec2(vW.x+vW.z*.8,vW.y);float knot=length((p-vec2(.62,-.9))*vec2(1.,.55));float w=p.x*5.+fb(vec2(p.x*1.4,p.y*.35))*4.5+.9/(knot*5.+.35);
 float ring=abs(fract(w)-.5)*2.;ring=pow(ring,1.6);float fib=vn(vec2(p.x*95.,p.y*3.));float big=fb(vec2(p.x*2.,p.y*.4+4.));
 vec3 c=mix(vec3(.26,.115,.05),vec3(.6,.33,.165),ring*.6+big*.45);c*=.78+fib*.36;c=mix(c,vec3(.13,.05,.02),smoothstep(.16,.03,knot));gW=ring*.5+fib*.5;diffuseColor.rgb=c;}`)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
{vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);vec2 dh=vec2(dFdx(gW),dFdy(gW))*.006;vec3 r1=cross(dy,normal),r2=cross(normal,dx);float det=dot(dx,r1);normal=normalize(abs(det)*normal-sign(det)*(dh.x*r1+dh.y*r2));}`)};
 m.customProgramCacheKey=()=>'sg-wood';return m}
function board(w,h){const r=.09,s=new THREE.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);
 const g=new THREE.ExtrudeGeometry(s,{depth:.1,bevelEnabled:true,bevelSize:.03,bevelThickness:.03,bevelSegments:3,curveSegments:6});g.translate(0,0,-.16);const m=new THREE.Mesh(g,woodMat());m.castShadow=m.receiveShadow=true;return m}
function moss(rad,n,R,depth=.22){
 const p=[],nn=[],ix=[];for(let k=0;k<7;k++){const a=R()*TAU,l=.05+R()*.075,x=Math.cos(a),y=Math.sin(a),b=p.length/3,t=.007+R()*.005;p.push(-y*t,x*t,0,y*t,-x*t,0,x*l*.55-y*t*.8,y*l*.55+x*t*.8,l*.55,x*l*.55+y*t*.8,y*l*.55-x*t*.8,l*.55,x*l*1.2,y*l*1.2,l*.62);for(let i=0;i<5;i++)nn.push(x*.4,y*.4,.85);ix.push(b,b+1,b+2,b+1,b+3,b+2,b+2,b+3,b+4)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nn,3));g.setIndex(ix);
 const m=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:1}),n),o=new THREE.Object3D(),c=new THREE.Color();
 for(let i=0;i<n;i++){const a=R()*TAU,k=Math.sqrt(R()),rr=rad*k*(1+.08*Math.sin(a*5));o.position.set(Math.cos(a)*rr,Math.sin(a)*rr,depth*Math.pow(clamp(1-k*k),.5)-.01);o.rotation.set(-Math.sin(a)*k*1.1,Math.cos(a)*k*1.1,R()*TAU);o.scale.setScalar(.8+R()*1.1);o.updateMatrix();m.setMatrixAt(i,o.matrix);c.setHSL(.1+R()*.04,.14+R()*.14,.29+R()*.2);m.setColorAt(i,c)}
 m.castShadow=m.receiveShadow=true;
 const core=new THREE.Mesh(new THREE.SphereGeometry(rad*.97,28,14,0,TAU,0,Math.PI/2),new THREE.MeshStandardMaterial({color:'#5f5645',roughness:1}));core.rotation.x=Math.PI/2;core.scale.y=depth/rad;core.receiveShadow=true;
 const G=new THREE.Group();G.add(core,m);G.userData.tufts=m;return G}
function rope(w,h,up){const G=new THREE.Group(),mat=new THREE.MeshStandardMaterial({color:'#a98a5a',roughness:1}),y=h/2-.12,A=new V(-w*.3,y,-.02),B=new V(w*.3,y,-.02),T=new V(0,y+w*.42,-.05);
 for(const [a,b] of [[A,T],[B,T],[T,new V(0,y+up,-.05)]]){for(let k=0;k<2;k++){const pts=[],n=Math.ceil(a.distanceTo(b)*9);for(let i=0;i<=n;i++){const t=i/n,q=a.clone().lerp(b,t),an=t*n*1.05+k*Math.PI;q.x+=Math.cos(an)*.014;q.z+=Math.sin(an)*.014;pts.push(q)}const m=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),n*2,.017,5),mat);m.castShadow=true;G.add(m)}}
 const st=new THREE.MeshStandardMaterial({color:'#b9bdbb',metalness:.9,roughness:.35});for(const a of [A,B]){const e=new THREE.Mesh(new THREE.TorusGeometry(.045,.012,8,18),st);e.position.copy(a);e.position.z=.0;G.add(e)}
 return G}

/* ---------- a whole plant ----------
   returns a group with userData.parts {fronds,shield,old,pups,moss,board,rope} and userData.S (stress controls) */
function plant(id,o={}){
 const k={...KIND[id]},R=rng(o.seed||id.length*977+id.charCodeAt(0)*31+id.charCodeAt(2)),G=new THREE.Group(),st=o.stress||stress(),P={},res=o.res||1,s=k.shield;
 const fm=leafMat(k,st,false),sm=leafMat({...k,gloss:k.gloss*.6},st,true),om=leafMat(k,st,true,1);
 const dome=s.r*(s.t==='ball'?.42:.36);
 const old=new Buf();if(!o.pup)for(let i=0;i<3;i++)shield(old,{s:{...s,r:s.r*(1.13-.05*i),h:s.h*(1.04-.05*i),flare:s.flare*(.45+.12*i),cut:s.cut*1.1},dome:dome*.7,z:-.02+i*.03,ragged:.05,delay:0,c:new V((R()-.5)*.12*s.r,(R()-.5)*.1*s.r,0),segs:110,rings:14},R);
 const sh=new Buf();const ns=o.pup?1:2;for(let i=0;i<ns;i++){const off=i?1:0;shield(sh,{s:i?{...s,r:s.r*.68,h:s.h*(s.h>s.r?.55:.62),flare:s.flare*.5}:s,dome:dome*(i?.75:1),z:.05+i*dome*.62,delay:.12+i*.15,c:i?new V((R()-.5)*.16*s.r,-s.r*.1,0):new V(0,0,0),segs:Math.round(168*Math.min(1,res+.1))},R)}
 P.shield=leafMesh(sh,sm);if(old.v)P.old=leafMesh(old,om);
 const fb=new Buf(),cn=o.pup?{up:2,out:2,hang:2}:k,n=cn.up+cn.out+cn.hang,wide=k.w>1.2;let i=0;const bz=dome*(s.t==='ball'?1.9:1.25)+.07,by=-s.r*.06;
 const add=(phi,tilt,len,droop)=>{const d=new V(Math.sin(phi)*Math.cos(tilt),Math.cos(phi)*Math.cos(tilt),Math.sin(tilt)),j=Math.min(.16,s.r*.12);
  frond(fb,{kind:k,k:wide?14:res<.8?4:6,res,len:k.len*len,width:k.w*lerp(.85,1.12,R()),forks:k.forks,spread:k.spread,droop,cup:wide?.1:lerp(.06,.14,R()),ruf:wide?.05:.022,delay:.35+.55*(i++/n),base:new V(Math.sin(phi)*j,by+Math.cos(phi)*j*.8,bz+R()*.06),dir:d},R)};
 const fan=(c,a,fn)=>{for(let j=0;j<c;j++)fn(c>1?lerp(-a,a,j/(c-1)):0,j)};
 fan(cn.up,1.15,(a,j)=>add(a+(R()-.5)*.24,lerp(.32,.85,R()),lerp(.78,1.02,R()),k.droop*lerp(.5,.85,R())));
 fan(cn.out,1.95,(a,j)=>add(a+(R()-.5)*.3,lerp(.55,1.0,R()),lerp(.75,1,R()),k.droop*lerp(1,1.4,R())));
 fan(cn.hang,1.5,(a,j)=>add(Math.PI+a*.95+(R()-.5)*.3,lerp(.5,1.05,(j%3)/2),lerp(.8,1.08,R()),k.droop*lerp(1.25,1.8,R())));
 P.fronds=leafMesh(fb,fm);
 /* growing tip: the furry bud in the middle */
 const bud=new THREE.Mesh(new THREE.SphereGeometry(.03+s.r*.035,20,14),new THREE.MeshStandardMaterial({color:'#7d8a52',roughness:1}));bud.position.set(0,by,bz-.03);bud.castShadow=true;P.bud=bud;
 G.add(P.shield,P.fronds,bud);if(P.old)G.add(P.old);
 if(!o.pup&&k.pups&&o.pups!==false){P.pups=new THREE.Group();const spots=[[1.22,-.72,.3],[-1.28,-.42,.26],[1.12,.6,.22]];
  for(let j=0;j<k.pups;j++){const [x,y,sc]=spots[j],b=plant(id,{pup:1,seed:40+j,stress:st,res:.7});b.scale.setScalar(sc);b.position.set(x*s.r,y*s.r,.07);b.rotation.set(-y*.25,x*.35,-x*.25);P.pups.add(b)}G.add(P.pups)}
 if(o.board){const w=o.bw||Math.max(1.9,s.r*2.5+.5),h=o.bh||Math.max(2.5,s.r*2.5+1.1);P.board=board(w,h);P.moss=moss(s.r*1.16,Math.round(1100*res),R);P.moss.position.z=-.03;P.rope=rope(w,h,o.up||6);G.add(P.board,P.moss,P.rope);G.userData.bw=w;G.userData.bh=h}
 G.userData.parts=P;G.userData.S=st;G.userData.k=k;return G;
}
function dispose(o){o.traverse(m=>{if(m.isInstancedMesh)m.dispose();if(m.geometry)m.geometry.dispose();if(m.material)m.material.dispose();if(m.customDepthMaterial)m.customDepthMaterial.dispose()})}
window.FERN={KIND,plant,shared,stress,board,moss,rope,woodMat,rng,NOISE,clamp,lerp,smooth,dispose};
})();

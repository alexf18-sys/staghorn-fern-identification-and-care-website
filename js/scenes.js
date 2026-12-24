/* The 3D stages. One WebGL renderer draws every stage, then copies the picture into that stage's own canvas,
   so scrolling never tears and only stages on screen cost anything. No WebGL: the page keeps its flat version. */
(function(){
const root=document.documentElement,$=(s,e=document)=>e.querySelector(s),$$=(s,e=document)=>[...e.querySelectorAll(s)];
if(!root.classList.contains('has3d'))return;
const flat=()=>{root.classList.remove('has3d','ready3d');dispatchEvent(new Event('resize'))};
if(!window.THREE||!window.FERN||!window.SG)return flat();
const V=THREE.Vector3,{clamp,lerp,smooth,plant,shared,rng,NOISE,KIND}=FERN,TAU=Math.PI*2;
const v3=a=>new V(a[0],a[1],a[2]),damp=(a,b,k,dt)=>lerp(a,b,1-Math.exp(-k*dt));
const mq=matchMedia('(prefers-reduced-motion:reduce)');
let paused=mq.matches,gl,R3;
try{gl=document.createElement('canvas');R3=new THREE.WebGLRenderer({canvas:gl,antialias:true,alpha:true,powerPreference:'high-performance'})}catch(e){return flat()}
gl.addEventListener('webglcontextlost',e=>{e.preventDefault();stages.length=0;flat()});
R3.setPixelRatio(1);R3.toneMapping=THREE.ACESFilmicToneMapping;R3.toneMappingExposure=1.05;R3.shadowMap.enabled=true;R3.shadowMap.type=THREE.PCFShadowMap;R3.setScissorTest(true);R3.setClearColor(0,0);
const small=matchMedia('(pointer:coarse)').matches,RES=small?.72:1;let GW=0,GH=0;const sharp=Math.min(devicePixelRatio||1,small?1.5:1.75);let quality=sharp;

/* soft light from a small painted room, shared by all scenes */
const ENV=(()=>{const e=new THREE.Scene();e.background=new THREE.Color('#33503f');const p=(x,y,z,c,k,r=2)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(r,16,8),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(k)}));m.position.set(x,y,z);e.add(m)};p(6,7,5,'#ffe2a8',9);p(-8,3,2,'#b4dcf5',2.4);p(0,9,-3,'#dff2c8',3);p(0,-8,0,'#1d3826',1);const g=new THREE.PMREMGenerator(R3),t=g.fromScene(e,.05).texture;g.dispose();return t})();

/* ---------- a stage ---------- */
const stages=[];
class Stage{
 constructor(el,o={}){
  this.el=el;this.cv=$('canvas',el);this.cx=this.cv.getContext('2d');this.scene=new THREE.Scene();this.scene.environment=ENV;this.scene.environmentIntensity=.5;
  this.cam=new THREE.PerspectiveCamera(o.fov||30,1,.1,90);this.vis=false;this.dirty=true;this.t=0;this.yaw=0;this.pitch=0;this.gy=0;this.gp=0;this.wind=1;this.mx=0;this.my=0;
  const k=this.key=new THREE.DirectionalLight('#ffe6b8',3);k.position.set(3.2,5,6);k.castShadow=true;k.shadow.mapSize.set(1536,1536);const b=o.box||4;Object.assign(k.shadow.camera,{left:-b,right:b,top:b,bottom:-b,near:.5,far:24});k.shadow.normalBias=.05;k.shadow.bias=-.0012;k.shadow.radius=2.5;
  const r=this.rim=new THREE.DirectionalLight('#a8dcff',.9);r.position.set(-4,3,-3);this.hemi=new THREE.HemisphereLight('#dff0d0','#1c2c20',.55);this.scene.add(k,k.target,r,this.hemi);
  new IntersectionObserver(es=>{this.vis=es[es.length-1].isIntersecting;if(this.vis){this.dirty=true;wake()}},{rootMargin:'60px'}).observe(el);
  new ResizeObserver(()=>{this.dirty=true;wake()}).observe(el);
  if(o.drag!==false)this.drag(o);
  stages.push(this);
 }
 drag(o){const c=this.cv;let id=null,x,y;const lim=o.yawMax||9e9;
  c.addEventListener('pointerdown',e=>{if(e.button)return;id=e.pointerId;x=e.clientX;y=e.clientY;this.moved=0;c.classList.add('grab')});
  addEventListener('pointermove',e=>{if(e.pointerId!==id)return;const dx=e.clientX-x,dy=e.clientY-y;x=e.clientX;y=e.clientY;this.moved+=Math.abs(dx)+Math.abs(dy);this.gy=clamp(this.gy+dx*.008,-lim,lim);if(e.pointerType==='mouse')this.gp=clamp(this.gp+dy*.005,-.55,.7);this.touched=1;this.poke()});
  const up=e=>{if(e.pointerId===id){id=null;c.classList.remove('grab')}};addEventListener('pointerup',up);addEventListener('pointercancel',up);
  c.addEventListener('pointermove',e=>{this.wind=Math.min(3.5,this.wind+Math.hypot(e.movementX,e.movementY)*.006);const r=c.getBoundingClientRect();this.mx=(e.clientX-r.left)/r.width*2-1;this.my=(e.clientY-r.top)/r.height*2-1});
  c.addEventListener('keydown',e=>{const d={ArrowLeft:[-.25,0],ArrowRight:[.25,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]}[e.key];if(d){e.preventDefault();this.gy=clamp(this.gy+d[0],-lim,lim);this.gp=clamp(this.gp+d[1],-.55,.7);this.touched=1;this.poke()}});
 }
 poke(){this.dirty=true;this.settle=performance.now()+1600;wake()}
 size(){const w=this.cv.clientWidth,h=this.cv.clientHeight;let q=paused?sharp:quality;const px=w*h*q*q;if(px>2.6e6)q*=Math.sqrt(2.6e6/px);const W=Math.max(2,Math.round(w*q)),H=Math.max(2,Math.round(h*q));if(this.cv.width!==W||this.cv.height!==H){this.cv.width=W;this.cv.height=H}this.w=w;this.h=h;return[W,H]}
 frame(dt){
  const [W,H]=this.size();if(W<4||H<4)return;
  if(W>GW||H>GH){GW=Math.max(GW,W);GH=Math.max(GH,H);R3.setSize(GW,GH,false)}
  this.t+=paused?0:dt;this.yaw=damp(this.yaw,this.gy,7,dt);this.pitch=damp(this.pitch,this.gp,7,dt);this.wind=damp(this.wind,1,1.4,dt);
  shared.uT.value=this.t;this.cam.aspect=W/H;this.update(dt,this.t);this.cam.updateProjectionMatrix();
  shared.uSun.value.copy(this.key.position).sub(this.key.target.position).normalize();shared.uSunC.value.copy(this.key.color).multiplyScalar(Math.min(1.2,this.key.intensity/3));
  R3.setViewport(0,0,W,H);R3.setScissor(0,0,W,H);R3.clear();R3.render(this.scene,this.cam);
  this.cx.clearRect(0,0,W,H);this.cx.drawImage(gl,0,GH-H,W,H,0,0,W,H);this.after&&this.after();
 }
 orbit(tgt,dist,yaw=0,pitch=0){const y=yaw-this.yaw,p=pitch+this.pitch;this.cam.position.set(tgt.x+Math.sin(y)*Math.cos(p)*dist,tgt.y+Math.sin(p)*dist,tgt.z+Math.cos(y)*Math.cos(p)*dist);this.cam.lookAt(tgt)}
 shift(x,y){const w=this.w,h=this.h;x||y?this.cam.setViewOffset(w,h,-w*x,h*y,w,h):this.cam.clearViewOffset()}
 fit(d,at=1){return d*Math.max(1,at/this.cam.aspect)}
 project(p){const q=p.clone().project(this.cam);return[(q.x*.5+.5)*this.w,(-q.y*.5+.5)*this.h]}
}

/* ---------- main loop ---------- */
let raf=0,last=0,slow=0,cnt=0;
function wake(){if(!raf){last=performance.now();raf=requestAnimationFrame(loop)}}
function loop(now){raf=0;const raw=(now-last)/1000,dt=Math.min(window.SG_KEEP?.3:.05,raw);last=now;let on=0;
 for(const s of stages){if(!s.vis)continue;const live=!paused||s.dirty||now<(s.settle||0);if(!live)continue;on++;s.dirty=false;s.frame(paused?1:dt)}
 /* a gap of seconds is a hidden tab or a sleeping computer, not a slow one */
 if(raw>5)cnt=slow=0;else if(on&&!document.hidden&&!window.SG_KEEP){slow+=raw;if(++cnt>=45||slow>2.5){const a=slow/cnt;cnt=slow=0;if(a>.03&&quality>.62){quality*=.82;GW=GH=0}else if(a>.05&&R3.shadowMap.enabled){R3.shadowMap.enabled=false;for(const s of stages)s.key.castShadow=false}else if(a>.09&&!paused)setPaused(true)}}
 if(on)raf=requestAnimationFrame(loop)}
const pb=$('#pause3d');
function setPaused(p){paused=p;pb.setAttribute('aria-label',pb.title=p?'Play motion':'Pause motion');$('path',pb).setAttribute('d',p?'M7 5l12 7-12 7z':'M7 5h4v14H7zM13 5h4v14h-4z');stages.forEach(s=>s.poke())}
pb.addEventListener('click',()=>setPaused(!paused));mq.addEventListener('change',()=>setPaused(mq.matches));

/* ---------- forest backdrop, drifting dust ---------- */
function backdrop(st){const U={uT:shared.uT,uA:{value:1},uPan:{value:new THREE.Vector2()},c0:{value:new THREE.Color('#04100d')},c1:{value:new THREE.Color('#1c5a40')},c2:{value:new THREE.Color('#e8f0a0')},uRay:{value:1},uSrc:{value:new THREE.Vector2(.82,1.12)}};
 const m=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({uniforms:U,depthTest:false,depthWrite:false,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,.9999,1.);}',
 fragmentShader:NOISE+`varying vec2 v;uniform float uT,uA,uRay;uniform vec2 uPan,uSrc;uniform vec3 c0,c1,c2;
 float trunk(vec2 p,float s,float w){float x=p.x*s,i=floor(x),r=h21(vec2(i,s)),c=.25+.5*r,ww=w*(.35+r)+.03*sin(p.y*3.+r*9.);return (1.-smoothstep(ww,ww+w*.9+.03,abs(fract(x)-c)))*step(.32,h21(vec2(i+3.,s)));}
 float leaf(vec2 p,float s){return smoothstep(.5,.66,fb(p*s)+.22*fb(p*s*2.7+9.));}
 void main(){vec2 a=vec2(uA,1.),p=(v-.5)*a,s=(uSrc-.5)*a,d=p-s;float r=length(d);
 float glow=exp(-r*1.55);vec3 c=mix(c0,c1,clamp(glow*1.7+.16+.2*fb(p*2.+uPan),0.,1.));
 float mist=fb(vec2(p.x*1.4+uT*.018,p.y*2.2-uT*.01)+uPan*.6);
 for(int i=0;i<3;i++){float f=float(i);float k=trunk(p+uPan*(.25+f*.3)+f*3.7,2.1-f*.55,.07+f*.05);c=mix(c,mix(c1,c0,.35+f*.28)*(.35+glow*(1.-f*.25)),k*(.5+f*.16)*(1.-mist*.35));}
 float cv=leaf(p+uPan*.7+vec2(.0,sin(uT*.2)*.004),3.4)*smoothstep(.05,.52,abs(p.y+.05)+abs(p.x)*.18);c=mix(c,c0*.7+c1*glow*.22,cv*.75);
 float an=atan(d.x,-d.y);float ray=pow(vn(vec2(an*11.+1.,uT*.05)),2.2)*.75+pow(vn(vec2(an*27.,uT*.08+4.)),3.)*.6;ray*=exp(-r*.95)*(.45+mist);
 c+=mix(c1*1.6,c2,glow)*ray*uRay*.6+c2*pow(glow,2.4)*.55*uRay;c+=c1*mist*.12;c*=1.-.32*dot(p,p)/(.25*uA*uA+.25);c+=(h21(v*913.+fract(uT))-.5)*.012;
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`}));m.frustumCulled=false;m.renderOrder=-10;st.scene.add(m);return U}
function dust(st,n,o={}){const R=rng(o.seed||5),p=new Float32Array(n*3),a=new Float32Array(n*4),box=o.box||[9,7,6];
 for(let i=0;i<n;i++){if(o.src){const s=o.src[Math.floor(R()*o.src.length)];p.set([s.x,s.y,s.z],i*3)}else p.set([(R()-.5)*box[0],(R()-.5)*box[1],(R()-.5)*box[2]],i*3);a.set([R(),R(),R(),R()],i*4)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('aR',new THREE.BufferAttribute(a,4));
 const U={uT:shared.uT,uH:{value:600},uAl:{value:o.al??1},uC:{value:new THREE.Color(o.c||'#ffe3a1')},uFall:{value:o.fall||0},uSz:{value:o.sz||.035},uBox:{value:v3(box)},uLen:{value:1}};
 const m=new THREE.Points(g,new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,blending:o.normal?THREE.NormalBlending:THREE.AdditiveBlending,defines:o.src?{BURST:1}:{},
 vertexShader:`attribute vec4 aR;uniform float uT,uH,uFall,uSz;uniform vec3 uBox;varying float vA;
 void main(){vec3 p=position;float t=uT;
 #ifdef BURST
 float l=fract(t*(.09+aR.x*.07)+aR.y);float s=l*(1.4+aR.z*2.6);vec3 d=normalize(vec3(aR.x-.5,aR.y*.6-.15,.35+aR.w));p+=d*s+vec3(sin(t*.8+aR.w*20.+l*5.)*.22,sin(t*.6+aR.x*30.)*.14-l*l*.9,cos(t*.7+aR.z*20.+l*4.)*.2)*l*1.6;vA=smoothstep(0.,.06,l)*(1.-smoothstep(.55,1.,l));
 #else
 p.y+=-uFall*t*(.6+aR.x*.8);p+=vec3(sin(t*.23+aR.y*40.)*.5,sin(t*.17+aR.z*40.)*.4,cos(t*.2+aR.w*40.)*.4);p=mod(p+uBox*.5,uBox)-uBox*.5;vec3 e=abs(p)/(uBox*.5);vA=(1.-smoothstep(.75,1.,max(e.x,max(e.y,e.z))))*(.35+.65*sin(t*(.5+aR.x)+aR.y*30.)*sin(t*(.5+aR.x)+aR.y*30.));
 #endif
 vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(uH*uSz*(.4+aR.z)/-mv.z,1.,46.);}`,
 fragmentShader:`uniform vec3 uC;uniform float uAl;varying float vA;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.0,d);gl_FragColor=vec4(uC,a*a*vA*uAl);
 #include <colorspace_fragment>
 }`}));m.frustumCulled=false;st.scene.add(m);m.userData.U=U;return U}
const setHi=(P,k,dt)=>{const w={fronds:P.fronds,shield:P.shield,old:P.old};for(const n in w)if(w[n]){const u=w[n].userData.U;u.uHi.value=damp(u.uHi.value,k===n||(k==='shields'&&n!=='fronds')?1:0,6,dt)}if(P.pups)P.pups.traverse(m=>{const u=m.userData.U;if(u)u.uHi.value=damp(u.uHi.value,k==='pups'?1:0,6,dt)})};

/* ================= the scroll tour ================= */
(function(){
 const T=$('#tour');if(!T)return;const pin=$('.pin',T),caps=$$('.cap',T),tags=$$('.xtag',T),N=caps.length;
 const st=new Stage(pin,{drag:true,fov:30,box:3.6,yawMax:1.1}),B=backdrop(st);
 const f=plant('bifurcatum',{res:RES,board:true,up:9,seed:21}),P=f.userData.parts,S=f.userData.S;st.scene.add(f);
 const D=dust(st,small?130:240,{sz:.045,al:.85});
 const src=[];{const A=P.fronds.geometry.attributes,R=rng(3);for(let i=0;i<A.position.count;i+=7)if(A.aA.getW(i)>.6&&A.position.getY(i)>-.4&&R()<.5)src.push(new V(A.position.getX(i),Math.max(.35,A.position.getY(i))+.35,A.position.getZ(i)+.5))}
 const E=dust(st,900,{src,sz:.026,c:'#ff9a3d',al:0,normal:true});
 const K=[
  {p:[1.5,.35,9.6],t:[0,-.2,.2],lift:0,ex:0,em:0,r:1},
  {p:[-2.9,-.6,6.1],t:[-.8,-.75,.5],lift:0,ex:0,em:0,r:.9,hi:'fronds'},
  {p:[.1,-1.3,5.9],t:[-.3,-.02,.1],lift:.95,ex:0,em:0,r:.7,hi:'shields'},
  {p:[-1.2,-1.1,6.2],t:[-.35,.95,.7],lift:1,ex:0,em:1,r:.8},
  {p:[2.3,-1.1,4.1],t:[.45,-.5,.15],lift:.9,ex:0,em:0,r:.7,hi:'pups'},
  {p:[-10,2,9.6],t:[0,-.25,2.05],lift:0,ex:1,em:0,r:1},
  {p:[0,.1,10.6],t:[0,-.15,0],lift:0,ex:0,em:0,r:1.5}];
 const cur={p:v3(K[0].p),t:v3(K[0].t),lift:0,ex:0,em:0,r:1};let sm=0,grow=paused?1:0,born=false;
 S.uGrow.value=grow;
 const prog=()=>{const r=T.getBoundingClientRect(),h=r.height-innerHeight;return clamp(-r.top/Math.max(1,h))};
 let act=-1;
 function captions(x){caps.forEach((c,i)=>{const d=Math.abs(x-i),o=1-smooth(.26,.46,d);c.style.opacity=o;c.style.visibility=o>.02?'visible':'hidden';c.style.setProperty('--y',(x-i)*-60+'px')});const a=Math.round(x);if(a!==act){act=a;$('#tourBar').style.setProperty('--n',a)}}
 addEventListener('scroll',()=>{if(st.vis){captions(prog()*(N-1));st.poke()}},{passive:true});captions(prog()*(N-1));
 const layers=[['board',0],['moss',.95],['old',1.75],['shield',2.5],['fronds',3.35]];
 st.update=(dt,t)=>{
  const x=prog()*(N-1);sm=paused?x:damp(sm,x,7,dt);const i=Math.min(N-2,Math.floor(sm)),u=smooth(.12,.88,sm-i),a=K[i],b=K[i+1],mix=k=>lerp(a[k],b[k],u);
  if(born){grow=Math.min(1,grow+dt/3.4);S.uGrow.value=grow}
  const c=st.cam,narrow=c.aspect<.95;cur.p.fromArray(a.p).lerp(v3(b.p),u);cur.t.fromArray(a.t).lerp(v3(b.t),u);
  const d=cur.p.clone().sub(cur.t),k=narrow?Math.min(1.75,.98/c.aspect):Math.max(1,1.35/c.aspect);d.multiplyScalar(k);d.applyAxisAngle(new V(0,1,0),-st.yaw+(paused?0:st.mx*-.05+Math.sin(t*.17)*.03));
  c.position.copy(cur.t).add(d);c.position.y+=st.pitch*3+(paused?0:st.my*.18);c.lookAt(cur.t);
  const wide=!narrow&&st.w>900?.19:!narrow?.12:0;st.shift(wide,narrow?.17:.02);
  S.uLift.value=mix('lift');S.uWind.value=st.wind;const ex=mix('ex');for(const [n,z] of layers)if(P[n])P[n].position.z=z*ex+(n==='moss'?-.03:0);P.bud.visible=ex<.02;if(P.pups)P.pups.position.z=2.5*ex;
  f.rotation.y=paused?0:Math.sin(t*.35)*.05*(1-ex);f.rotation.z=paused?0:Math.sin(t*.28+1)*.008;
  E.uAl.value=mix('em');D.uH.value=E.uH.value=st.cv.height*2;B.uA.value=c.aspect;B.uPan.value.set(c.position.x*.045+st.yaw*.2,c.position.y*.03);B.uRay.value=mix('r');
  setHi(P,Math.abs(sm-Math.round(sm))<.3?K[Math.round(sm)].hi:null,dt);
  st.ex=ex;
 };
 const pts={board:[-1.15,-1.35,0],moss:[0,-.92,.95],old:[0,1.05,1.95],shield:[.3,-.78,2.65],fronds:[0,-1.75,4]};
 st.after=()=>{const o=smooth(.75,1,st.ex||0);for(const g of tags){g.style.opacity=o;if(o>0){const [x,y]=st.project(v3(pts[g.dataset.k]));g.style.transform=`translate(${clamp(x,60,st.w-60).toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`}}};
 st.born=()=>{born=true};
 window.SG_tour=st;
})();

/* ================= every species, grown on demand ================= */
(function(){
 const el=$('#spStage');if(!el)return;const sel=$('#sp3dSel'),info=$('#sp3dInfo'),{S:SP}=SG;
 let st,cur=null,want=null,id=SP[0].id,lift=0,cmp=0,liftG=0,cmpG=0,B,dist=9,human,ten;
 sel.innerHTML=SP.map(s=>`<option value="${s.id}">${SG.esc(s.common)}</option>`).join('');
 const SPOT={tips:'Spores at the tips of the lobes',fork:'One big spore patch by the first fork',fork2:'Spore patches around the forks, not at the tips',two:'Two spore patches, one on each side of the split',patch:'One large spore patch, no fork',disc:'Spores on their own spoon-shaped lobe'};
 function text(){const s=SP.find(x=>x.id===id);info.innerHTML=`<h3>${SG.esc(s.common)}</h3><p class="sci">Platycerium ${s.id}</p><p class="sz">${SG.esc(s.size)}</p><ul>${s.look.map(l=>`<li>${SG.esc(l)}</li>`).join('')}</ul><button class="btn solid" type="button" data-open="${s.id}">Photos and care</button>`;sel.value=id}
 function setup(){st=new Stage(el,{fov:28,box:6});st.rim.intensity=.8;B=backdrop(st);B.c1.value.set('#2a5a37');
  /* a 5 ft 6 in person, for scale */
  const sh=new THREE.Shape();const pts=[[-.42,0],[-.1,0],[-.06,2.5],[.06,2.5],[.1,0],[.42,0],[.46,2.9],[.62,2.4],[.82,2.5],[.72,4.3],[.52,4.62],[.16,4.72],[.15,4.9],[-.15,4.9],[-.16,4.72],[-.52,4.62],[-.72,4.3],[-.82,2.5],[-.62,2.4],[-.46,2.9]];new THREE.CatmullRomCurve3(pts.map(p=>new V(p[0],p[1],0)),true,'catmullrom',.32).getPoints(160).forEach((p,i)=>i?sh.lineTo(p.x,p.y):sh.moveTo(p.x,p.y));
  human=new THREE.Group();const hm=new THREE.MeshBasicMaterial({color:'#e9d3b3',transparent:true,opacity:0});human.add(new THREE.Mesh(new THREE.ShapeGeometry(sh),hm));const hd=new THREE.Mesh(new THREE.CircleGeometry(.36,28),hm);hd.scale.y=1.18;hd.position.y=5.1;human.add(hd);human.userData.m=hm;human.position.set(-5,-5,0);st.scene.add(human);
  st.update=(dt,t)=>{
   if(want){if(cur){const g=cur.userData.S.uGrow;g.value-=dt*2.6;if(g.value<=0||paused){st.scene.remove(cur);FERN.dispose(cur);cur=null}}
    if(!cur){cur=plant(want,{res:RES,board:true,up:12});cur.userData.S.uGrow.value=paused?1:0;st.scene.add(cur);want=null;const k=cur.userData.k;dist=(Math.max(k.len*.98,k.shield.h*.8)+k.shield.r*.6+.5)*3.35;ten=k}}
   else if(cur){const g=cur.userData.S.uGrow;g.value=Math.min(1,g.value+dt/1.9)}
   if(!cur)return;const k=ten;lift=damp(lift,liftG,4,dt);cmp=damp(cmp,cmpG,4,dt);cur.userData.S.uLift.value=lift;cur.userData.S.uWind.value=st.wind;
   const up=(k.shield.h-Math.max(k.shield.r,k.len*(k.hang>2?.8:.25)))*.42,tg=new V(lerp(0,-1.7,cmp),lerp(up*(1-lift*.6)+lift*k.len*.16,-.7,cmp),.3);
   const idle=st.touched||paused?0:Math.sin(t*.25)*.42*(1-cmp);
   st.orbit(tg,st.fit(lerp(dist,25,cmp),lerp(1.05,1.25,cmp)),idle+.12*(1-cmp),lerp(.02,-.2,lift)*(1-cmp));
   human.userData.m.opacity=cmp*.92;human.visible=cmp>.02;
   const wide=st.w>900;st.shift(wide?.16*(1-cmp*.1):0,0);B.uA.value=st.cam.aspect;B.uPan.value.set(-st.yaw*.12,0);
   st.key.shadow.camera.left=st.key.shadow.camera.bottom=-Math.max(3,k.len+1);st.key.shadow.camera.right=st.key.shadow.camera.top=Math.max(3,k.len+1);st.key.shadow.camera.updateProjectionMatrix();st.key.position.set(5,8,10);
   setHi(cur.userData.parts,null,dt)};}
 function show(n){id=n;want=n;text();st&&(st.gy=st.gp=0,st.touched=0,st.poke());$('#sp3dSpore').textContent=SPOT[KIND[n].sp]||''}
 lazy(el,()=>{setup();show(id)});text();
 const step=d=>show(SP[(SP.findIndex(s=>s.id===id)+d+SP.length)%SP.length].id);
 $('#sp3dPrev').onclick=()=>step(-1);$('#sp3dNext').onclick=()=>step(1);sel.onchange=()=>show(sel.value);
 const tog=(b,fn)=>b.onclick=()=>{const v=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',v);fn(v?1:0);st&&st.poke()};
 tog($('#sp3dLift'),v=>{liftG=v;$('#sp3dSpore').hidden=!v});tog($('#sp3dCmp'),v=>{cmpG=v;$('#sp3dScale').hidden=!v});
 document.addEventListener('click',e=>{const b=e.target.closest('[data-see3d]');if(b){const d=$('#dlg');d.open&&d.close();show(b.dataset.see3d);setTimeout(()=>el.scrollIntoView({block:'start'}),30)}});
})();

/* ================= care lab ================= */
(function(){
 const el=$('#labStage');if(!el)return;const F=['Light','Temp','Hum','Wet'].map(k=>$('#lab'+k)),out=$('#labOut'),sel=$('#labSp'),{S:SP,LIGHT,T}=SG;
 const easy=SP.filter(s=>s.diff===1).concat(SP.filter(s=>s.diff!==1));sel.innerHTML=easy.map(s=>`<option value="${s.id}">${SG.esc(s.common)}</option>`).join('');
 const G={uDroop:0,uCurl:0,uBrown:0,uYellow:0,uBleach:0,uBlack:0,uFrost:0};let st,f,B,snow,mist,want,env={l:1000,t:70,h:55,w:60};
 const fc=x=>Math.round(20*Math.pow(400,x/100)/10)*10,PRE={porch:[66,72,60,55],corner:[22,70,45,60],sun:[100,88,40,30],frost:[60,24,55,60],winter:[52,69,22,45],soggy:[58,68,70,100],forgot:[66,78,35,0]};
 const WET=[[12,'Bone dry for weeks'],[36,'Dry'],[70,'Nearly dry, time to soak'],[90,'Damp'],[101,'Soggy all the time']];
 function read(){
  const s=SP.find(x=>x.id===sel.value),[l,t,h,w]=F.map(i=>+i.value),lx=fc(l),[lo,hi]=LIGHT[s.light],notes=[],g={uDroop:0,uCurl:0,uBrown:0,uYellow:0,uBleach:0,uBlack:0,uFrost:0};let bad=0;const say=(n,k,tx)=>{bad=Math.max(bad,n);notes.push([n,k,tx])};
  $('#labLightV').textContent=lx.toLocaleString('en-US')+' foot-candles';$('#labTempV').textContent=T(t);$('#labHumV').textContent=h+'%';$('#labWetV').textContent=WET.find(x=>w<=x[0])[1];
  if(lx<lo*.5){say(1,'Too dark','Growth slows and new fronds come in thin and pale. Move it nearer a window or add a grow light.');g.uYellow=.42;g.uCurl=.35;g.uDroop=.16}else if(lx<lo)say(0,'A bit dim','It will live, but grow slowly.');else if(lx<=hi)say(0,'Light is right','Bright shade, no hot direct sun.');else if(lx<=hi*2){say(1,'Getting harsh','Watch for pale, washed-out patches. Filter the midday sun.');g.uBleach=.45}else{say(2,'Sunburn','Bleached patches turn brown and never heal. Move it into bright shade.');g.uBleach=1}
  if(t<s.surv){say(2,'Freezing damage',`Below about ${T(s.surv)} this one can die. Bring it in now.`);g.uFrost=1;g.uBlack=clamp((s.surv-t)/22+.12,0,.55);g.uDroop+=.55}else if(t<s.keep)say(1,'Too cold for comfort',`Keep it above ${T(s.keep)}. It copes with this only for a short time.`),g.uFrost=.12;else if(t<=85)say(0,'Temperature is fine','60 to 80°F (16 to 27°C) is the sweet spot.');else{say(1,'Hot','Give shade and moving air, and check the moss more often.');g.uDroop+=.2;g.uCurl+=.2}
  if(h<s.hum[0]-12){say(1,'Air is very dry','Frond tips crisp up. A humidifier helps; misting barely does.');g.uBrown=.42}else if(h<s.hum[0]){say(0,'Air is a little dry','Water a bit more often.');g.uBrown=.18}else say(0,'Humidity is fine',`This one likes ${s.hum[0]} to ${s.hum[1]}%.`);
  if(w<=12){say(2,'Bone dry','Fronds hang limp and go crisp from the tips. Soak the whole board for 10 to 20 minutes, then drain.');g.uDroop+=1;g.uCurl+=.8;g.uBrown=Math.max(g.uBrown,.6)}else if(w<=36){say(1,'Thirsty','Drooping, softer fronds mean it is time to soak.');g.uDroop+=.55;g.uCurl+=.35}else if(w<=70)say(0,'Time for a soak','Nearly dry moss is the right moment to water.');else if(w<=90)say(0,'Moss is damp','Wait until it is nearly dry before the next soak.');else{say(2,'Soggy moss','Wet moss that never dries rots the roots and centre. Let it dry almost fully between soaks.');g.uBlack=Math.max(g.uBlack,.46);g.uYellow=Math.max(g.uYellow,.4);g.uDroop+=.35}
  notes.sort((a,b)=>b[0]-a[0]);const head=['Happy fern','Stressed fern','Fern in trouble'][bad];const lh=$('#labHead');lh.className='labhead s'+bad;lh.textContent=head;out.innerHTML=`<ul>${notes.map(n=>`<li class="s${n[0]}"><b>${n[1]}.</b> ${n[2]}</li>`).join('')}</ul>`;
  Object.assign(G,g);env={l:l/100,t,h,w:w/100};if(st)st.poke();
 }
 const pick=()=>{want=sel.value;read()};sel.onchange=pick;F.forEach(i=>i.addEventListener('input',()=>{$$('[data-pre]').forEach(b=>b.setAttribute('aria-pressed','false'));read()}));
 $('#labPre').addEventListener('click',e=>{const b=e.target.closest('[data-pre]');if(!b)return;$$('[data-pre]').forEach(x=>x.setAttribute('aria-pressed',x===b));PRE[b.dataset.pre].forEach((v,i)=>F[i].value=v);read()});read();
 lazy(el,()=>{st=new Stage(el,{fov:28,box:4});B=backdrop(st);snow=dust(st,420,{c:'#ffffff',sz:.06,al:0,fall:.7,normal:true,box:[10,8,6]});mist=dust(st,60,{c:'#cfe6dd',sz:1.6,al:0,normal:true,box:[11,8,5],seed:9});want=sel.value;
  let li=.6,te=70,hu=50,dist=9;const c=new THREE.Color();
  st.update=(dt,t)=>{
   if(want){if(f){st.scene.remove(f);FERN.dispose(f)}f=plant(want,{res:RES,board:true,up:10});f.userData.S.uGrow.value=paused?1:0;st.scene.add(f);const k=f.userData.k;dist=(Math.max(k.len*.98,k.shield.h*.85)+k.shield.r*.5+.4)*3.9;f.userData.up=(k.shield.h-Math.max(k.shield.r,k.len*(k.hang>2?.8:.25)))*.4;want=null;st.gy=st.gp=0;
    const b=Math.max(3.4,k.len+1),sc=st.key.shadow.camera;sc.left=sc.bottom=-b;sc.right=sc.top=b;sc.updateProjectionMatrix()}
   const S=f.userData.S;S.uGrow.value=Math.min(1,S.uGrow.value+dt/1.8);for(const k in G)S[k].value=damp(S[k].value,G[k],2.6,dt);S.uWind.value=st.wind*(1-S.uDroop.value*.5);
   li=damp(li,env.l,3,dt);te=damp(te,env.t,3,dt);hu=damp(hu,env.h,3,dt);const warm=smooth(35,95,te),cold=1-smooth(26,48,te);
   st.key.intensity=.35+li*li*5.2;st.key.color.set('#cfe2ff').lerp(c.set(warm>.75?'#ffd08a':'#ffe9c0'),smooth(.1,.6,warm));st.hemi.intensity=.18+li*.65;st.scene.environmentIntensity=.12+li*.6;
   B.uRay.value=li*li*2.2;B.c0.value.set('#050b12').lerp(c.set('#17332a'),li);B.c1.value.set('#16303f').lerp(c.set(cold>.4?'#a9c6d8':warm>.8?'#b8803a':'#4d8a63'),li*.85);B.uA.value=st.cam.aspect;B.uPan.value.set(-st.yaw*.12,0);
   snow.uAl.value=cold*.95;snow.uH.value=mist.uH.value=st.cv.height*2;mist.uAl.value=smooth(62,95,hu)*.1;
   st.orbit(new V(0,f.userData.up,.2),st.fit(dist,1.08),.14+(st.touched||paused?0:Math.sin(t*.3)*.2),.03);st.shift(0,0)}
 });
})();

/* ================= raised map ================= */
(function(){
 const el=$('#mapStage'),svg=$('#usmap');if(!el||!svg)return;const tip=$('#mapTip'),flatB=$('#mapFlat');
 flatB.onclick=()=>{const v=flatB.getAttribute('aria-pressed')!=='true';flatB.setAttribute('aria-pressed',v);el.closest('section').classList.toggle('flatmap',v);wake()};
 lazy(el,()=>{
  const st=new Stage(el,{fov:26,box:6.4,yawMax:.7}),SC=.0118,ST={},meshes=[],G=new THREE.Group();st.scene.add(G);G.rotation.x=-Math.PI/2;const css=k=>new THREE.Color({u0:'#2f7a4e',u1:'#c9e06a',u2:'#e3c79d'}[k]);
  const spots=[];
  for(const p of svg.children){const d=p.getAttribute('d'),k=p.dataset.st,cl=[...p.classList].find(c=>/^u\d$/.test(c)),h=.12+Math.pow(clamp((SG.warm(k)+30)/85),1.5)*1.5,wm=clamp((SG.warm(k)+20)/40);
   const shapes=d.split('M').filter(Boolean).map(r=>{const q=r.replace(/Z.*/,'').split('L').map(a=>a.split(',').map(Number)).filter(a=>a.length===2&&!isNaN(a[0]));return q}).filter(q=>q.length>3).map(q=>{const s=new THREE.Shape();q.forEach((a,i)=>s[i?'lineTo':'moveTo']((a[0]-487.5)*SC,(305-a[1])*SC));return s});
   const c=css(cl);if(cl==='u2')c.lerp(new THREE.Color('#9db4b5'),.75*(1-wm));const m=new THREE.Mesh(new THREE.ExtrudeGeometry(shapes,{depth:1,bevelEnabled:false}),[new THREE.MeshStandardMaterial({color:c,roughness:.75}),new THREE.MeshStandardMaterial({color:c.clone().multiplyScalar(.5),roughness:.9})]);
   m.castShadow=m.receiveShadow=true;m.userData={k,h,n:SG.names[k],z:0,c,cl};m.scale.z=.01;{const lp=[];for(const s of shapes){const q=s.getPoints();q.forEach((a,i)=>{const b=q[(i+1)%q.length];lp.push(a.x,a.y,1.004,b.x,b.y,1.004)})}const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(lp,3));m.add(new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:'#0d2f33'})))}G.add(m);meshes.push(m);ST[k]=m;
   const b=p.getBBox();for(let i=0;i<(cl==='u0'?9:cl==='u1'?5:0);i++)spots.push([k,b])}
  /* little ferns sprout where staghorns can live outside */
  const R=rng(8),fg=(()=>{const v=[],ix=[];const bl=(a,l,w)=>{const c=Math.cos(a),s=Math.sin(a),q=(x,y)=>v.push(x*c,x*s,y);const b=v.length/3;q(-.012,0);q(.012,0);q(-w,l*.55);q(w,l*.55);q(-w*2.4,l);q(-w*.35,l*.66);q(w*.35,l*.66);q(w*2.4,l*.96);ix.push(b,b+1,b+2,b+1,b+3,b+2,b+2,b+5,b+4,b+3,b+7,b+6,b+2,b+3,b+5,b+3,b+6,b+5)};for(let i=0;i<5;i++)bl(i*.63,.24+(i%2)*.07,.035);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();return g})();
  const path=k=>[...svg.children].find(p=>p.dataset.st===k),pt=svg.createSVGPoint(),good=[];for(const [k,b] of spots){for(let j=0;j<14;j++){pt.x=b.x+R()*b.width;pt.y=b.y+R()*b.height;if(path(k).isPointInFill(pt)){good.push([k,(pt.x-487.5)*SC,(305-pt.y)*SC,.7+R()*.7,R()*TAU,R()]);break}}}
  const fm=new THREE.InstancedMesh(fg,new THREE.MeshStandardMaterial({color:'#7fc04a',side:THREE.DoubleSide,roughness:.6}),good.length);fm.castShadow=true;fm.frustumCulled=false;G.add(fm);const O=new THREE.Object3D();
  st.key.position.set(-5,9,4);st.key.intensity=3.1;st.scene.environmentIntensity=.6;
  let hov=null,sel=null,rise=paused?1:0;const ray=new THREE.Raycaster(),M=new THREE.Vector2();
  const hit=e=>{const r=st.cv.getBoundingClientRect();M.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);ray.setFromCamera(M,st.cam);const h=ray.intersectObjects(meshes,false)[0];return h&&h.object};
  st.cv.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;hov=hit(e);st.cv.style.cursor=hov?'pointer':'';tip.hidden=!hov;if(hov){const r=st.cv.getBoundingClientRect();tip.textContent=hov.userData.n;tip.style.transform=`translate(${e.clientX-r.left}px,${e.clientY-r.top-34}px) translateX(-50%)`}st.poke()});
  st.cv.addEventListener('pointerleave',()=>{hov=null;tip.hidden=true;st.poke()});
  st.cv.addEventListener('click',e=>{if(st.moved>8)return;const m=hit(e);if(m)path(m.userData.k).dispatchEvent(new MouseEvent('click',{bubbles:true}))});
  const sync=()=>{const p=$('.on',svg);sel=p?ST[p.dataset.st]:null;st.poke()};new MutationObserver(sync).observe(svg,{subtree:true,attributes:true,attributeFilter:['class']});sync();
  const hiC=new THREE.Color('#ff8a2a');
  st.update=(dt,t)=>{rise=Math.min(1,rise+dt/1.7);
   for(const m of meshes){const u=m.userData,x=clamp(rise*2-(m.geometry.boundingSphere?m.geometry.boundingSphere.center.x+5.7:0)/11.5,0,1);if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere();const g=u.h*(1-Math.pow(1-x,3))+(m===sel?.5:0)+(m===hov?.18:0);u.z=damp(u.z,g,9,dt);m.scale.z=Math.max(.01,u.z);m.material[0].color.copy(u.c);if(m===sel)m.material[0].color.lerp(hiC,.88);m.material[1].color.copy(m.material[0].color).multiplyScalar(.5)}
   good.forEach((a,i)=>{const z=ST[a[0]].userData.z;O.position.set(a[1],a[2],z);O.rotation.set(paused?0:Math.sin(t*1.3+a[5]*9)*.1,paused?0:Math.cos(t*1.1+a[5]*7)*.1,a[4]);O.scale.setScalar(a[3]*smooth(.6+a[5]*.25,.75+a[5]*.25,rise)+.001);O.updateMatrix();fm.setMatrixAt(i,O.matrix)});fm.instanceMatrix.needsUpdate=true;
   st.orbit(new V(-.25,.2,.1),st.fit(13.2,1.95),paused||st.touched?0:Math.sin(t*.2)*.07,.95)};
 });
})();

/* ================= mounting, step by step ================= */
(function(){
 const el=$('#mountStage'),L=$$('#mount .steps li');if(!el||!L.length)return;let step=0,st;
 const go=i=>{step=i;L.forEach((l,j)=>{l.classList.toggle('now',j===i);$('button',l)?.setAttribute('aria-current',j===i?'step':'false')});$('#mountN').textContent=`Step ${i+1} of ${L.length}`;st&&st.poke()};
 L.forEach((l,i)=>{const b=document.createElement('button');b.type='button';b.className='stepb';b.append($('b',l).textContent);$('b',l).replaceChildren(b);l.addEventListener('click',()=>go(i))});
 $('#mountPrev').onclick=()=>go((step+L.length-1)%L.length);$('#mountNext').onclick=()=>go((step+1)%L.length);go(0);
 lazy(el,()=>{st=new Stage(el,{fov:28,box:3.4});const f=plant('bifurcatum',{res:RES,board:true,up:8,seed:21}),P=f.userData.parts,S=f.userData.S;st.scene.add(f);
  const G=new THREE.Group();[P.shield,P.old,P.fronds,P.bud,P.pups].forEach(o=>o&&G.add(o));f.add(G);P.pups&&(P.pups.visible=false);
  const steel=new THREE.MeshStandardMaterial({color:'#c4c8c6',metalness:.9,roughness:.3}),nails=[],NP=[];for(let i=0;i<6;i++){const a=i/6*TAU+.5,n=new THREE.Group(),b=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,.42,10),steel),h=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,.02,14),steel);h.position.y=.21;n.add(b,h);n.rotation.x=Math.PI/2;n.position.set(Math.cos(a)*1.03,Math.sin(a)*1.03,.1);b.castShadow=h.castShadow=true;f.add(n);nails.push(n);NP.push(new V(Math.cos(a)*1.03,Math.sin(a)*1.03,.27))}
  const line=new THREE.MeshStandardMaterial({color:'#f4f7ff',roughness:.25,emissive:'#8fa6c0',emissiveIntensity:.35}),ties=[];[[0,3],[3,1],[1,4],[4,2],[2,5],[5,0]].forEach(([a,b])=>{const A=NP[a],B=NP[b],m=A.clone().add(B).multiplyScalar(.5);const q=[];for(let i=0;i<=20;i++){const t=i/20,p=A.clone().lerp(B,t),rr=Math.hypot(p.x,p.y);p.z=Math.max(.27,.12+.36*Math.pow(clamp(1-(rr/.8)**2),.5))+.02;q.push(p)}const g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q),60,.012,6),me=new THREE.Mesh(g,line);me.castShadow=true;me.userData.n=g.index.count;f.add(me);ties.push(me)});
  const drop=dust(st,260,{c:'#bfe6ff',sz:.05,al:0,fall:3.2,normal:true,box:[2.6,5,1.6]});
  const v=[1,0,0,0,0,0];
  st.update=(dt,t)=>{for(let i=0;i<6;i++)v[i]=paused?+(step>=i):damp(v[i],step>=i?1:0,step>=i?3.6:7,dt);
   nails.forEach((n,i)=>{const x=smooth(i*.1,i*.1+.45,v[1]);n.position.z=lerp(1.5,.1,x);n.visible=v[1]>.02});
   P.moss.visible=v[2]>.02;P.moss.scale.setScalar(Math.max(.01,v[2]));P.moss.position.z=lerp(.9,-.03,v[2]);
   G.visible=v[3]>.02;G.position.set(0,lerp(1.4,0,v[3]),lerp(3.4,0,v[3]));G.rotation.x=lerp(-.7,0,v[3]);S.uGrow.value=clamp(v[3]*1.15);
   S.uLift.value=v[4]*.78*(1-v[5]);S.uDroop.value=.38*(1-v[5]);S.uWind.value=st.wind;
   ties.forEach((m,i)=>{const x=clamp(v[4]*7-i);m.visible=x>.01;m.geometry.setDrawRange(0,Math.floor(m.userData.n*x/18)*18)});
   drop.uAl.value=step===5?(1-smooth(.985,.9995,v[5]))*.9+.12:0;drop.uH.value=st.cv.height*2;
   st.orbit(new V(0,-.05,.2),st.fit(9.4,1.02),lerp(.55,-.2,v[4]*(1-v[5]))+(paused||st.touched?0:Math.sin(t*.35)*.12),lerp(.12,-.1,v[4]*(1-v[5])))};
 });
})();

/* ================= tap the plant: used for issues and for parts ================= */
function pinned(el,o){
 const list=$('.pins',el),svg=$('svg',el);let sel=o.sel||null,st;
 list.innerHTML=o.pins.map(p=>`<button type="button" class="pin ${p.side}" data-k="${p.k}" aria-pressed="false" style="--top:${p.top}%"><b>${p.t}</b>${p.n?`<small>${p.n}</small>`:''}</button>`).join('');
 const set=(k,quiet)=>{sel=k;$$('.pin',list).forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===k));if(!quiet)o.on(k);st&&st.poke()};
 list.addEventListener('click',e=>{const b=e.target.closest('.pin');if(b)set(b.dataset.k===sel&&o.toggle?null:b.dataset.k)});
 lazy(el,()=>{st=new Stage(el,{fov:28,box:3.6,yawMax:.9});const f=plant('bifurcatum',{res:RES,board:true,up:9,seed:o.seed||21}),P=f.userData.parts,S=f.userData.S;st.scene.add(f);S.uGrow.value=paused?1:0;let lift=0,z=0;const tg=new V(0,-.15,.2);
  st.update=(dt,t)=>{S.uGrow.value=Math.min(1,S.uGrow.value+dt/2.2);const p=o.pins.find(x=>x.k===sel);lift=damp(lift,p&&p.lift||0,4,dt);S.uLift.value=lift;S.uWind.value=st.wind;z=damp(z,p&&p.zoom||0,4,dt);const a=p&&p.zoom?v3(p.at).multiplyScalar(.6):new V(0,-.15,.2);tg.x=damp(tg.x,a.x,4,dt);tg.y=damp(tg.y,a.y,4,dt);
   setHi(P,p?p.hi:null,dt);st.orbit(tg,st.fit(lerp(10.4,7.6,z),1.02),.1+(paused||st.touched?0:Math.sin(t*.3)*.12),-.03-lift*.12)};
  st.after=()=>{const R=el.getBoundingClientRect();svg.setAttribute('viewBox',`0 0 ${st.w} ${st.h}`);const side=getComputedStyle(list).position==='absolute';svg.innerHTML=o.pins.map(p=>{const at=lift>.5&&p.atLift?p.atLift:p.at,[x,y]=st.project(v3(at)),on=p.k===sel;let l='';if(side){const b=$(`[data-k="${p.k}"]`,list).getBoundingClientRect(),bx=p.side==='l'?b.right-R.left:b.left-R.left,by=b.top+b.height/2-R.top;l=`<path d="M${bx} ${by}L${x} ${y}" class="${on?'on':''}"/>`}return l+`<circle cx="${x}" cy="${y}" r="${on?9:6}" class="${on?'on':''}"/>`}).join('')}});
 return set;
}
(function(){
 const el=$('#sickStage'),pw=$('#pw');if(!el)return;const n=k=>SG.PB.filter(p=>p.where.includes(k)).length+' issues';
 const set=pinned(el,{seed:21,toggle:true,on:k=>{pw.value=k||'';pw.dispatchEvent(new Event('input',{bubbles:true}));if(k)$('#pcount').scrollIntoView({block:'center'})},pins:[
  {k:'antler',t:'Antler fronds',n:n('antler'),side:'r',top:16,at:[.95,.55,.9],hi:'fronds'},
  {k:'shield',t:'Shield fronds',n:n('shield'),side:'l',top:24,at:[-.35,-.35,.35],hi:'shields',lift:.95,zoom:1},
  {k:'base',t:'Base and centre',n:n('base'),side:'r',top:50,at:[.02,-.02,.5],lift:.95,zoom:1},
  {k:'roots',t:'Moss, roots, board',n:n('roots'),side:'l',top:62,at:[-.62,-.78,.12],lift:.8},
  {k:'whole',t:'Whole plant',n:n('whole'),side:'r',top:80,at:[.7,-1.25,1.0],hi:'fronds'}]});
 pw.addEventListener('input',()=>set(pw.value||null,true));$('#pclear').addEventListener('click',()=>set(null,true));
})();
(function(){
 const el=$('#partStage');if(!el)return;const terms=$$('#parts .terms>div'),mark=k=>terms.forEach((d,i)=>d.classList.toggle('now',i===k));
 pinned(el,{on:k=>{const i={shield:0,antler:1,spore:2,pup:3,fuzz:4,tip:5}[k];mark(i)},pins:[
  {k:'antler',t:'Antler frond',side:'r',top:12,at:[.95,.55,.9],hi:'fronds'},{k:'spore',t:'Spore patch',side:'l',top:12,at:[-1.1,.6,.9],atLift:[-.5,1.15,1.3],lift:1},
  {k:'tip',t:'Growing tip',side:'l',top:42,at:[0,-.03,.5],lift:.9,zoom:1},{k:'shield',t:'Shield',side:'l',top:70,at:[-.3,-.4,.35],hi:'shields',lift:.9},
  {k:'pup',t:'Pup',side:'r',top:66,at:[.95,-.56,.2],hi:'pups',lift:.9,zoom:1},{k:'fuzz',t:'Fuzz',side:'r',top:38,at:[1.2,-.35,1.0],hi:'fronds',zoom:1}]});
})();

/* build a scene only when it is about to be seen */
function lazy(el,fn){const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();try{fn()}catch(e){console.error(e);el.classList.add('failed')}}},{rootMargin:'500px'});io.observe(el)}

setPaused(paused);
pb.hidden=false;
requestAnimationFrame(()=>requestAnimationFrame(()=>{root.classList.add('ready3d');window.SG_tour&&SG_tour.born();wake()}));
})();

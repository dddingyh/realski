// The rider: a sculpted, skinned body (assets/rider.bin, built by tools/build_rider.mjs) posed by inverse kinematics from the physical state.
import * as THREE from '../../vendor/three/three.module.min.js';
import { REAL, TOON } from './rig.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0);

// ---- materials. Patterns are drawn in the shader from the rest-pose position, so panel edges and seams stay sharp up close.
const NOISE = `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float ln(float d,float w){return 1.-smoothstep(w*.5,w,abs(d));}
float st(float a,float b){return smoothstep(b-.0015,b+.0015,a);}`;
const { REST: RR, ARM_DIR: RA, LEG_DIR: RL } = REAL;
const ARM = `float ax=abs(p.x);float t=(ax-${RR.uarmL[0].toFixed(3)})*${RA[0].toFixed(4)}+(p.y-${RR.uarmL[1].toFixed(3)})*${RA[1].toFixed(4)};float au=-(ax-${RR.uarmL[0].toFixed(3)})*${RA[1].toFixed(4)}+(p.y-${RR.uarmL[1].toFixed(3)})*${RA[0].toFixed(4)};float arm=step(.0,t)*step(.2,ax)*step(-.105,au);`;
const LOOK = {                                               // each: GLSL that edits `c` (colour), `ro` (roughness), `bu` (height, metres) at rest position p, plus fabric weave size
  jacket: { rough: 0.78, weave: 1, glsl: `vec3 red=vec3(.56,.075,.035),ink=vec3(.026,.036,.055),bone=vec3(.80,.74,.62);${ARM}
    float yo=p.y-(1.335+.05*smoothstep(0.,.2,ax)-.03*step(p.z,0.));c=mix(red,ink,st(yo,.016)*(1.-arm)+arm*(1.-st(t,.47))*st(.05,-t+.05)*0.);c=mix(c,bone,(st(yo,0.)-st(yo,.016))*(1.-arm));
    c=mix(c,ink,arm*(1.-st(t,.115)));c=mix(c,bone,arm*(st(t,.115)-st(t,.131)));c=mix(c,ink,arm*st(t,.485));c=mix(c,ink,1.-st(p.y,.925));c=mix(c,ink*1.6,st(p.y,1.49)*step(ax,.17));
    float hd=step(p.z,-.02)*(1.-smoothstep(-.002,.002,length((p-vec3(0.,1.47,-.14))/vec3(1.15,.8,.75))-.128));c=mix(c,red,hd);c=mix(c,bone,hd*(1.-smoothstep(-.002,.002,length((p-vec3(0.,1.555,-.115))/vec3(1.,.95,.7))-.088)));
    float zip=step(0.,p.z)*step(ax,.03);c=mix(c,vec3(.03),zip*ln(p.x-.004,.0055));bu-=.0025*zip*ln(abs(p.x-.004)-.012,.003);bu+=.0008*zip*ln(p.x-.004,.005)*step(.5,fract(p.y*260.));
    vec2 q=mat2(.93,-.36,.36,.93)*(vec2(ax,p.y)-vec2(.115,1.0));float pk=step(0.,p.z)*(1.-arm);bu-=.0025*pk*ln(q.x,.004)*step(abs(q.y),.066);c=mix(c,vec3(.02),pk*ln(q.x,.004)*step(abs(q.y),.066));
    vec2 b=vec2(p.x,p.y-1.235);float lg=step(p.z,0.)*(1.-arm)*step(p.y,1.4);float mt=max(max(b.y-(.055-abs(b.x)*1.25),-(b.y+.02)),-(max(b.y-(.028-abs(b.x+.005)*1.25),-(b.y+.008))));c=mix(c,bone,lg*(1.-smoothstep(-.001,.001,mt)));
    float seam=max(ln(ax-.155+.02*sin(p.y*9.),.0022)*(1.-arm)*step(p.y,1.34),arm*ln(p.z+.012,.0022));bu-=.0018*seam;c*=1.-.35*seam;` },
  pants: { rough: 0.86, weave: 1.3, glsl: `vec3 sand=vec3(.30,.225,.14),ink=vec3(.03,.035,.045);float ax=abs(p.x)-.095;float t=ax*${RL[0].toFixed(4)}+(p.y-1.)*${RL[1].toFixed(4)};float u=-ax*${RL[1].toFixed(4)}+(p.y-1.)*${RL[0].toFixed(4)};
    c=sand;float kn=step(0.,p.z)*step(abs(u),.062);c=mix(c,sand*.6,kn*st(t,.345)*(1.-st(t,.56)));float ks=kn*(ln(t-.345,.0025)+ln(t-.56,.0025));bu-=.002*ks;c*=1.-.3*min(ks,1.);
    float sd=st(u,.03)*(ln(p.z-.045,.0022)+ln(p.z+.055,.0022))*step(.08,t);bu-=.002*sd;c*=1.-.35*min(sd,1.);c=mix(c,ink,st(t,.825));c=mix(c,vec3(.02),st(u,.05)*st(t,.66)*ln(p.z+.02,.006));` },
  gloves: { rough: 0.7, weave: 1.4, glsl: `${ARM}float h=t-.56;c=vec3(.022,.025,.03);float u=(abs(p.x)-${RR.uarmL[0].toFixed(3)})*.5646+(p.y-1.44)*.8253;c=mix(c,vec3(.56,.075,.035),st(u,.012)*st(h,.02)*(1.-st(h,.085)));bu-=.0015*ln(h-.085,.002);` },
  boots: { rough: 0.62, weave: 0.7, glsl: `p.y+=${(0.1 - RR.footL[1]).toFixed(4)};c=vec3(.035,.038,.045);c=mix(c,vec3(.14,.12,.1),st(p.y,.1)*step(p.z,.01)*(1.-st(p.y,.24)));c=mix(c,vec3(.62,.58,.5),1.-st(p.y,.022));c=mix(c,vec3(.56,.075,.035),ln(p.y-.225,.008));float s=ln(p.z-.02-.35*(p.y-.1),.002);bu-=.0015*s;` },
  head: { rough: 0.55, weave: 0, glsl: `c=vec3(.60,.335,.215);float lip=exp(-pow((p.y-1.6095)/.0085,2.)-pow(p.x/.0195,2.))*smoothstep(.07,.082,p.z);c=mix(c,vec3(.45,.15,.12),lip*.75);float ch=exp(-dot(vec2(abs(p.x)-.043,p.y-1.642)/vec2(.02,.018),vec2(abs(p.x)-.043,p.y-1.642)/vec2(.02,.018)));c=mix(c,vec3(.62,.2,.14),.4*ch*step(0.,p.z));float be=smoothstep(.004,.03,1.637-p.y)*step(0.,p.z+.04)*smoothstep(.022,.034,length(vec2(p.x,p.y-1.6095)))*smoothstep(1.55,1.57,p.y);c=mix(c,vec3(.16,.085,.05),.42*be*(.6+.5*n3(p*900.)));c*=.95+.08*n3(p*260.);` },
  gaiter: { rough: 0.92, weave: 1.2, glsl: `c=vec3(.03,.036,.048);` },
  helmet: { rough: 0.36, weave: 0, glsl: `float ax=abs(p.x);c=vec3(.72,.70,.65);float pad=st(ax,.082)*(1.-st(p.y,1.722));c=mix(c,vec3(.02),pad);ro=mix(ro,.9,pad);c=mix(c,vec3(.02,.024,.03),st(1.765+.1*p.z,p.y)*.0);float str=st(ax,.012)*(1.-st(ax,.02))*st(p.y,1.75);c=mix(c,vec3(.56,.075,.035),str);float in_=1.-smoothstep(.097,.101,length((p-vec3(0.,1.712,-.012))/vec3(1.,1.18,1.2)));c=mix(c,vec3(.015),in_);` },
  frame: { rough: 0.5, weave: 0.6, glsl: `c=vec3(.02,.022,.027);float s=step(p.z,.055);c=mix(c,vec3(.56,.075,.035),s*(1.-smoothstep(.006,.0065,abs(p.y-1.703-.12*(.04-p.z)))));` },
};

// ---- cartoon look: saturated panels, soft light wrap, painted face with blinking eyes and moods
const { REST: TR, ARM_DIR: TA, LEG_DIR: TL } = TOON, f4 = (x) => x.toFixed(4);
const TARM = `float ax=abs(p.x);float t=(ax-${f4(TR.uarmL[0])})*${f4(TA[0])}+(p.y-${f4(TR.uarmL[1])})*${f4(TA[1])};float au=-(ax-${f4(TR.uarmL[0])})*${f4(TA[1])}+(p.y-${f4(TR.uarmL[1])})*${f4(TA[0])};float arm=step(.0,t)*step(.17,ax)*step(-.11,au);`;
const TLOOK = {
  coat: { rough: 0.55, weave: 0.35, glsl: `vec3 sun=vec3(.93,.47,.025),nav=vec3(.02,.055,.15),crm=vec3(.88,.80,.64);${TARM}c=sun;c=mix(c,nav,(1.-arm)*st(p.y,.905+.02*cos(ax*9.)));c=mix(c,crm,(1.-arm)*(st(p.y,.893+.02*cos(ax*9.))-st(p.y,.905+.02*cos(ax*9.))));c=mix(c,nav,arm*st(t,.255));c=mix(c,crm,arm*(st(t,.243)-st(t,.255)));c=mix(c,nav,1.-st(p.y,.578));
    float zip=step(0.,p.z)*step(ax,.03)*step(p.y,1.05);c=mix(c,crm,zip*ln(p.x,.013));bu-=.003*zip*ln(ax-.011,.004);c=mix(c,vec3(.85,.12,.06),zip*(1.-st(length(p.xy-vec2(0.,1.0)),.012)));
    vec2 b=vec2(p.x,p.y-.80);float an=atan(b.x,b.y),rr=length(b),star=rr-(.050+.015*cos(an*5.));float bk=step(p.z,0.)*(1.-arm);c=mix(c,crm,bk*(1.-smoothstep(-.0015,.0015,star)));
    float pk=step(0.,p.z)*(1.-arm);vec2 q=vec2(ax-.105,p.y-.70);float pd=max(abs(q.x)-.045,abs(q.y)-.006);c=mix(c,nav,pk*(1.-smoothstep(-.001,.001,pd)));` },
  pants: { rough: 0.8, weave: 1.0, glsl: `c=vec3(.028,.075,.17);float ax=abs(p.x)-${f4(TR.thighL[0])};float t=ax*${f4(TL[0])}+(p.y-${f4(TR.thighL[1])})*${f4(TL[1])};float u=-ax*${f4(TL[1])}+(p.y-${f4(TR.thighL[1])})*${f4(TL[0])};float sd=st(u,.03)*(st(p.z,-.02)-st(p.z,.02))*step(.06,t);c=mix(c,vec3(.93,.47,.025),sd);bu-=.002*st(u,.03)*(ln(p.z-.021,.003)+ln(p.z+.021,.003));` },
  boots: { rough: 0.6, weave: 0.4, glsl: `c=vec3(.42,.17,.055);float fur=st(p.y,.178);c=mix(c,vec3(.86,.80,.70)*(.85+.3*n3(p*90.)),fur);c=mix(c,vec3(.86,.80,.70),1.-st(p.y,.038));float lc=step(.03,p.z)*step(abs(abs(p.x)-${f4(TR.footL[0])}),.03)*step(.5,fract(p.y*46.))*(1.-fur)*st(p.y,.09);c=mix(c,vec3(.88,.80,.64),lc);` },
  mitts: { rough: 0.85, weave: 1.6, glsl: `${TARM}c=vec3(.75,.045,.03);c=mix(c,vec3(.86,.80,.70)*(.85+.3*n3(p*90.)),1.-st(t,.385));` },
  hair: { rough: 0.5, weave: 0, glsl: `c=mix(vec3(.13,.05,.02),vec3(.24,.10,.04),n3(vec3(atan(p.x,p.z)*16.,p.y*3.,1.)));` },
  hat: { rough: 0.95, weave: 0, glsl: `float yy=p.y-.072*p.z,a=atan(p.x,p.z);float brim=1.-st(yy,1.492);c=mix(vec3(.02,.27,.30),vec3(.86,.80,.70),brim);float bd=(1.-brim)*(st(yy,1.545)-st(yy,1.585));c=mix(c,vec3(.86,.80,.70),bd*step(abs(fract(a*4.1380)-.5)*2.,1.-abs(yy-1.565)*50.));
    float row=fract(yy*62.),k=a*41.38;float kn=abs(fract(k)-.5)*2.;bu+=.0035*(1.-kn*kn)*(.75+.25*sin(6.283*(row+kn*.5)));c*=.84+.18*(1.-kn*kn);` },
  pom: { rough: 1, weave: 0, glsl: `float n=n3(p*70.)*.6+n3(p*150.)*.4;c=vec3(.88,.82,.72)*(.62+.6*n);bu+=.006*n;` },
  scarf: { rough: 0.95, weave: 0, glsl: `float a=atan(p.x,p.z);c=vec3(.78,.05,.035);c=mix(c,vec3(.88,.80,.64),step(.72,fract(a*1.75+p.y*4.)));float k=abs(fract(p.y*95.)-.5)*2.;bu+=.0025*(1.-k*k);c*=.85+.2*(1.-k*k);` },
  frame: { rough: 0.35, weave: 0, glsl: `c=vec3(.86,.16,.06);float s=step(p.z,.115);c=mix(c,vec3(.02,.055,.15),s);c=mix(c,vec3(.88,.80,.64),s*(1.-smoothstep(.007,.008,abs(p.y-1.49-.1*p.z))));` },
  head: { rough: 0.5, weave: 0, face: true, glsl: `float ax=abs(p.x),fr=step(0.,p.z);vec3 skin=vec3(.83,.47,.30);c=skin;
    vec2 e=vec2(ax-.083,p.y-1.312);c=mix(c,vec3(.93,.27,.18),.55*fr*exp(-dot((vec2(ax-.137,p.y-1.232))/vec2(.047,.032),(vec2(ax-.137,p.y-1.232))/vec2(.047,.032))));c=mix(c,vec3(.90,.33,.22),.5*fr*exp(-dot((p.xy-vec2(0.,1.272))/.022,(p.xy-vec2(0.,1.272))/.022)));
    float op=1.-blink,ey=max(op,.06);vec2 E=e/vec2(.041,.058*ey);float d=length(E);float eye=fr*(1.-smoothstep(.95,1.03,d));vec3 ec=vec3(.95,.95,.93);vec2 g=e-vec2(-.004,-.004)-gaze*vec2(sign(p.x),1.);float ir=length(g/vec2(.030,.043));ec=mix(ec,mix(vec3(.20,.075,.02),vec3(.05,.018,.008),smoothstep(-.02,.03,g.y)),1.-smoothstep(.93,1.,ir));ec=mix(ec,vec3(.008),1.-smoothstep(.55,.62,ir));
    vec2 hl=vec2(p.x-sign(p.x)*.083,p.y-1.312)-gaze;ec=mix(ec,vec3(1.),1.-smoothstep(.85,1.,length((hl-vec2(-.010,.018))/vec2(.0105,.0125))));ec=mix(ec,vec3(.9),1.-smoothstep(.8,1.,length((hl-vec2(.011,-.016))/.0055)));
    c=mix(c,ec,eye*step(.12,op));float lid=fr*ln(d-1.,.16)*step(-.1,E.y+(1.-step(.12,op))*9.);c=mix(c,vec3(.035,.014,.008),lid*smoothstep(1.25,.9,abs(E.x)));ro=mix(ro,.08,eye*step(.12,op));
    float bx=(ax-.085)/.045,by=1.394+.006*mood-bx*.010*(1.-mood*.4)-.012*bx*bx+(mood<0.?-.018*mood*(-bx):0.);float br=fr*(1.-smoothstep(.0055,.0085,abs(p.y-by)*(1.+.35*bx)))*(1.-smoothstep(.9,1.05,abs(bx)));c=mix(c,vec3(.13,.05,.02),br);
    float mx=p.x/.052,my=p.y-1.198;float smile=fr*step(abs(mx),1.);float top=.012*mx*mx*1.0-.001,bot=top-.040*(1.-mx*mx)*max(mood,.15);float mo=smile*st(my,bot)*(1.-st(my,top))*step(0.,mood);vec3 mc=mix(vec3(.22,.02,.02),vec3(.75,.16,.13),1.-st(my,bot+.013*(1.-mx*mx)));mc=mix(mc,vec3(.95),st(my,top-.0095));c=mix(c,mc,mo);
    float oh=fr*(1.-smoothstep(.9,1.05,length(vec2(p.x/.019,(my+.008)/.024))))*step(mood,-.01);c=mix(c,vec3(.2,.02,.02),oh);c=mix(c,vec3(.45,.12,.09),fr*step(0.,mood)*ln(my-top,.0042)*(1.-smoothstep(1.,1.12,abs(mx))));` },
};
const TU = { blink: { value: 0 }, mood: { value: 1 }, gaze: { value: new THREE.Vector2() } };
function material(name, env, toon) {
  if (name === 'lens') return new THREE.MeshPhysicalMaterial({ color: 0x5a2a10, roughness: 0.06, metalness: 0.85, clearcoat: 1, envMap: env, envMapIntensity: 1.5, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessRange: [260, 420] });
  const L = (toon ? TLOOK : LOOK)[name], m = new THREE.MeshStandardMaterial({ roughness: L.rough, envMap: name === 'helmet' || toon && (name === 'coat' || name === 'head' || name === 'frame') ? env : null, envMapIntensity: toon ? 0.22 : 0.55 });
  m.onBeforeCompile = (s) => {
    if (L.face) Object.assign(s.uniforms, TU);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest;${L.face ? 'uniform float blink,mood;uniform vec2 gaze;' : ''}${NOISE}
      void look(vec3 p,inout vec3 c,inout float ro,inout float bu){${L.glsl}
        ${L.weave ? `bu+=(n3(p*vec3(70.,46.,70.))-.5)*${toon ? '.0008' : '.0032'}+(n3(p*190.)-.5)*.0007*float(${L.weave.toFixed(1)});c*=.9+.2*n3(p*38.);` : ''}}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat lkR=roughness,lkB=0.;{vec3 c=diffuseColor.rgb;look(vRest,c,lkR,lkB);diffuseColor.rgb=c;}')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=lkR;')
      .replace('#include <normal_fragment_maps>', `{vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);float far=1.-smoothstep(6.,16.,length(vViewPosition));vec2 g=vec2(dFdx(lkB),dFdy(lkB))*far;
        vec3 r1=cross(dy,normal),r2=cross(normal,dx);float det=dot(dx,r1);vec3 gr=sign(det)*(g.x*r1+g.y*r2);normal=normalize(abs(det)*normal-gr);}`);
    if (toon) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float fr0=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.6);outgoingLight+=diffuseColor.rgb*(.10${L.face ? '+vec3(.10,.02,.0)' : ''})+mix(diffuseColor.rgb,vec3(.75,.86,1.),.45)*fr0*.34;\n#include <opaque_fragment>`);   // soft fill and rim light
    else if (name !== 'head' && L.weave) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*.22*pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);\n#include <opaque_fragment>');   // cloth fuzz at grazing angles
  };
  m.customProgramCacheKey = () => 'rider-' + toon + name; return m;
}

async function loadBody(url) {
  const buf = await (await fetch(url)).arrayBuffer(), len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))), o = 4 + len;
  return head.map((h) => {
    const g = new THREE.BufferGeometry(), P = new Int16Array(buf, o + h.p, h.n * 3), pos = new Float32Array(h.n * 3); for (let i = 0; i < pos.length; i++) pos[i] = P[i] / 16000;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(buf, o + h.q, h.n * 4), 4), 3, 0, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, o + h.j, h.n * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, o + h.w, h.n * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o + h.x, h.i), 1));
    return [h.name, g];
  });
}

function buildBoard(env) {
  const g = new THREE.Group(), L = 0.78, NL = 72, NW = 10, pos = [], uv = [], idx = [];
  const half = (y) => { const e = Math.max(0, Math.abs(y) - 0.6) / 0.18; return (0.126 + 0.0225 * Math.min(1, Math.abs(y) / 0.6) ** 2) * Math.sqrt(Math.max(0, 1 - e ** 2.3)); }, lift = (y) => 0.0 + 2.1 * Math.max(0, Math.abs(y) - 0.56) ** 2;
  for (const [top, dy] of [[1, 0.012], [0, 0]]) for (let i = 0; i <= NL; i++) for (let j = 0; j <= NW; j++) { const u = i / NL * 2 - 1, y = L * Math.sin(u * Math.PI / 2) * 0.5 + L * u * 0.5, w = (j / NW * 2 - 1) * (half(y) - (top ? 0.002 : 0)); pos.push(w, lift(y) + dy, y); uv.push(0.5 - w / 0.32, 0.5 + y / (2 * L)); }
  const W = NW + 1, S = (NL + 1) * W; for (let i = 0; i < NL; i++) for (let j = 0; j < NW; j++) { const a = i * W + j; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); const b = a + S; idx.push(b, b + 1, b + W, b + 1, b + W + 1, b + W); }
  const nTB = idx.length; for (let i = 0; i < NL; i++) for (const j of [0, NW]) { const a = i * W + j, b = a + S; j ? idx.push(a, a + W, b, b, a + W, b + W) : idx.push(a, b, a + W, b, b + W, a + W); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.addGroup(0, nTB, 0); geo.addGroup(nTB, idx.length - nTB, 1); geo.computeVertexNormals();
  let map = null; if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = 256; c.height = 1248; const x = c.getContext('2d'), H = c.height;   // top sheet: mountains under a low sun
    x.fillStyle = '#0f4c55'; x.fillRect(0, 0, 256, H); for (const s of [0, 1]) { x.save(); if (s) { x.translate(256, H); x.rotate(Math.PI); } x.fillStyle = '#e9b44c'; x.beginPath(); x.arc(128, 235, 62, 0, 7); x.fill();
      for (const [y, col, a] of [[300, '#e3ddcc', 0], [372, '#7fb0a8', 2], [444, '#1b6f78', 4]]) { x.fillStyle = col; x.beginPath(); x.moveTo(0, H / 2); for (let i = 0; i <= 8; i++) x.lineTo(i * 32, y + ((i + a) % 2 ? -46 : 26) + 14 * Math.sin(i * 2.3 + a)); x.lineTo(256, H / 2); x.fill(); } x.restore(); }
    x.fillStyle = '#0b2f36'; x.fillRect(0, H / 2 - 60, 256, 120); x.fillStyle = '#e3ddcc'; x.font = '800 58px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.save(); x.translate(128, H / 2); x.rotate(Math.PI / 2); x.fillText('RS', 0, 4); x.restore();
    map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; }
  const m = new THREE.Mesh(geo, [new THREE.MeshPhysicalMaterial({ map, envMap: env, envMapIntensity: 0.3, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.2, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: 0x9aa4ab, envMap: env, roughness: 0.3, metalness: 0.9, side: THREE.DoubleSide })]); m.castShadow = true; g.add(m);
  // bindings: base plate, curved highback, two straps
  const dark = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.5 }), strap = new THREE.MeshStandardMaterial({ color: 0x3a3d43, roughness: 0.6 });
  const binds = [0.26, -0.26].map((z) => { const b = new THREE.Group(); b.position.set(0, 0.014, z); g.add(b); const add = (q, mt) => { const o = new THREE.Mesh(q, mt); o.castShadow = true; b.add(o); return o; };
    add(new THREE.CylinderGeometry(0.052, 0.056, 0.012, 24), dark).position.y = 0.006; const pl = add(new THREE.CapsuleGeometry(0.052, 0.13, 6, 14), dark); pl.rotation.x = Math.PI / 2; pl.scale.z = 0.24; pl.position.y = 0.014;
    const hb = add(new THREE.CylinderGeometry(0.092, 0.078, 0.2, 20, 1, true, Math.PI - 0.95, 1.9), new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.5, side: THREE.DoubleSide })); hb.position.set(0, 0.15, -0.012); hb.rotation.x = 0.1;
    for (const [y, zz, r, t] of [[0.088, 0.055, 0.068, 0.72], [0.038, 0.13, 0.06, 0.35]]) { const s = add(new THREE.TorusGeometry(r, 0.011, 8, 22, Math.PI), strap); s.position.set(0, y - 0.03, zz); s.rotation.x = -t; s.scale.set(1.02, 0.9, 2); }
    return b; });
  return { g, binds };
}

export function makeRider(scene, { body = typeof document !== 'undefined', env = null, style = 'real' } = {}) {
  const toon = style === 'toon', RIG = toon ? TOON : REAL, { BONES, B, REST, ARM_DIR, LEG_DIR, THIGH, SHIN, UARM, FARM, stance: ST, leg: KL, arm: KA } = RIG, LEG = THIGH + SHIN;
  const g = new THREE.Group(); scene.add(g);
  const { g: board, binds } = buildBoard(env); g.add(board); board.scale.set(...RIG.board); for (const b of binds) { b.position.z = Math.sign(b.position.z) * ST / RIG.board[2]; if (toon) { b.scale.set(1.5, 1.45, 1.22); b.children[2].scale.y = 0.5; b.children[2].position.y = 0.085; } }
  const bones = BONES.map(([n]) => { const b = new THREE.Bone(); b.name = n; g.add(b); return b; }), skel = new THREE.Skeleton(bones, BONES.map(([, p]) => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2])));
  const ready = body ? loadBody(new URL('../../assets/' + RIG.file, import.meta.url)).then((parts) => { for (const [name, geo] of parts) { const m = new THREE.SkinnedMesh(geo, material(name, env, toon)); m.bind(skel, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = !['head', 'lens', 'frame', 'gaiter', 'scarf'].includes(name); m.receiveShadow = name !== 'lens'; g.add(m); } }) : Promise.resolve();

  const qOf = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  const basis = (o, x, y, z) => o.quaternion.copy(qOf(x, y, z));
  const setBone = (n, p, q) => { const b = bones[B[n]]; b.position.copy(p); b.quaternion.copy(q); return q; };
  const swing = (q, rest, dir) => new THREE.Quaternion().setFromUnitVectors(V(...rest).applyQuaternion(q).normalize(), dir.clone().normalize()).multiply(q);   // least-twist: cloth does not wring
  function bend(a, b, l1, l2, pole) {                        // joint position of a two-bone chain, b pulled in if out of reach
    const d = b.clone().sub(a); let L = d.length(); if (L > (l1 + l2) * 0.995) { L = (l1 + l2) * 0.995; } d.normalize();
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    return [a.clone().addScaledVector(d, x).addScaledVector(p, h), a.clone().addScaledVector(d, L)];
  }
  const st = { t: 0, roll: 0, up: 0, edge: 0, press: 0, sway: 0, crouch: 0.78, lean: 0, wind: 0, face: 1, k: 0 };
  // cartoon extras: blinking, moods, and a scarf tail that streams behind (a small rope simulation)
  const tail = toon && body ? makeTail(g) : null; let nextBlink = 2, gz = 0;
  function face3(dt, s, shaky, fell, hq, neck, F, R) {
    nextBlink -= dt; if (nextBlink < -0.14) nextBlink = 1.6 + Math.random() * 3; TU.blink.value = nextBlink < 0 ? Math.sin(Math.min(1, -nextBlink / 0.14) * Math.PI) : 0; if (fell) TU.blink.value = 1;
    TU.mood.value += ((fell || shaky > 0.35 || s.air && s.airTime > 0.25 ? -1 : 0.55 + 0.45 * Math.min(1, s.speed / 8)) - TU.mood.value) * (1 - Math.exp(-dt / 0.09)); gz += (Math.max(-1, Math.min(1, s.edge * 1.3)) - gz) * (1 - Math.exp(-dt / 0.15)); TU.gaze.value.set(gz * 0.006, 0);
    tail?.update(dt, V(-0.07, 0.03, -0.15).applyQuaternion(bones[B.chest].quaternion).add(neck), V(...s.vel).negate(), R);
  }
  // s: BoardSim, face: +1 regular (chest to the right), -1 goofy
  function update(s, dt, face) {
    const seat = s.seat, n = seat ? V(0, 1, 0) : V(...s.t.normal(s.pos[0], s.pos[2])), ax = s._axes(n.toArray()), F = V(...ax.f), R = V(...ax.r), P = V(...s.pos), ride = seat && V(Math.sin(seat.dir), 0, -Math.cos(seat.dir));
    if (seat) { R.copy(ride).multiplyScalar(face); F.crossVectors(n, R); }       // sitting on a chairlift, facing the way it goes, board hanging across
    const ease = (k) => 1 - Math.exp(-dt / k), fell = s.fallen > 0;
    st.k += ((fell ? 1 : 0) - st.k) * ease(0.15);
    // Body language is deliberately larger than the physics needs: stand tall between turns, sink deep into them.
    st.t += dt; st.edge += (s.edge - st.edge) * ease(0.09); st.press += (s.pitch * 180 / Math.PI / 30 - st.press) * ease(0.1);
    const deep = Math.min(1, Math.abs(st.edge) / 0.85), moving = Math.min(1, s.speed / 5), shaky = fell ? 0 : Math.max(0, (s.unstable - 0.2) / 0.8), wob = Math.sin(st.t * 11) * shaky;
    const tall = s.air ? 0.5 : 0.86 - 0.36 * deep * (0.4 + 0.6 * moving) - 0.12 * Math.max(0, s.out.load - 1) - 0.09 * Math.abs(st.press) - 0.004 * s.speed;
    st.crouch += (Math.min(0.86, Math.max(0.42, tall)) - st.crouch) * ease(0.1);
    st.wind += (Math.max(-1, Math.min(1, s.input.twist + s.yawRate * 0.15)) - st.wind) * ease(0.15);
    const e = s.edge, bUp = n.clone().multiplyScalar(Math.cos(e)).addScaledVector(R, Math.sin(e)), bR = R.clone().multiplyScalar(Math.cos(e)).addScaledVector(n, -Math.sin(e));
    const base = P.clone().addScaledVector(n, 0.135 * Math.abs(Math.sin(e)) + 0.01);
    if (fell) base.addScaledVector(n, 0.12 * st.k);
    if (seat) base.set(seat.x, seat.y, seat.z).addScaledVector(ride, 0.32 + LEG * 0.62).addScaledVector(Y, 0.06 - LEG * 0.72 + 0.03 * Math.sin(st.t * 1.7));
    board.position.copy(base); const X = V().crossVectors(bUp, F); basis(board, X, bUp, F);   // x = up cross forward (left), symmetric shape
    st.lean += (Math.max(-1.12, Math.min(1.12, s.lean * (1 + 0.3 * moving))) - st.lean) * ease(0.05);
    const lean = st.lean + wob * 0.16, up = n.clone().multiplyScalar(Math.cos(lean)).addScaledVector(R, Math.sin(lean));
    st.roll = fell ? st.roll + Math.min(7, s.speed) * 0.55 * dt : 0;
    if (st.k > 0.01) up.multiplyScalar(1 - st.k).addScaledVector(R, -face * st.k * Math.cos(st.roll)).addScaledVector(F, st.k * Math.sin(st.roll)).addScaledVector(n, 0.12 * st.k).normalize();   // down on the snow, spinning as it slides
    const press = st.press, H = base.clone().addScaledVector(up, (st.crouch + 0.05) * KL).addScaledVector(F, press * 0.27 * KL + Math.cos(st.t * 8) * shaky * 0.09).addScaledVector(R, -face * 0.06);
    if (seat) H.set(seat.x, seat.y + 0.14, seat.z).addScaledVector(ride, 0.2);
    if (st.k > 0.01) H.y = Math.max(H.y, s.t.height(H.x, H.z) + (toon ? 0.2 : 0.16));
    const nose = F.clone().multiplyScalar(s.switch);
    const tUp = up.clone().addScaledVector(Y, 0.45 * (1 - st.k)).addScaledVector(R, face * (0.24 + 0.22 * deep) + wob * 0.45).addScaledVector(F, press * 0.3).addScaledVector(nose, 0.1).normalize();
    const chest = R.clone().multiplyScalar(face * 0.8).addScaledVector(nose, 0.62 + 0.55 * st.wind * face + 0.25 * deep).addScaledVector(R, st.wind * 0.5); if (seat) { tUp.copy(Y).addScaledVector(ride, -0.12).normalize(); chest.copy(ride).addScaledVector(F, 0.18 * Math.sin(st.t * 0.37)); } chest.addScaledVector(tUp, -chest.dot(tUp)).normalize();
    const side = V().crossVectors(tUp, chest).normalize();   // wearer's left
    // spine: pelvis stays with the legs, the chest turns towards the nose
    const pUp = up.clone().lerp(tUp, 0.45).normalize(), pF = R.clone().multiplyScalar(face).addScaledVector(nose, seat ? 0 : 0.2 + 0.2 * st.wind * face); pF.addScaledVector(pUp, -pF.dot(pUp)).normalize();
    const pq = qOf(V().crossVectors(pUp, pF).normalize(), pUp, pF), cq = qOf(side, tUp, chest), at = (o, q, n, from) => V(...REST[n]).sub(V(...REST[from])).applyQuaternion(q).add(o);
    setBone('pelvis', H, pq); const sp = at(H, pq, 'spine', 'pelvis'), sq = setBone('spine', sp, pq.clone().slerp(cq, 0.5)), cp = at(sp, sq, 'chest', 'spine'); setBone('chest', cp, cq);
    const neck = at(cp, cq, 'head', 'chest'), look = (seat ? ride.clone().addScaledVector(F, 0.9 * Math.sin(st.t * 0.37)) : nose.clone().addScaledVector(chest, 0.22)), hUp = tUp.clone().addScaledVector(Y, 0.6).normalize(); look.addScaledVector(hUp, -look.dot(hUp)).normalize();
    if (toon) { const bob = 0.05 * Math.sin(st.t * 9) * moving * (1 - deep); hUp.addScaledVector(R, bob - wob * 0.5).normalize(); look.addScaledVector(hUp, -look.dot(hUp)).normalize(); }
    const hq = setBone('head', neck, qOf(V().crossVectors(hUp, look).normalize(), hUp, look));
    if (toon) face3(dt, s, shaky, fell, hq, neck, F, R);
    const lead = side.dot(F) > 0 ? 1 : -1;
    ['L', 'R'].forEach((S, i) => {                           // feet: duck stance, toes over the toe edge
      const w = (i ? -1 : 1) * lead, toe = bR.clone().multiplyScalar(face).addScaledVector(F, 0.22 * w).normalize(), fq = qOf(V().crossVectors(bUp, toe).normalize(), bUp, toe), sole = base.clone().addScaledVector(F, ST * w).addScaledVector(bUp, toon ? 0.03 : 0.034), foot = sole.clone().addScaledVector(bUp, 0.1).addScaledVector(toe, -0.03), hip = at(H, pq, 'thigh' + S, 'pelvis');
      const [knee, end] = bend(foot, hip, SHIN, THIGH, R.clone().multiplyScalar(face).addScaledVector(F, 0.42 * w)), ld = [LEG_DIR[0] * (i ? -1 : 1), LEG_DIR[1], 0], tq = setBone('thigh' + S, hip, swing(pq, ld, knee.clone().sub(end)));
      setBone('shin' + S, knee, swing(tq, ld, foot.clone().sub(knee))); setBone('foot' + S, foot, fq); const bd = binds[w > 0 ? 0 : 1]; bd.rotation.y = Math.atan2(-face, 0.22 * w);
    });
    const spread = 0.46 + 0.14 * deep + (s.air ? 0.12 : 0) + 0.1 * shaky, inner = Math.sign(st.edge) || 1, flail = Math.max(shaky, st.k * Math.min(1, s.speed / 3));
    ['L', 'R'].forEach((S, i) => {
      const w = i ? -1 : 1, sh = at(cp, cq, 'uarm' + S, 'chest'), rest = [ARM_DIR[0] * w, ARM_DIR[1], 0];
      const hand = sh.clone().addScaledVector(side, spread * 0.8 * w * KA).addScaledVector(chest, (0.16 + 0.26 * st.wind * w) * KA).addScaledVector(tUp, (toon ? 0.02 : -0.16) * KA + 0.25 * st.k);
      // inside hand reaches for the snow, outside hand comes up for balance; arms windmill when balance goes
      const inside = side.dot(R) * w * inner; hand.addScaledVector(Y, -0.42 * KA * deep * moving * inside);
      hand.addScaledVector(tUp, 0.4 * flail * Math.sin(st.t * 13 + i * 2.6)).addScaledVector(chest, 0.3 * flail * Math.cos(st.t * 13 + i * 2.6));
      if (seat) hand.copy(H).addScaledVector(ride, 0.26).addScaledVector(side, 0.17 * w).addScaledVector(Y, toon ? 0.2 : 0.13);
      hand.y = Math.max(hand.y, s.t.height(hand.x, hand.z) + 0.05);
      const [el, end] = bend(sh, hand, UARM, FARM, tUp.clone().multiplyScalar(-1).addScaledVector(chest, -0.5)), uq = setBone('uarm' + S, sh, swing(cq, rest, el.clone().sub(sh))), fq = setBone('farm' + S, el, swing(uq, rest, end.clone().sub(el)));
      setBone('hand' + S, end, swing(fq, rest, end.clone().sub(el).normalize().addScaledVector(tUp, 0.12).addScaledVector(chest, 0.15)));
    });
    return { F, R, n, P, bR, headHeight: neck.y - s.t.height(neck.x, neck.z) };
  }
  return { update, group: g, ready, bones, dispose() { scene.remove(g); g.traverse((o) => { o.geometry?.dispose(); [o.material].flat().forEach((m) => { m?.map?.dispose(); m?.dispose(); }); }); } };
}

function makeTail(g) {
  const N = 9, L = 0.075, W = 0.058, P = Array.from({ length: N }, () => V()), Q = P.map((p) => p.clone()), pos = new Float32Array(N * 2 * 3), uv = [], idx = []; let init = false, t = 0;
  for (let i = 0; i < N; i++) { uv.push(0, i / (N - 1), 1, i / (N - 1)); if (i) { const a = i * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const c = document.createElement('canvas'); c.width = 64; c.height = 512; const x = c.getContext('2d'); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f0e6d0' : '#e0402f'; x.fillRect(0, i * 60, 64, 60); } x.fillStyle = 'rgba(0,0,0,.10)'; for (let i = 0; i < 16; i++) x.fillRect(i * 4, 0, 1.6, 480); for (let i = 0; i < 10; i++) { x.fillStyle = '#e0402f'; x.fillRect(i * 6.4, 480, 4, 32); } const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.flipY = false;
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, transparent: false, alphaTest: 0.5, roughness: 0.95, side: THREE.DoubleSide })); m.castShadow = true; m.frustumCulled = false; g.add(m);
  return { update(dt, root, wind, right) {
    dt = Math.min(dt, 0.033); t += dt; if (!init || P[0].distanceTo(root) > 1.5) { init = true; P.forEach((p, i) => { p.copy(root).y -= i * L; Q[i].copy(p); }); }
    const move = root.clone().sub(P[0]); for (let i = 0; i < N; i++) { P[i].add(move); Q[i].add(move); }                   // simulate in the rider's frame, driven by the airflow
    const sp = wind.length(), acc = wind.clone().multiplyScalar(3.4); acc.y -= 9; for (let i = 1; i < N; i++) { const v = P[i].clone().sub(Q[i]).multiplyScalar(0.90); Q[i].copy(P[i]); P[i].add(v).addScaledVector(acc, dt * dt).addScaledVector(right, Math.sin(t * (7 + sp) - i * 0.9) * sp * 0.0011).addScaledVector(Y, Math.sin(t * (9 + sp) - i * 1.1) * sp * 0.0009); }
    for (let k = 0; k < 6; k++) for (let i = 1; i < N; i++) { const d = P[i].clone().sub(P[i - 1]), l = d.length() || 1; P[i].addScaledVector(d, (L - l) / l); }
    for (let i = 0; i < N; i++) { const d = (i ? P[i].clone().sub(P[i - 1]) : P[1].clone().sub(P[0])).normalize(), s = V().crossVectors(d, Math.abs(d.y) > 0.9 ? right.clone().cross(Y) : Y).normalize().multiplyScalar(W * (0.75 + 0.35 * i / N)); pos.set([P[i].x - s.x, P[i].y - s.y, P[i].z - s.z, P[i].x + s.x, P[i].y + s.y, P[i].z + s.z], i * 6); }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  } };
}

// Small sky-and-snow scene turned into a reflection map for lens, helmet and board
export function makeEnv(renderer) {
  const sc = new THREE.Scene(), geo = new THREE.SphereGeometry(10, 32, 24), col = [], p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10, c = y > 0.02 ? new THREE.Color(0xdcebf6).lerp(new THREE.Color(0x3f7fc0), Math.min(1, y * 1.5)) : y > -0.06 ? new THREE.Color(0x6f88a0) : new THREE.Color(0xe8eef4); col.push(c.r, c.g, c.b); } geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  sc.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))); const s = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(30, 25, 18) })); s.position.set(5.5, 6, -3.6); sc.add(s);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(sc, 0.01).texture; g.dispose(); return t;
}

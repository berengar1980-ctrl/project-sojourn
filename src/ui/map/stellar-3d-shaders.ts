// Analytic sphere intersections: the visible surface is sampled in three dimensions,
// not from a fixed top-down sprite. The same shader handles all planet biomes.
export const stellarVertexShader = `
attribute vec2 aPosition;
varying vec2 vPosition;
void main() {
  vPosition = aPosition;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const stellarFragmentShader = `
precision highp float;
varying vec2 vPosition;
uniform vec3 uLight, uColorCore, uColorCorona;
uniform vec4 uCameraTrig, uSpinTrig;
uniform vec3 uHalfVector;
uniform float uTime, uSeed, uKind, uExtent;

float hash(vec3 p) {
  p = fract(p * .3183099 + vec3(.11,.29,.47)) * 17.;
  return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
}
float noise3(vec3 p) {
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),
    mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),
    mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fb(vec3 p) {
  float v=0., a=.53;
  for(int i=0;i<5;i++){
    v+=a*noise3(p);
    p=mat3(.00,.80,.60,-.80,.36,-.48,-.60,-.48,.64)*p*2.08+vec3(13.1,7.3,5.7);
    a*=.49;
  }
  return v;
}
vec3 rotateZ(vec3 p,vec2 cs) {
  return vec3(cs.x*p.x-cs.y*p.y,cs.y*p.x+cs.x*p.y,p.z);
}
vec3 worldNormal(vec3 p) {
  float c=uCameraTrig.z,s=uCameraTrig.w;
  return rotateZ(vec3(p.x,-p.y*c+p.z*s,p.y*s+p.z*c),vec2(uCameraTrig.x,-uCameraTrig.y));
}
vec3 stellarSurface(vec3 p, float limb) {
  vec3 q=p*13.;
  float sw=fb(p*5.+vec3(uTime*.03,0.,0.));
  q+=vec3(sw*3.,sw*2.,sw*4.);
  float g=fb(q+vec3(0.,uTime*.05,0.));
  float cells=1.-abs(noise3(q*7.+vec3(uTime*.06))-.5)*2.;
  float heat=clamp(g*.72+cells*.30,0.,1.);
  vec3 c=mix(vec3(.39,.025,.002),vec3(1.,.34,.018),smoothstep(.15,.55,heat));
  c=mix(c,vec3(1.,.87,.35),smoothstep(.53,.87,heat));
  c+=vec3(.27,.12,.02)*pow(max(0.,1.-abs(noise3(q*2.8)-.5)*2.),12.);
  c=mix(c,c*mix(uColorCorona,uColorCore,smoothstep(.35,.8,heat)),.38);
  return clamp(c*(1.38-limb*.32),0.,1.);
}
vec4 atmosphere(vec2 p,float r) {
  if(r>=uExtent) return vec4(0.);
  if(uKind<.5) {
    float a=atan(p.y,p.x);
    float ray=fb(vec3(p/r*19.,r*3.-uTime*.16));
    float filament=pow(max(0.,sin(a*39.+ray*8.+uTime*.2)),8.);
    float loop=exp(-abs(r-1.08-.25*pow(abs(sin(a*7.+uTime*.08)),3.))*95.);
    float alpha=exp(-(r-1.)*7.)*(.22+ray*.7+filament*.7)+loop*.16;
    vec3 glow=mix(vec3(1.,.27+ray*.36,.035),uColorCorona,.35);
    float fade=1.-smoothstep(1.75,uExtent,r);
    return vec4(glow,clamp(alpha,0.,.95)*fade);
  }
  if(uKind>3.5 && uKind<5.5) return vec4(0.);
  vec3 air=uKind>1.5 && uKind<2.5?vec3(1.,.55,.23):vec3(.23,.57,1.);
  if(uKind>5.5) air=vec3(.82,.65,.42);
  float day=.25+.75*max(dot(worldNormal(vec3(p/r,0.)),uLight),0.);
  return vec4(air,exp(-(r-1.)*38.)*.64*day*(1.-smoothstep(1.08,uExtent,r)));
}
vec3 planetSurface(vec3 p,vec3 normal,float limb) {
  vec3 q=p+(vec3(noise3(p*3.+4.),noise3(p*3.+11.),noise3(p*3.+19.))-.5)*.37
    +vec3(uSeed*19.,uKind*8.,uSeed*7.);
  float h=0., climate=0., ice=0.;
  float detail=fb(q*39.), lat=abs(p.z);
  if(uKind<5.5) h=fb(q*3.1);
  if(uKind<2.5 || uKind>5.5) climate=fb(q*5.7);
  if(uKind<3.5) ice=smoothstep(.72,.93,lat+(h-.48)*.35);
  float water=0.;
  vec3 c;
  if(uKind<1.5) {
    float land=smoothstep(.479,.493,h), shallow=smoothstep(.29,.485,h);
    vec3 ocean=mix(vec3(.012,.038,.105),vec3(.025,.16,.28),shallow);
    ocean=mix(ocean,vec3(.11,.43,.48),pow(shallow,12.));
    vec3 soil=mix(vec3(.57,.40,.22),vec3(.13,.29,.12),smoothstep(.40,.63,climate+(1.-lat)*.12));
    soil=mix(soil,vec3(.46,.43,.39),smoothstep(.59,.76,h));
    soil=mix(soil,vec3(.84,.88,.88),smoothstep(.68,.81,h+lat*.06));
    c=mix(mix(ocean,soil,land),vec3(.83,.91,.94),ice);
    water=(1.-land)*(1.-ice);
  } else if(uKind<2.5) {
    float dune=sin((p.x+p.y*.8+climate*.3)*145.+noise3(q*24.)*4.)*.5+.5;
    c=mix(vec3(.39,.16,.072),vec3(.83,.55,.27),smoothstep(.30,.66,h+climate*.07));
    c*=.84+.16*dune;
    water=1.-smoothstep(.285,.31,h);
    c=mix(c,vec3(.025,.18,.20),water);
    c=mix(c,vec3(.92,.83,.68),ice*.5);
  } else if(uKind<3.5) {
    water=1.-smoothstep(.37,.45,h+lat*.18);
    float fissure=pow(1.-abs(noise3(q*26.)-.5)*2.,15.);
    c=mix(vec3(.33,.57,.72),vec3(.89,.94,.97),smoothstep(.30,.67,h));
    c=mix(c,vec3(.035,.12,.21),max(water,fissure*.38));
    c=mix(c,vec3(.94,.97,.99),ice);
  } else if(uKind<4.5) {
    c=mix(vec3(.065,.044,.038),vec3(.43,.26,.16),h);
    c+=vec3(.75,.11,.015)*pow(1.-abs(noise3(q*19.)-.5)*2.,19.);
  } else if(uKind<5.5) {
    c=mix(vec3(.15,.14,.13),vec3(.60,.54,.45),h);
  } else {
    float band=sin(p.z*54.+fb(q*9.)*8.)*.5+.5;
    c=mix(vec3(.30,.15,.09),vec3(.86,.69,.45),band);
    c=mix(c,vec3(.91,.83,.71),smoothstep(.50,.75,climate)*.75);
  }
  c*=.81+detail*.36;
  if(uKind<3.5) {
    vec3 cloudPoint=rotateZ(p,uSpinTrig.zw)*10.+q*.8;
    float clouds=smoothstep(.51,.70,fb(cloudPoint));
    c=mix(c,vec3(.93,.95,.98),clouds*(uKind>1.5 && uKind<2.5?.24:.72));
  }
  float nd=dot(normal,uLight);
  float diffuse=.10+.90*pow(max(nd,0.),.72);
  float spec=0.;
  if(water>0.) spec=pow(max(dot(normal,uHalfVector),0.),50.)*water;
  vec3 air=uKind>1.5 && uKind<2.5?vec3(.83,.35,.12):vec3(.12,.42,.90);
  float haze=uKind<3.5 || uKind>5.5?pow(limb,2.4)*smoothstep(-.2,.25,nd)*.55:0.;
  return c*diffuse+spec*.8+haze*air;
}
void main() {
  vec2 p=vPosition*uExtent;
  float r2=dot(p,p);
  if(r2>1.) {
    gl_FragColor=atmosphere(p,sqrt(r2));
    return;
  }
  float depth=sqrt(max(0.,1.-r2));
  vec3 normal=worldNormal(vec3(p,depth));
  vec3 surface=rotateZ(normal,uSpinTrig.xy);
  float limb=1.-depth;
  vec3 color=uKind<.5?stellarSurface(surface,limb):planetSurface(surface,normal,limb);
  gl_FragColor=vec4(clamp(color,0.,1.),1.);
}
`;

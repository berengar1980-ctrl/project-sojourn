import { stellarNoiseShader } from './stellar-material-shaders';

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
uniform float uTime, uKind, uExtent;
uniform sampler2D uSurface, uClouds;

${stellarNoiseShader}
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
vec2 sphereUV(vec3 p) {
  return vec2(atan(p.y,p.x)/6.28318530718+.5,asin(clamp(p.z,-1.,1.))/3.14159265359+.5);
}
vec3 planetSurface(vec3 p,vec3 normal,float limb) {
  vec4 material=texture2D(uSurface,sphereUV(p));
  vec3 c=material.rgb;
  float water=material.a;
  if(uKind<3.5) {
    float clouds=texture2D(uClouds,sphereUV(rotateZ(p,uSpinTrig.zw))).r;
    c=mix(c,vec3(.93,.95,.98),clouds*(uKind>1.5 && uKind<2.5?.24:.72));
  }
  float nd=dot(normal,uLight);
  float diffuse=.24+.76*pow(max(nd,0.),.72);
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

// One authoritative material recipe for the fixed, spherical GPU textures.
export const stellarNoiseShader = `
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
`;

export const stellarPlanetMaterialShader = `
vec3 terrainPoint(vec3 p) {
  return p+(vec3(noise3(p*3.+4.),noise3(p*3.+11.),noise3(p*3.+19.))-.5)*.37
    +vec3(uSeed*19.,uKind*8.,uSeed*7.);
}
vec4 planetMaterial(vec3 p) {
  vec3 q=terrainPoint(p);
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
  return vec4(clamp(c,0.,1.),water);
}
float planetCloudMask(vec3 p) {
  return smoothstep(.51,.70,fb(p*10.+terrainPoint(p)*.8));
}
`;

export const stellarBakeFragmentShader = `
precision highp float;
varying vec2 vPosition;
uniform float uSeed, uKind, uBakeCloud;
${stellarNoiseShader}
${stellarPlanetMaterialShader}
void main() {
  vec2 uv=vPosition*.5+.5;
  float longitude=(uv.x-.5)*6.28318530718;
  float latitude=(uv.y-.5)*3.14159265359;
  float c=cos(latitude);
  vec3 p=vec3(c*cos(longitude),c*sin(longitude),sin(latitude));
  if(uBakeCloud>.5) {
    gl_FragColor=vec4(planetCloudMask(p),0.,0.,1.);
  } else {
    gl_FragColor=planetMaterial(p);
  }
}
`;

import * as T from 'three'
import { mesh, PI } from '../core/math.js'
import { time } from '../materials/surfaces.js'

// Two intersecting, animated sheets with independent turbulent fronts.
// Height drives both the taper and the emissive temperature.
const flame = new T.ShaderMaterial({
  uniforms: { tick: time },
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
  blending: T.AdditiveBlending,
  vertexShader: `
    varying vec2 coord;
    varying float phase;
    void main(){
      coord=uv;phase=modelMatrix[3].x*2.7+modelMatrix[0].x*5.4;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }
  `,
  fragmentShader: `
    uniform float tick;
    varying vec2 coord;
    varying float phase;
    float random(vec2 p){return fract(sin(dot(p,vec2(7.23,44.36)))*3691.7);}
    float noise(vec2 p){
      vec2 i=floor(p),u=fract(p);
      u=u*u*(3.-2.*u);
      return mix(mix(random(i),random(i+vec2(1.,0.)),u.x),mix(random(i+vec2(0.,1.)),random(i+1.),u.x),u.y);
    }
    void main(){
      float y=coord.y,x=coord.x-.5,t=tick*2.45+phase;
      vec2 pos=vec2(x*5.+.51*sin(7.*y-t)*y,y*3.-t);
      float turbulence=noise(pos)*.55+noise(pos*2.3)*.31+noise(pos*5.)*.14;
      float fuel=(1.-y*y)*(.93-abs(x)*1.74)+.81*turbulence-y*.58;
      float alpha=smoothstep(.48,.79,fuel)*smoothstep(0.,.095,y);
      vec3 heat=mix(vec3(1.,.074,.002),vec3(2.7,1.07,.106),smoothstep(.65,1.28,fuel));
      gl_FragColor=vec4(heat,alpha);
    }`,
})
const sheet = new T.PlaneGeometry()
export function fire(parent, x, y, z, width, height, angle = 0) {
  for (const f of [-1, 1]) {
    const m = mesh(parent, sheet, flame, x, y + height * 0.46, z)
    m.scale.set(width, height, 1)
    m.rotation.y = angle + f * PI * 0.12
  }
}

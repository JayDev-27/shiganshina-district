import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { min, max, clamp } from './math.js'
export function pipeline(canvas) {
  const mobile = document.body.classList.contains('touch')
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    alpha: false,
  })
  renderer.info.autoReset = false
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const uniforms = {
    picture: { value: target.texture },
    depth: { value: target.depthTexture },
    texel: { value: new T.Vector2() },
    quality: { value: 2 },
    drone: { value: 0 },
    focusDistance: { value: 0 },
    rush: { value: 0 },
  }
  const pass = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
    varying vec2 v;
    uniform sampler2D picture,depth;
    uniform vec2 texel;
    uniform float quality,drone,focusDistance,rush;
    float dist(vec2 p){return .13/(1.-texture2D(depth,p).r*(1.-.13/2200.));}
    float lum(vec3 c){return dot(c,vec3(.21,.72,.07));}
    vec3 tap(vec2 p){return texture2D(picture,p).rgb;}
    void main(){
      float z=dist(v);
      vec3 c=tap(v);
      if(rush>.01){vec2 d=(v-.5)*rush*.023*smoothstep(.13,.58,length(v-.5)); c=c*.45+.22*tap(v-d*.32)+.18*tap(v-d*.6)+.15*tap(v-d);}
      if(quality>.5){
        vec3 a=tap(v+texel),b=tap(v-texel),d=tap(v+texel*vec2(-1.,1.)),e=tap(v+texel*vec2(1.,-1.));
        vec2 grad=vec2(lum(b+e-a-d),lum(a+e-b-d));
        vec2 dir=clamp(grad/(min(abs(grad.x),abs(grad.y))+.08),vec2(-3.),vec2(3.))*texel;
        float edge=smoothstep(.065,.28,length(grad));
        c=mix(c,(tap(v+dir*.27)+tap(v-dir*.27))*.5,edge*.62);
        vec3 glow=vec3(0.);
        float ao=0.;
        vec2 rot=vec2(.71,.71);
        vec2 dz=vec2(dFdx(z),dFdy(z));
        float blur=drone*(1.-smoothstep(5.,32.,z)+smoothstep(460.,940.,z))*3.1;
        bool portrait=focusDistance>.01;
        if(portrait)blur=smoothstep(.32,3.9,z-focusDistance)*min(15.,.008/texel.y);
        vec3 focus=vec3(0.);
        float focusWeight=0.;
        int count=quality>3.5?16:quality>2.5?10:6;
        float weight=1./float(count);
        for(int i=0;i<count;i++){
          rot=mat2(-.737,.675,-.675,-.737)*rot;
          vec2 o=rot*(float(i)+1.)*weight;
          vec3 l=tap(v+texel*o*19.);
          glow+=clamp(l-.99,vec3(0.),vec3(3.));
          if(blur>.02){
            vec2 lens=v+o*blur*texel;
            float visible=portrait?smoothstep(.13,.51,dist(lens)-focusDistance):1.;
            focus+=tap(lens)*visible;
            focusWeight+=visible;
          }
          if(quality>1.5&&z<140.){
            vec2 r=o*clamp(.48/max(.002,z*texel.y),3.,22.);
            float sep=z-dist(v+texel*r);
            float delta=sep+clamp(dot(dz,r),-.28,.28);
            ao+=smoothstep(.018+z*.0007,.19+z*.002,delta)*(1.-smoothstep(.27,1.24,abs(sep)));
          }
        }
        if(focusWeight>.01)c=mix(c,focus/focusWeight,portrait?.92:.55);
        c*=max(.45,1.-ao*weight*.98);
        // Keep one fine umber ink edge on the near side of a depth break.
        if(quality>1.5&&z<87.){
          vec2 ink=texel*(quality>3.5?1.65:1.);
          float behind=max(max(dist(v+vec2(ink.x,0.)),dist(v-vec2(ink.x,0.))),max(dist(v+vec2(0.,ink.y)),dist(v-vec2(0.,ink.y))));
          float line=smoothstep(.02+.022*z,.055+.058*z,behind-z);
          c*=1.-vec3(.27,.32,.34)*line*(1.-smoothstep(31.,87.,z))*(1.-min(1.,blur));
        }
        c+=glow*weight*.105;
      }
      c*=1.-.57*dot(v-.5,v-.5);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      gl_FragColor.rgb=mix(vec3(lum(gl_FragColor.rgb)),gl_FragColor.rgb,1.095);
      gl_FragColor.rgb=gl_FragColor.rgb*vec3(1.023,1.003,.986)+vec3(.002,.003,.007);
      #include <colorspace_fragment>
    }`,
    }),
  )
  let q = 2
  // Adaptive internal resolution on High. Keep the presentation buffer and
  // UI at the requested size, and leave Ultra at its fixed native scale.
  let scale = 1,
    frames = 0,
    elapsed = 0,
    stable = 0
  function tune(dt) {
    if (q !== 2 || dt > 0.05) return
    frames++
    elapsed += dt
    if (frames < 21) return
    const ms = (elapsed * 1000) / frames
    const before = scale
    if (ms > 18.7) {
      scale = max(0.72, scale - (ms > 23 ? 0.14 : 0.07))
      stable = 0
    } else if (ms < 17.05) {
      if (++stable > 19) {
        scale = min(1, scale + 0.07)
        stable = 0
      }
    } else stable = 0
    if (before !== scale) resize()
    elapsed = frames = 0
  }
  const resize = () => {
    const width = max(1, canvas.clientWidth)
    const height = max(1, canvas.clientHeight)
    const factor = min(
      window.devicePixelRatio * [0.69, 0.8, 1, 1.17, 2][q],
      Math.sqrt(
        ((mobile ? [0.52, 0.85, 1.22, 1.62, 2.1] : [0.78, 1.32, 2.1, 4.28, 8.2944])[q] * 1e6) /
          (width * height),
      ),
    )
    const x = Math.round(width * factor),
      y = Math.round(height * factor)
    if (canvas.width !== x || canvas.height !== y) renderer.setSize(x, y, false)
    target.setSize(Math.round(x * scale), Math.round(y * scale))
    uniforms.texel.value.set(1 / target.width, 1 / target.height)
    return width / height
  }
  function quality(value, sun) {
    uniforms.quality.value = q = value
    scale = 1
    frames = elapsed = stable = 0
    const samples = !mobile && value === 3 ? min(4, renderer.capabilities.maxSamples) : 0
    if (samples !== target.samples) {
      target.dispose()
      target.samples = samples
    }
    if (sun) {
      const size = mobile
        ? min(renderer.capabilities.maxTextureSize, [1024, 1536, 2048, 2560, 3072][q])
        : [
            1536,
            2048,
            4096,
            min(renderer.capabilities.maxTextureSize, 6144),
            min(renderer.capabilities.maxTextureSize, 7168),
          ][q]
      if (sun.shadow.mapSize.x !== size) {
        sun.shadow.mapSize.set(size, size)
        sun.shadow.map?.dispose()
        sun.shadow.map = null
        renderer.shadowMap.needsUpdate = true
      }
    }
    resize()
  }
  function draw(scene, cam, drone) {
    uniforms.drone.value = drone ? 1 : 0
    renderer.setRenderTarget(target)
    renderer.render(scene, cam)
    renderer.setRenderTarget(null)
    pass.render(renderer)
  }
  return {
    rush: uniforms.rush,
    renderer,
    draw,
    resize,
    quality,
    tune,
    target,
    focusDistance: uniforms.focusDistance,
  }
}

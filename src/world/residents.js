import { evacuate, promenade, footfall, hipDrop, solveLeg } from '../player/motion.js'
import * as T from 'three'
import { PI, sin, cos, rnd, vec, canvas, texture, clamp } from '../core/math.js'
import { Sculpt, loft } from '../player/sculpt.js'
import { faceMaterial, headGeometry } from '../player/portrait.js'

// Skin, hair, eyes, waistcoat, trousers/skirt, linen, haircut.
const wardrobes = [
  [0xebaf84, 0x352320, 0x6d98a5, 0x564534, 0x3c4848, 0xe0d0aa, 0],
  [0xf1b896, 0x843e25, 0x78a384, 0x4e716e, 0x3f5665, 0xffedce, 3],
  [0xcd8458, 0x3b2316, 0xa57139, 0x6c4331, 0x574331, 0xcba473, 4],
  [0xd99568, 0x332222, 0x99754e, 0x7f392b, 0x884534, 0xecd6b5, 1],
  [0xd39167, 0x85715e, 0x798d93, 0x35475b, 0x49372a, 0xddc7a6, 2],
  [0xf2be99, 0xb97835, 0x7ba8b9, 0x495333, 0x717240, 0xefddc6, 5],
  [0xefad7f, 0xac753c, 0x547e91, 0x41554d, 0x403535, 0xeedcbe, 1],
  [0xcd926d, 0x928172, 0x648085, 0x564135, 0x535455, 0xe5caa1, 0],
  [0xac6949, 0x2d1d19, 0xb38950, 0x924433, 0x303f43, 0xefddc2, 3],
  [0xbd785a, 0x351e1c, 0xb58549, 0x724227, 0x396059, 0xeed5a9, 3],
  [0xe3a77f, 0x312524, 0x759171, 0x9d5f34, 0xdacdb0, 0x455641, 0],
  [0xeeba8c, 0x734328, 0x988e64, 0xa6693f, 0xdfd0b8, 0x354d3c, 2],
]
const leather = 0x452d23,
  gold = 0xcf9855
function tailor(id, shared = null) {
  const distant = !!shared
  const [skin, hair, iris, vest, skirt, linen, cut] = wardrobes[id]
  const guard = id > 9,
    feminine = !!(id % 2),
    dress = feminine && !guard
  const style = {
    distant,
    skin,
    hair,
    iris,
    feminine,
    cut,
    beard: id === 4 || id === 2,
    older: id === 4 || id === 7,
    freckles: id === 1 || id === 6,
    brow: (id % 4) * 3 - 5,
  }
  const b = new Sculpt(distant)
  const section = (color, rows, x = 0, n = 18, folds = 5) =>
    b.add(loft(rows, distant ? Math.min(9, n) : n, folds), color, x)
  const width = feminine ? 0.146 : 0.172,
    shoulder = feminine ? 0.206 : 0.231
  section(skin, [
    [1.37, 0.103, 0.095],
    [1.49, 0.063, 0.068],
    [1.604, 0.067, 0.071, -0.009],
  ])
  b.joint = 5
  b.add(headGeometry(style), 0xffffff, 0, 1.634, -0.028, 1.05, 1.04, 1.048, 0, 0, 0, true)
  if (!distant && (id === 4 || id === 7)) {
    // Separate rims and a curved bridge follow the face through head turns.
    const metal = id === 4 ? 0x754b33 : 0xbb915d
    for (const sign of [-1, 1]) {
      const rim = new T.TorusGeometry(0.026, 0.00165, 6, 38)
      b.add(rim, metal, 0.038 * sign, 1.634, -0.144, 1, 0.826, 1, 0, -sign * 0.23, 0)
      b.line(metal, 0.00153, [
        [sign * 0.064, 1.637, -0.138],
        [sign * 0.092, 1.64, -0.104],
        [sign * 0.102, 1.643, -0.04],
        [sign * 0.103, 1.623, -0.016],
      ])
      b.oval(gold, sign * 0.065, 1.636, -0.139, 0.0031, 0.0031, 0.0031)
    }
    b.line(metal, 0.0017, [
      [-0.013, 1.634, -0.15],
      [0, 1.639, -0.157],
      [0.013, 1.634, -0.15],
    ])
  }
  if (id === 0 || id === 2 || id === 8) {
    const straw = id === 8 ? 0x564438 : 0xb78143
    b.add(
      loft(
        [
          [1.71, 0.11, 0.12],
          [1.724, 0.203, 0.192],
          [1.737, 0.208, 0.194],
          [1.746, 0.134, 0.147],
          [1.817, 0.118, 0.129],
          [1.84, 0.099, 0.111],
          [1.85, 0.001, 0.001],
        ],
        34,
        0,
        (p, a) => {
          p.y += sin(a * 2) * 0.009
        },
      ),
      straw,
      0,
      0,
      -0.023,
    )
    if (!distant) {
      for (const h of [1.747, 1.771])
        b.add(new T.TorusGeometry(0.136, 0.0024, 5, 42), gold, 0, h, -0.023, 1, 1.109, 1, PI * 0.5)
      b.line(0xe1c894, 0.0024, [
        [0.108, 1.75, -0.112],
        [0.132, 1.801, -0.105],
        [0.149, 1.861, -0.073],
      ])
      for (let j = 0; j < 7; j++) {
        b.oval(
          j % 2 ? 0x87927a : 0xc5af76,
          0.123 + j * 0.0043,
          1.79 + 0.01 * j,
          -0.122 + 0.007 * j,
          0.005,
          0.02,
          0.007,
          0.43,
          0,
          -0.36,
        )
      }
    }
    b.add(
      loft(
        [
          [1.744, 0.137, 0.149],
          [1.774, 0.132, 0.143],
        ],
        30,
      ),
      leather,
      0,
      0,
      -0.023,
    )
  }
  b.joint = 0
  section(
    vest,
    [
      [0.848, 0.19, 0.143, 0, 0.04],
      [0.907, 0.181, 0.139],
      [0.978, width, 0.137],
      [1.057, width, 0.121],
      [1.139, width + 0.011, 0.128],
      [1.235, shoulder * 0.89, 0.15, -0.012],
      [1.306, shoulder * 0.92, 0.15, -0.009],
      [1.384, shoulder, 0.132],
      [1.425, shoulder * 0.89, 0.114],
      [1.462, 0.094, 0.087],
      [1.47, 0.063, 0.066],
    ],
    0,
    24,
  )
  section(linen, [
    [1.324, 0.029, 0.041, -0.121],
    [1.374, 0.078, 0.089, -0.05, 0.024],
    [1.429, 0.117, 0.114, -0.012, 0.032],
    [1.46, 0.108, 0.094, 0, 0.038],
    [1.476, 0.09, 0.087, 0.003, 0.029],
    [1.499, 0.076, 0.08],
    [1.503, 0.067, 0.066],
  ])
  for (const side of [-1, 1]) {
    b.line(linen, 0.019, [
      [side * 0.087, 1.45, -0.064],
      [side * 0.067, 1.391, -0.123],
      [side * 0.014, 1.324, -0.16],
    ])
    b.line(0xaf8961, 0.003, [
      [side * 0.092, 1.45, -0.081],
      [side * 0.077, 1.391, -0.136],
      [side * 0.025, 1.321, -0.176],
    ])
    b.line(linen, 0.008, [
      [side * 0.096, 1.449, -0.052],
      [side * 0.069, 1.46, -0.081],
      [0, 1.447, -0.11],
    ])
    b.line(0xceb286, 0.004, [
      [side * 0.077, 1.475, -0.043],
      [side * 0.054, 1.47, -0.083],
      [0, 1.461, -0.099],
    ])
    b.line(0x482e25, 0.004, [
      [side * 0.172, 1.39, -0.08],
      [side * 0.158, 1.29, -0.107],
      [side * 0.124, 1.187, -0.102],
      [side * 0.117, 1.07, -0.082],
      [side * 0.125, 0.99, -0.089],
    ])
    for (let i = 0; i < 4; i++) {
      const x = 0.045 + i * 0.019
      b.oval(gold, side * x, 1.341 + i * 0.019, -0.154 + i * 0.008, 0.003, 0.005, 0.003, 0.2, 0, 0.5 * side)
    }
    b.line(leather, 0.007, [
      [side * 0.044, 1.31, -0.157],
      [side * 0.05, 1.199, -0.151],
      [side * 0.037, 1.092, -0.127],
      [side * 0.03, 0.975, -0.132],
    ])
    if (guard)
      b.line(leather, 0.021, [
        [side * 0.166, 1.434, -0.075],
        [side * 0.116, 1.286, -0.141],
        [side * 0.051, 1.101, -0.119],
        [side * 0.042, 0.981, -0.144],
      ])
    if (dress)
      for (let j = 0; j < 5; j++) {
        const h = 1.038 + j * 0.051
        b.line(
          0xc49966,
          0.003,
          [
            [side * 0.041, h, -0.129 - j * 0.008],
            [0, h + 0.021, -0.135 - j * 0.008],
            [-side * 0.047, h + 0.042, -0.133 - j * 0.008],
          ],
          3,
        )
      }
  }
  if (!dress)
    for (let i = 0; i < 6; i++) b.oval(gold, 0, 1.003 + 0.052 * i, -0.136 - 0.005 * i, 0.008, 0.008, 0.006)
  b.oval(leather, 0, 1.331, -0.167, 0.029, 0.032, 0.012)
  b.oval(gold, 0, 1.331, -0.175, 0.024, 0.026, 0.01)
  b.oval(vest, 0, 1.331, -0.182, 0.016, 0.018, 0.009)
  b.joint = 6
  if (dress) {
    const skirtRows = [
      [0.134, 0.382, 0.303, 0.018, 0.065],
      [0.16, 0.381, 0.301, 0.017, 0.058],
      [0.192, 0.37, 0.291, 0.016, 0.062],
      [0.356, 0.315, 0.251, 0.015, 0.055],
      [0.62, 0.254, 0.202, 0, 0.048],
      [0.795, 0.215, 0.173, 0, 0.023],
      [0.899, 0.199, 0.161],
      [0.963, width + 0.018, 0.145],
    ]
    section(skirt, skirtRows, 0, 44, 11)
    section(
      linen,
      skirtRows.slice(1, 3).map(([y, w, d, z, f]) => [y, w + 0.003, d + 0.003, z, f]),
      0,
      44,
      11,
    )
    if (!distant) {
      for (const h of [0.151, 0.197])
        section(
          gold,
          [
            [h, 0.389 - (h - 0.15) * 0.24, 0.309 - (h - 0.15) * 0.24, 0.016, 0.067],
            [h + 0.005, 0.388 - (h - 0.15) * 0.24, 0.308 - (h - 0.15) * 0.24, 0.016, 0.067],
          ],
          0,
          44,
          11,
        )
    }
    if (id !== 5) {
      const apron = loft(
        skirtRows.slice(3).map(([y, w, d, z, f]) => [y, w + 0.016, d + 0.016, z, f]),
        44,
        11,
      )
      const I = apron.index.array,
        ids = []
      for (let j = 0; j < I.length; j += 3) if (Math.abs((I[j] % 45) - 22) < 6) ids.push(...I.slice(j, j + 3))
      apron.setIndex(ids)
      b.add(apron, linen)
    }
  }
  b.joint = 0
  section(
    leather,
    [
      [0.931, width + 0.03, 0.159],
      [0.99, width + 0.013, 0.149],
    ],
    0,
    26,
  )
  b.oval(gold, 0, 0.965, -0.155, 0.042, 0.031, 0.009)
  b.oval(leather, 0, 0.965, -0.164, 0.032, 0.022, 0.008)
  b.oval(0x674029, 0.174, 0.887, -0.08, 0.069, 0.089, 0.055)
  b.oval(0x855331, 0.174, 0.925, -0.109, 0.064, 0.039, 0.032)
  b.oval(gold, 0.179, 0.91, -0.141, 0.009, 0.009, 0.006)
  for (const s of [-1, 1]) {
    const x = s * 0.096
    b.joint = s
    if (!dress)
      section(
        dress ? linen : skirt,
        [
          [0.426, 0.061, 0.063],
          [0.468, 0.069, 0.079],
          [0.56, 0.083, 0.091, 0, 0.034],
          [0.707, 0.098, 0.106],
          [0.778, 0.107, 0.124, 0, 0.027],
          [0.869, 0.104, 0.122],
          [0.913, 0.082, 0.1],
        ],
        x,
      )
    if (guard)
      section(
        leather,
        [
          [0.652, 0.106, 0.115],
          [0.687, 0.106, 0.117],
        ],
        x,
      )
    b.joint = s * 2
    if (!dress)
      section(
        leather,
        [
          [0.066, 0.068, 0.085],
          [0.142, 0.062, 0.079],
          [0.18, 0.067, 0.072],
          [0.313, 0.075, 0.086, 0.009],
          [0.392, 0.072, 0.081],
          [0.448, 0.072, 0.081],
          [0.484, 0.066, 0.067],
        ],
        x,
      )
    if (!dress)
      section(
        0x79492e,
        [
          [0.373, 0.081, 0.09, 0.005],
          [0.407, 0.081, 0.087],
        ],
        x,
      )
    b.joint = s * 7
    section(
      0x352420,
      [
        [0.002, 0.065, 0.139, -0.047],
        [0.031, 0.068, 0.147, -0.049],
        [0.064, 0.071, 0.14, -0.052],
        [0.09, 0.068, 0.127, -0.043],
        [0.139, 0.062, 0.077],
      ],
      x,
    )
    const arm = s * (shoulder + 0.002),
      hand = s * (shoulder + 0.019)
    b.joint = s * 3
    section(
      guard ? vest : linen,
      [
        [1.033, 0.059, 0.058],
        [1.085, 0.073, 0.069, 0, 0.043],
        [1.128, 0.071, 0.071, 0, 0.063, 0.61],
        [1.144, 0.073, 0.071],
        [1.18, 0.072, 0.074, 0, 0.046, -0.62],
        [1.22, 0.081, 0.086, 0, 0.055],
        [1.332, 0.084, 0.096, 0, 0.031],
        [1.377, 0.087, 0.095, 0, 0.014],
        [1.415, 0.067, 0.075],
        [1.436, 0.022, 0.022],
        [1.44, 0.001, 0.001],
      ],
      arm,
    )
    section(
      vest,
      [
        [1.14, 0.082, 0.08],
        [1.17, 0.079, 0.085],
      ],
      arm,
    )
    section(
      gold,
      [
        [1.154, 0.082, 0.084],
        [1.16, 0.082, 0.084],
      ],
      arm,
    )
    section(
      vest,
      [
        [1.33, 0.088, 0.099],
        [1.347, 0.091, 0.1],
      ],
      arm,
    )
    b.line(vest, 0.003, [
      [arm + s * 0.082, 1.38, 0],
      [arm + s * 0.085, 1.33, 0],
      [arm + s * 0.07, 1.205, 0],
    ])
    if (!distant) {
      for (let j = 0; j < 9; j++) {
        const a = (j - 4) * 0.22
        b.oval(gold, arm + 0.09 * sin(a), 1.342, -0.101 * cos(a), 0.003, 0.004, 0.003)
      }
      b.line(0xb89053, 0.0023, [
        [arm + s * 0.081, 1.34, 0.001],
        [arm + s * 0.077, 1.293, -0.024],
        [arm + s * 0.064, 1.2, -0.041],
      ])
    }
    b.joint = s * 4
    section(
      guard ? vest : linen,
      [
        [0.795, 0.039, 0.043],
        [0.85, 0.046, 0.057],
        [0.883, 0.069, 0.071, 0, 0.045],
        [0.92, 0.062, 0.064],
        [1.016, 0.076, 0.082, 0, 0.056, 0.8],
        [1.067, 0.078, 0.078],
        [1.123, 0.039, 0.048],
      ],
      hand,
    )
    section(
      guard ? leather : vest,
      [
        [0.799, 0.051, 0.052],
        [0.854, 0.054, 0.06],
      ],
      hand,
    )
    for (const h of [0.808, 0.843])
      section(
        gold,
        [
          [h, 0.054, 0.059],
          [h + 0.004, 0.054, 0.059],
        ],
        hand,
      )
    b.oval(gold, hand + s * 0.051, 0.828, -0.007, 0.006, 0.008, 0.008)
    b.oval(skin, hand, 0.766, -0.003, 0.032, 0.065, 0.048)
    b.oval(skin, hand - s * 0.021, 0.745, -0.044, 0.018, 0.048, 0.019, -0.41)
    for (let j = 0; j < 4; j++)
      b.oval(
        skin,
        hand - s * 0.01,
        0.706 + 0.009 * cos(j * 1.52),
        -0.032 + j * 0.021,
        0.016,
        0.046,
        0.012,
        -0.09,
        0,
        -s * 0.37,
      )
  }
  const geo = b.build()
  geo.setAttribute('gait', new T.InstancedBufferAttribute(new Float32Array(32 * 4), 4))
  for (const name of ['leftFoot', 'rightFoot', 'manner'])
    geo.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(32 * 3), 3))
  const mat = shared || faceMaterial(style),
    paint = mat.onBeforeCompile
  if (!shared)
    mat.onBeforeCompile = (shader) => {
      paint(shader)
      shader.vertexShader =
        `
    attribute float joint;
    attribute vec4 gait;
    attribute vec3 leftFoot,rightFoot,manner;
    mat2 bend(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    void rotateLimb(inout vec3 p, inout vec3 n,float height,float a){
      mat2 r=bend(a);
      p.y-=height;p.yz=r*p.yz;p.y+=height;n.yz=r*n.yz;
    }
    ` +
        shader.vertexShader
          .replace(
            '#include <beginnormal_vertex>',
            `
      #include <beginnormal_vertex>
      vec3 body=position;
      float side=sign(joint),part=abs(joint),stride=gait.y;
      float flee=max(-gait.w,0.);
      float swing=side*cos(gait.x-.19)*stride;
      float breath=sin(gait.z*2.42);
      float rest=1.-stride;
      float talk=rest*max(gait.w,0.)*smoothstep(.12,.91,sin(gait.z*1.71+sin(gait.z*.47)));
      float gesture=talk*step(0.,side*cos(manner.z*6.));
      float shoulderTurn=.13*stride*cos(gait.x-.13)+.081*rest*sin(gait.z*.94);
      bool lower=part==1.||part==2.||part==7.;
      if(part==5.){
        float jaw=1.-smoothstep(1.53,1.64,body.y);
        body.x*=1.+.045*cos(manner.z*4.55)+jaw*.073*sin(manner.z*13.);
        body.y+=.007*sin(manner.z*3.8)*jaw;
        if(uv.x < -1.5){
          float tipWeight=uv.y*uv.y;
          body.x+=tipWeight*(.012*sin(manner.z*3.)+.004*stride*sin(gait.x-.67));
          body.y+=tipWeight*(.006*sin(manner.z*8.14)+.0025*stride*cos(2.*gait.x));
        }
        mat2 turn=bend(.177*sin(gait.z*.86)+manner.y+.096*sin(gait.z*1.73));
        body.xz=turn*body.xz; objectNormal.xz=turn*objectNormal.xz;
        rotateLimb(body,objectNormal,1.49,.034*sin(gait.z*1.4)+talk*.067*sin(6.2*gait.z));
      }else if(part==6.){
        float freeCloth=smoothstep(0.,.74,.96-body.y);
        body.z*=1.+freeCloth*stride*.27;
        body.z+=freeCloth*(.026*sin(gait.z+body.x*11.)-.275*stride*cos(gait.x-.21)*clamp(body.x*8.,-1.,1.));
        body.x+=freeCloth*.024*sin(gait.z*2.3+body.y*4.);
      }else if(lower){
        vec3 angles=side<0.?leftFoot:rightFoot;
        if(part==7.)rotateLimb(body,objectNormal,.08,angles.z);
        if(part!=1.)rotateLimb(body,objectNormal,.448,angles.y);
        rotateLimb(body,objectNormal,.895,angles.x);
      }else if(part>=3.){
        if(part==4.)rotateLimb(body,objectNormal,1.08,.24+.74*flee+.109*stride+.06*sin(gait.z+side)+gesture*(1.02+.19*sin(5.*gait.z)));
        rotateLimb(body,objectNormal,1.36,-swing*(.365+.44*flee)-.071-.28*flee+.042*sin(1.49*gait.z+side)+gesture*.34);
        mat2 outwards=bend(side*(.087+.043*sin(gait.z*1.28)+.15*gesture));
        vec2 pivot=vec2(side*.22,1.36);
        body.xy=pivot+outwards*(body.xy-pivot);objectNormal.xy=outwards*objectNormal.xy;
      }
      if(!lower && part!=6.){
        float upper=part==3.||part==4.?1.:smoothstep(.86,1.3,body.y);
        mat2 twist=bend(shoulderTurn*upper);
        body.xz=twist*body.xz;objectNormal.xz=twist*objectNormal.xz;
        body.y+=.0055*breath*upper;
        rotateLimb(body,objectNormal,.93,-.047*stride-.21*flee-.019*rest*breath);
      }
      float weight=.03*stride*sin(gait.x)+rest*.028*sin(gait.z*.79);
      body.x+=weight*smoothstep(.12,.87,body.y);
      body.y-=manner.x;
    `,
          )
          .replace('#include <begin_vertex>', 'vec3 transformed=body;')
    }
  const m = new T.InstancedMesh(geo, mat, 32)
  m.frustumCulled = false
  m.receiveShadow = true
  return m
}
export function residents(w) {
  const actors = [],
    models = wardrobes.map((v, id) => tailor(id))
  const far = models.map((near, i) => tailor(i, near.material))
  const all = [...models, ...far]
  w.scene.add(...all)
  function citizen(x, z, yaw, route = 0, guard = false) {
    const id = guard ? 10 + (x > 0 ? 1 : 0) : x === -7.49 ? 1 : x === 7.49 ? 4 : (actors.length * 7 + 2) % 10
    actors.push({
      id,
      x,
      z,
      yaw,
      route,
      h: rnd(0.951, 1.043) * (id % 2 ? 0.96 : 1),
      width: rnd(0.945, 1.087),
      phase: rnd(0, 6),
      step: 1.31 + 0.119 * sin(actors.length * 3.43),
    })
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      const z = (j - 2) * 7.32
      citizen(s * (12.65 + sin(j * 2)), z, (-s * PI) / 2)
      if (j !== 2 || s === -1) citizen(s * (9.2 + sin(j * 2)), z + 0.89, (s * PI) / 2 + rnd(-0.42, 0.42))
    }
    for (const z of [-114, 133]) citizen(s * 4.47, z, z < 0 ? 0 : PI, 0, true)
    for (const z of [-99, -70, -43, 45, 83, 111]) citizen(s * rnd(2.83, 3.76), z, 0, 10)
    citizen(0, s * 6.28, s * PI * 0.5, 5.41)
    citizen(s * 7.49, 14, -s * 1.64)
    for (const z of [-90, -30, 0, 30, 70])
      for (const x of [27, 72, 101]) {
        citizen(s * x, z + rnd(-1.86, 1.86), (s * PI) / 2, rnd(5, 13))
      }
  }
  w.population = actors.length
  w.walkers = actors.filter((a) => a.route)
  const root = new T.Matrix4(),
    scale = vec(),
    c = canvas(64),
    grad = c.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, '#231711ca')
  grad.addColorStop(0.33, '#23171385')
  grad.addColorStop(1, '#20181700')
  c.fillStyle = grad
  c.fillRect(0, 0, 64, 64)
  const shade = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ map: texture(c), transparent: true, depthWrite: false }),
    actors.length * 2,
  )
  w.scene.add(shade)
  shade.frustumCulled = false
  const frustum = new T.Frustum(),
    sphere = new T.Sphere(vec(), 1.22),
    vp = new T.Matrix4()
  return (t, quality) => {
    const detail = [6, 9, 11, 21, 31][quality] ** 2
    const camera = w.camera
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const angle = Math.atan2(w.sun.position.x, w.sun.position.z)
    let index = 0
    for (const m of all) m.count = 0
    for (const a of actors) {
      const alarm = w.hunt.active && !w.hunt.duel && a.z >= 83
      const motion = alarm
          ? evacuate(a, w.hunt.intro.time + w.hunt.elapsed)
          : a.route
            ? promenade(a, t)
            : null,
        dist = motion?.dist ?? 0
      const x = motion?.x ?? a.x + sin(a.yaw) * dist,
        z = motion?.z ?? a.z + cos(a.yaw) * dist,
        y = Math.abs(x + 32) < 6 ? 0.095 : 0.057
      a.currentX = x
      a.currentZ = z
      a.heading = PI + a.yaw + (motion?.yaw ?? 0)
      sphere.center.set(x, 0.946, z)
      if (camera.position.distanceToSquared(sphere.center) > 6400 || !frustum.intersectsSphere(sphere))
        continue
      const m = (camera.position.distanceToSquared(sphere.center) < detail ? models : far)[a.id],
        slot = m.count++
      const turn = motion?.yaw ?? 0
      root
        .makeRotationY(PI + a.yaw + turn)
        .scale(scale.set(a.h * a.width, a.h, a.h))
        .setPosition(x, y - 0.009, z)
      m.setMatrixAt(slot, root)
      const phase = (motion?.steps ?? 0) % 1,
        stride = motion?.speed ?? 0
      const run = alarm ? stride : 0
      const offset = 0.004 + hipDrop(phase, run) * stride
      const attrs = m.geometry.attributes
      const personalTime = t * (0.76 + 0.19 * sin(a.phase * 8)) + a.phase
      attrs.gait.setXYZW(
        slot,
        phase * 2 * PI,
        stride,
        personalTime,
        alarm ? -run : a.id < 10 && !a.route ? 1 : 0,
      )
      const dx = camera.position.x - x,
        dz = camera.position.z - z
      const gaze = Math.atan2(dx, dz) - a.yaw - turn
      const look = clamp(1 - Math.hypot(dx, dz) / 5, 0, 1) * Math.max(0, cos(gaze)) * sin(gaze)
      attrs.manner.setXYZ(slot, offset, -look, a.phase)
      for (const side of [-1, 1]) {
        const step = footfall(phase, side, run, stride, motion?.step ?? a.step)
        const pose = solveLeg(step, 0.815 - offset, 0.447, 0.368)
        attrs[side === -1 ? 'leftFoot' : 'rightFoot'].setXYZ(slot, ...pose)
      }
      root.makeScale(1.17, 1, 0.79).setPosition(x, y, z)
      shade.setMatrixAt(index++, root)
      root.makeRotationY(angle).scale(scale.set(0.63, 1, 2.9))
      root.setPosition(x - 0.72 * sin(angle), y, z - 0.72 * cos(angle))
      shade.setMatrixAt(index++, root)
    }
    shade.count = index
    shade.instanceMatrix.needsUpdate = true
    for (const m of all)
      if (m.count) {
        m.instanceMatrix.needsUpdate = true
        for (const name of ['gait', 'leftFoot', 'rightFoot', 'manner'])
          m.geometry.attributes[name].needsUpdate = true
      }
  }
}

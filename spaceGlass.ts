// 코디 공간의 유리 막. 옷 아래 바닥에 깔리고, 옷 자체는 덮지 않는다.
// 막은 둥근 사각형 거리장(SDF)을 부드럽게 합친 것이라 옷이 가까워지면 이어지고 멀어지면 끊어진다.
// 바닥(배경과 바닥 글자)은 2D 캔버스에 그려 텍스처로 올리고, 막 안쪽에서만 굴절시켜 읽는다.

export const MAX_BLOBS = 16;

export interface Blob {
  x: number; // 화면 좌표(CSS px)
  y: number;
  hx: number; // 반너비
  hy: number;
  radius: number;
  weight: number; // 0이면 없음, 1이면 완전히 자란 상태
  dye: number; // 0~1, 저장처럼 의미가 다른 조작부를 물들이는 정도
}

const vert = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0., 1.); }`;

const frag = `#version 300 es
precision highp float;
uniform vec2 u_res;
uniform float u_dpr;
uniform sampler2D u_floor;
uniform vec4 u_b[${MAX_BLOBS}];
uniform vec4 u_q[${MAX_BLOBS}];
uniform int u_n;
uniform float u_time;
uniform float u_liquid;
uniform float u_set;
uniform float u_k;
out vec4 o;

float box(vec2 p, vec2 c, vec2 h, float r) {
  vec2 q = abs(p - c) - h + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.) / k;
  return min(a, b) - h * h * k * .25;
}
void field(vec2 p, out float d, out float dye) {
  d = 1e4;
  dye = 0.;
  for (int i = 0; i < ${MAX_BLOBS}; i++) {
    if (i >= u_n) break;
    vec4 b = u_b[i];
    vec4 q = u_q[i];
    if (q.y < .01) continue;
    vec2 h = b.zw * q.y;
    float di = box(p, b.xy, h, min(q.x, min(h.x, h.y))) + (1. - q.y) * 14.;
    d = smin(d, di, u_k);
    dye += q.z * exp(-max(di, 0.) / 22.);
  }
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_dpr;
  vec2 size = u_res / u_dpr;
  // 저장하지 않은 코디는 막이 아직 굳지 않아 천천히 일렁인다.
  vec2 wob = vec2(
    sin(p.y * .031 + u_time * 1.5) + .5 * sin(p.y * .073 - u_time * 1.1),
    cos(p.x * .029 - u_time * 1.3) + .5 * cos(p.x * .067 + u_time * .9)
  ) * u_liquid;
  vec2 pw = p + wob;
  float d, dye, dx, dy, ds, t;
  field(pw, d, dye);
  field(pw + vec2(1., 0.), dx, t);
  field(pw + vec2(0., 1.), dy, t);
  field(pw - vec2(4., 8.), ds, t);
  vec2 g = vec2(dx - d, dy - d);
  vec2 n = g / max(length(g), 1e-4);

  float inside = smoothstep(.8, -.8, d);
  float rim = clamp(1. + d / 20., 0., 1.) * inside; // 가장자리 1, 안쪽 20px에서 0
  // 두꺼운 유리 가장자리처럼 바닥을 안쪽으로 당겨 읽는다.
  vec3 col = texture(u_floor, (p - n * rim * rim * 11.) / size).rgb;

  vec3 silver = vec3(.749, .773, .816);
  vec3 opal = vec3(.882, .875, .902);
  float tone = clamp(dye + u_set, 0., 1.);
  vec3 tint = mix(silver, opal, tone);
  col = mix(col, tint, inside * (.2 + .12 * rim + .3 * tone));

  vec2 light = normalize(vec2(-.55, -.83));
  float lit = max(dot(n, light), 0.);
  float shade = max(dot(n, -light), 0.);
  col += inside * rim * rim * rim * (lit * .5 + shade * .16);
  col *= 1. - inside * rim * rim * shade * .1;
  // 막이 바닥에 떨구는 그림자
  col *= 1. - (1. - inside) * smoothstep(15., -6., ds) * .12;
  // 윤곽선: 빛을 받는 쪽은 밝고 반대쪽은 가늘게 어둡다.
  float line = smoothstep(1.3, 0., abs(d + .7));
  col = mix(col, vec3(1.), line * (.3 + lit * .6));
  col = mix(col, vec3(.16, .2, .27), line * shade * .2);
  o = vec4(col, 1.);
}`;

export class Glass {
  private gl: WebGL2RenderingContext | null;
  private program: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private b = new Float32Array(MAX_BLOBS * 4);
  private q = new Float32Array(MAX_BLOBS * 4);
  readonly ok: boolean;

  constructor(private canvas: HTMLCanvasElement) {
    this.gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.ok = this.build();
  }

  private build() {
    const gl = this.gl;
    if (!gl) return false;
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
    };
    const vs = compile(gl.VERTEX_SHADER, vert),
      fs = compile(gl.FRAGMENT_SHADER, frag),
      program = gl.createProgram();
    if (!vs || !fs || !program) return false;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    this.program = program;
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const a = gl.getAttribLocation(program, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const name of [
      'u_res',
      'u_dpr',
      'u_floor',
      'u_b',
      'u_q',
      'u_n',
      'u_time',
      'u_liquid',
      'u_set',
      'u_k',
    ])
      this.loc[name] = gl.getUniformLocation(program, name);
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return true;
  }

  // 바닥을 그린 2D 캔버스를 그대로 텍스처로 올린다.
  setFloor(floor: HTMLCanvasElement) {
    const gl = this.gl;
    if (!gl || !this.ok) return;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, floor);
  }

  draw(
    blobs: Blob[],
    state: { time: number; liquid: number; set: number; merge: number; dpr: number },
  ) {
    const gl = this.gl;
    if (!gl || !this.ok) return;
    const n = Math.min(blobs.length, MAX_BLOBS);
    for (let i = 0; i < n; i++) {
      const blob = blobs[i];
      this.b.set([blob.x, blob.y, blob.hx, blob.hy], i * 4);
      this.q.set([blob.radius, blob.weight, blob.dye, 0], i * 4);
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.loc.u_res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.loc.u_dpr, state.dpr);
    gl.uniform1i(this.loc.u_floor, 0);
    gl.uniform4fv(this.loc.u_b, this.b);
    gl.uniform4fv(this.loc.u_q, this.q);
    gl.uniform1i(this.loc.u_n, n);
    gl.uniform1f(this.loc.u_time, state.time);
    gl.uniform1f(this.loc.u_liquid, state.liquid);
    gl.uniform1f(this.loc.u_set, state.set);
    gl.uniform1f(this.loc.u_k, state.merge);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

// 셰이더와 같은 식으로 한 점의 거리값을 구한다. 놓은 옷이 막 안에 들어왔는지 판정할 때 쓴다.
export function fieldAt(x: number, y: number, blobs: Blob[], merge: number) {
  let d = 1e4;
  for (const blob of blobs) {
    if (blob.weight < 0.01) continue;
    const hx = blob.hx * blob.weight,
      hy = blob.hy * blob.weight,
      r = Math.min(blob.radius, hx, hy),
      qx = Math.abs(x - blob.x) - hx + r,
      qy = Math.abs(y - blob.y) - hy + r,
      di =
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
        Math.min(Math.max(qx, qy), 0) -
        r,
      h = Math.max(merge - Math.abs(d - di), 0) / merge;
    d = Math.min(d, di) - h * h * merge * 0.25;
  }
  return d;
}

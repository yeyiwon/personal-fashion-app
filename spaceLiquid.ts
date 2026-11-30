// 조작부의 유리. 옷 뒤가 아니라 옷 위에 놓이는 조작부만 그린다.
// 유리 아래를 지나는 바닥과 옷을 2D 캔버스에 다시 그려 텍스처로 올리고, 셰이더가 그 그림을 굴절시켜 읽는다.
// 덩어리는 둥근 사각형 거리장(SDF)을 부드럽게 합친 것이라, 가까우면 이어지고 멀어지면 끊어진다.

export const MAX_DROPS = 8;

export interface Drop {
  x: number; // 화면 좌표(CSS px)
  y: number;
  hx: number; // 반너비
  hy: number;
  radius: number;
  weight: number; // 0이면 없음, 1이면 다 자란 상태
  dye: number; // 0~1, 물든 정도
  frost: number; // 0~1, 글자를 올릴수록 뿌옇게
  lens?: boolean; // 다른 덩어리 안에 놓인 더 두꺼운 유리
  group: number; // 함께 그릴 묶음
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const vert = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0., 1.); }`;

const frag = `#version 300 es
precision highp float;
uniform vec2 u_res;
uniform float u_dpr;
uniform sampler2D u_scene;
uniform vec4 u_b[${MAX_DROPS}];
uniform vec4 u_q[${MAX_DROPS}];
uniform float u_lens[${MAX_DROPS}];
uniform int u_n;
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
void field(vec2 p, out float d, out float dl, out float frost, out float dye) {
  d = 1e4;
  dl = 1e4;
  frost = 0.;
  dye = 0.;
  float sum = 0.;
  for (int i = 0; i < ${MAX_DROPS}; i++) {
    if (i >= u_n) break;
    vec4 b = u_b[i];
    vec4 q = u_q[i];
    if (q.y < .01) continue;
    vec2 h = b.zw * q.y;
    float di = box(p, b.xy, h, min(q.x, min(h.x, h.y))) + (1. - q.y) * 12.;
    if (u_lens[i] > .5) {
      dl = smin(dl, di, 8.);
      continue;
    }
    d = smin(d, di, u_k);
    float w = exp(-max(di, 0.) / 14.);
    frost += q.w * w;
    dye += q.z * w;
    sum += w;
  }
  frost /= max(sum, 1e-3);
  dye /= max(sum, 1e-3);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_dpr;
  vec2 size = u_res / u_dpr;
  float d, dl, frost, dye, dx, dy, dlx, dly, ds, t0, t1, t2;
  field(p, d, dl, frost, dye);
  field(p - vec2(0., 8.), ds, t0, t1, t2);
  if (d > 2. && ds > 22.) {
    o = vec4(0.);
    return;
  }
  field(p + vec2(1., 0.), dx, dlx, t1, t2);
  field(p + vec2(0., 1.), dy, dly, t1, t2);
  vec2 g = vec2(dx - d, dy - d);
  vec2 n = g / max(length(g), 1e-4);
  vec2 gl2 = vec2(dlx - dl, dly - dl);
  vec2 nl = gl2 / max(length(gl2), 1e-4);

  float inside = smoothstep(.75, -.75, d);
  float rim = clamp(1. + d / 17., 0., 1.); // 가장자리 1, 안쪽 17px에서 0
  float inL = smoothstep(.75, -.75, dl) * inside;
  float rimL = clamp(1. + dl / 11., 0., 1.);

  // 두꺼운 유리의 가장자리는 아래 그림을 안쪽으로 크게 당겨 보여 준다.
  vec2 off = -n * rim * rim * rim * 24. - nl * rimL * rimL * 8. * inL;
  vec3 col = vec3(0.);
  float rad = 1. + frost * 8.;
  // 화소마다 표본을 다르게 돌려, 겹친 상이 줄무늬가 아니라 고운 입자로 풀리게 한다.
  float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  for (int j = 0; j < 14; j++) {
    float a = float(j) * 2.39996 + turn;
    float r = sqrt((float(j) + .5) / 14.) * rad;
    col += texture(u_scene, (p + off + vec2(cos(a), sin(a)) * r) / size).rgb;
  }
  col /= 14.;
  // 가장자리에서는 빛이 색에 따라 조금씩 다르게 꺾인다.
  float split = rim * rim * 1.8 * (1. - frost);
  col.r = mix(col.r, texture(u_scene, (p + off - n * split) / size).r, .4 * rim);
  col.b = mix(col.b, texture(u_scene, (p + off + n * split) / size).b, .4 * rim);

  vec3 white = vec3(.93, .95, .985);
  vec3 aqua = vec3(.569, .835, .867);
  col = mix(col, white, .05 + .46 * frost + .1 * rim * rim);
  col = mix(col, aqua, dye * .7);
  col = mix(col, vec3(1.), inL * .26);

  vec2 light = normalize(vec2(-.5, -.86));
  float lit = max(dot(n, light), 0.);
  float shade = max(dot(n, -light), 0.);
  col += rim * rim * rim * (lit * .42 + shade * .14);
  col *= 1. - rim * rim * shade * .1;

  // 안에 놓인 더 두꺼운 유리: 제 테두리와 옅은 그림자를 가진다.
  float litL = max(dot(nl, light), 0.);
  float shadeL = max(dot(nl, -light), 0.);
  col *= 1. - (1. - inL) * inside * smoothstep(9., -1., dl) * .07;
  float lineL = smoothstep(1.1, 0., abs(dl + .6)) * inside;
  col = mix(col, vec3(1.), lineL * (.3 + litL * .6));
  col = mix(col, vec3(.16, .2, .27), lineL * shadeL * .16);

  // 윤곽선: 빛을 받는 쪽은 밝고 반대쪽은 가늘게 어둡다.
  float line = smoothstep(1.2, 0., abs(d + .6));
  col = mix(col, vec3(1.), line * (.42 + lit * .58));
  col = mix(col, vec3(.16, .2, .27), line * shade * .24);

  // 유리가 바닥과 옷 위에 떨구는 그림자
  float shadow = smoothstep(18., -4., ds) * .13 * (1. - inside);
  o = vec4(col * inside + vec3(.06, .08, .13) * shadow, inside + shadow);
}`;

export class Liquid {
  private gl: WebGL2RenderingContext | null;
  private texture: WebGLTexture | null = null;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private b = new Float32Array(MAX_DROPS * 4);
  private q = new Float32Array(MAX_DROPS * 4);
  private lens = new Float32Array(MAX_DROPS);
  private scene = document.createElement('canvas');
  private sceneCtx = this.scene.getContext('2d');
  private W = 1;
  private H = 1;
  private dpr = 1;
  private sceneScale = 1;
  ok: boolean;

  constructor(private canvas: HTMLCanvasElement) {
    this.gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: true,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
    });
    this.ok = this.build();
  }

  private build() {
    const gl = this.gl;
    if (!gl || !this.sceneCtx) return false;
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
    for (const name of ['u_res', 'u_dpr', 'u_scene', 'u_b', 'u_q', 'u_lens', 'u_n', 'u_k'])
      this.loc[name] = gl.getUniformLocation(program, name);
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return true;
  }

  resize(width: number, height: number) {
    this.W = width;
    this.H = height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.sceneScale = Math.min(this.dpr, 1.5);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.scene.width = Math.round(width * this.sceneScale);
    this.scene.height = Math.round(height * this.sceneScale);
  }

  // paint: 주어진 자리에 지금의 바닥과 옷을 그려 주는 함수(좌표는 CSS px)
  draw(
    drops: Drop[],
    paint: (ctx: CanvasRenderingContext2D, rects: Rect[]) => void,
    merge = 16,
  ) {
    const gl = this.gl,
      ctx = this.sceneCtx;
    if (!gl || !ctx || !this.ok) return;
    const live = drops.filter((drop) => drop.weight > 0.01).slice(0, MAX_DROPS);
    // 묶음마다 유리가 차지하는 자리(그림자와 굴절 여유 포함)
    const rects = new Map<number, Rect>();
    for (const drop of live) {
      const pad = 30,
        x0 = drop.x - drop.hx - pad,
        y0 = drop.y - drop.hy - pad,
        x1 = drop.x + drop.hx + pad,
        y1 = drop.y + drop.hy + pad + 10,
        old = rects.get(drop.group);
      if (!old) rects.set(drop.group, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      else {
        const nx = Math.min(old.x, x0),
          ny = Math.min(old.y, y0);
        old.w = Math.max(old.x + old.w, x1) - nx;
        old.h = Math.max(old.y + old.h, y1) - ny;
        old.x = nx;
        old.y = ny;
      }
    }
    const areas = [...rects.values()].map((r) => {
      const x = Math.max(0, Math.floor(r.x)),
        y = Math.max(0, Math.floor(r.y));
      return {
        x,
        y,
        w: Math.min(this.W, Math.ceil(r.x + r.w)) - x,
        h: Math.min(this.H, Math.ceil(r.y + r.h)) - y,
      };
    });

    ctx.setTransform(this.sceneScale, 0, 0, this.sceneScale, 0, 0);
    paint(ctx, areas);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.scene);
    } catch {
      // 다른 곳에서 온 사진이 섞여 그림을 읽을 수 없으면 유리를 그리지 않고 흰 판으로 물러난다.
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.ok = false;
      return;
    }

    live.forEach((drop, i) => {
      this.b.set([drop.x, drop.y, drop.hx, drop.hy], i * 4);
      this.q.set([drop.radius, drop.weight, drop.dye, drop.frost], i * 4);
      this.lens[i] = drop.lens ? 1 : 0;
    });
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(this.loc.u_res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.loc.u_dpr, this.dpr);
    gl.uniform1i(this.loc.u_scene, 0);
    gl.uniform4fv(this.loc.u_b, this.b);
    gl.uniform4fv(this.loc.u_q, this.q);
    gl.uniform1fv(this.loc.u_lens, this.lens);
    gl.uniform1i(this.loc.u_n, live.length);
    gl.uniform1f(this.loc.u_k, merge);
    // 유리가 있는 자리만 계산한다.
    gl.enable(gl.SCISSOR_TEST);
    for (const area of areas) {
      if (area.w <= 0 || area.h <= 0) continue;
      gl.scissor(
        Math.floor(area.x * this.dpr),
        Math.floor((this.H - area.y - area.h) * this.dpr),
        Math.ceil(area.w * this.dpr),
        Math.ceil(area.h * this.dpr),
      );
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
}

// Mesh drift: an animated WebGL shader background (blobs, greyscale, cursor swirl) behind every screen. Test build, off by default.

const MESH_HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec3 u_colors[8];
uniform vec4 u_scene;      // resolution.xy, time, colour count
uniform vec4 u_shape;      // scale, intensity, paramA, warp
uniform vec4 u_surface;    // detail, contrast, brightness, saturation
uniform vec4 u_finish;     // hue, vignette, blur, grain
uniform vec4 u_transform;  // seed, rotation, drift, OKLab toggle
uniform vec4 u_space;      // offset.xy, pointer.xy
uniform vec4 u_cursor;

#define u_resolution u_scene.xy
#define u_time u_scene.z
#define u_colorCount u_scene.w
#define u_scale u_shape.x
#define u_intensity u_shape.y
#define u_paramA u_shape.z
#define u_warp u_shape.w
#define u_detail u_surface.x
#define u_contrast u_surface.y
#define u_brightness u_surface.z
#define u_saturation u_surface.w
#define u_hue u_finish.x
#define u_vignette u_finish.y
#define u_blur u_finish.z
#define u_grain u_finish.w
#ifdef GL_FRAGMENT_PRECISION_HIGH
#define u_seed u_transform.x
#else
#define u_seed mod(u_transform.x, 31.0)
#endif
#define u_rotate u_transform.y
#define u_drift u_transform.z
#define u_oklab u_transform.w
#define u_offset u_space.xy
#define u_mouse u_space.zw
#define u_cursorPresence u_cursor.x
#define u_cursorEffect u_cursor.y
#define u_cursorStrength u_cursor.z
#define u_cursorRadius u_cursor.w

float hash21(vec2 p) {
#ifndef GL_FRAGMENT_PRECISION_HIGH
  p = mod(p, 31.0);
#endif
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float grainHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.0, 9.2);
    a *= 0.5;
  }
  return v;
}

vec3 hueRotate(vec3 col, float a) {
  const mat3 toYIQ = mat3(0.299, 0.596, 0.211,
                          0.587, -0.274, -0.523,
                          0.114, -0.322, 0.312);
  const mat3 toRGB = mat3(1.0, 1.0, 1.0,
                          0.956, -0.272, -1.106,
                          0.621, -0.647, 1.703);
  vec3 yiq = toYIQ * col;
  float ca = cos(a), sa = sin(a);
  yiq = vec3(yiq.x, yiq.y * ca - yiq.z * sa, yiq.y * sa + yiq.z * ca);
  return toRGB * yiq;
}

`;
const MESH_SHADE = `vec3 shade(vec2 uv, vec2 p, float t) {
  vec3 acc = u_colors[0] * 0.15;
  float total = 0.15;
  for (int i = 0; i < 8; i++) {
    if (float(i) >= u_colorCount) break;
    float fi = float(i);
    vec2 c = vec2(
      sin(t * (0.21 + fi * 0.071) + fi * 2.4 + u_seed),
      cos(t * (0.17 + fi * 0.093) + fi * 1.7)) * (0.45 + u_intensity * 0.35);
    float w = exp(-dot(p - c, p - c) * 6.0);
    acc += u_colors[i] * w;
    total += w;
  }
  return acc / total;
}

`;
// Fluted Glass, adapted from Paper Shaders (https://shaders.paper.design/fluted-glass, Apache-2.0)
const FLUTED_SHADE = `vec3 palette(float x) {
  float n = max(u_colorCount - 1.0, 1.0);
  float f = clamp(x, 0.0, 1.0) * n;
  vec3 col = u_colors[0];
  for (int i = 0; i < 7; i++) {
    if (float(i) < n)
      col = mix(col, u_colors[i + 1], smoothstep(0.0, 1.0, clamp(f - float(i), 0.0, 1.0)));
  }
  return col;
}

vec3 shade(vec2 uv, vec2 p, float t) {
  float flutes = mix(42.0, 7.0, u_paramA);
  float cell = fract((p.x + 1.0) * flutes) - 0.5;
  float prism = sin(cell * 3.1415926) * (0.03 + u_intensity * 0.2);
  vec2 samplePoint = p + vec2(prism, sin(p.x * flutes + t * 0.2) * prism * 0.35);
  float field = fbm(samplePoint * 2.2 + vec2(t * 0.035, -t * 0.025) + u_seed);
  field += 0.24 * sin(samplePoint.y * 3.0 + samplePoint.x * 1.3);
  float highlight = pow(1.0 - abs(cell) * 2.0, mix(12.0, 2.0, u_intensity));
  float shadow = smoothstep(0.18, 0.5, abs(cell));
  vec3 glass = palette(clamp(field + highlight * 0.3, 0.0, 1.0));
  return glass * (0.72 + highlight * 0.42 - shadow * 0.12);
}

`;
const MESH_MAIN = `void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  vec2 screenUv = uv;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_resolution.xy)
    / min(u_resolution.x, u_resolution.y);
  float cursorMask = 0.0;

  if (u_cursorPresence > 0.001) {
    vec2 cursor = (0.5 * u_mouse * u_resolution.xy)
      / min(u_resolution.x, u_resolution.y);
    vec2 cursorDelta = p - cursor;
    if (u_cursorEffect < 0.5) {
      p += cursor * u_cursorPresence * u_cursorStrength * 0.55;
    } else {
      float cursorDistance = length(cursorDelta);
      vec2 cursorDirection = cursorDelta / max(cursorDistance, 0.0001);
      cursorMask = u_cursorPresence
        * (1.0 - smoothstep(0.0, u_cursorRadius, cursorDistance));
      if (u_cursorEffect < 1.5) {
        p -= cursorDirection * cursorMask * u_cursorStrength * 0.24;
      } else if (u_cursorEffect < 2.5) {
        float cursorAngle = cursorMask * u_cursorStrength * 2.2;
        float cc = cos(cursorAngle), cs = sin(cursorAngle);
        p = cursor + mat2(cc, -cs, cs, cc) * cursorDelta;
      } else if (u_cursorEffect < 3.5) {
        float ripple = sin(
          cursorDistance / max(u_cursorRadius, 0.001) * 18.0 - u_time * 5.0);
        p -= cursorDirection * ripple * cursorMask * u_cursorStrength * 0.07;
      }
    }
  }

  uv = p * min(u_resolution.x, u_resolution.y) / u_resolution.xy + 0.5;
  p *= u_scale;
  if (abs(u_rotate) > 0.0001) {
    float cr = cos(u_rotate), sr = sin(u_rotate);
    p = mat2(cr, -sr, sr, cr) * p;
  }
  p += u_offset;
  if (u_drift > 0.0001)
    p += u_drift * vec2(sin(u_time * 0.31), cos(u_time * 0.23));
  if (u_warp > 0.0) {
    p += u_warp * (vec2(
      fbm(p * u_detail + u_seed),
      fbm(p * u_detail + vec2(5.2, 1.3))) - 0.5);
  }
  vec3 col;
  if (u_blur > 0.0) {
    float e = u_blur;
    float pe = e * u_scale;
    vec2 uvE = vec2(e) * min(u_resolution.x, u_resolution.y) / u_resolution.xy;
    col  = shade(uv, p, u_time) * 0.36;
    col += shade(uv + vec2(uvE.x, 0.0), p + vec2(pe, 0.0), u_time) * 0.16;
    col += shade(uv - vec2(uvE.x, 0.0), p - vec2(pe, 0.0), u_time) * 0.16;
    col += shade(uv + vec2(0.0, uvE.y), p + vec2(0.0, pe), u_time) * 0.16;
    col += shade(uv - vec2(0.0, uvE.y), p - vec2(0.0, pe), u_time) * 0.16;
  } else {
    col = shade(uv, p, u_time);
  }
  if (abs(u_contrast - 1.0) > 0.0001)
    col = (col - 0.5) * u_contrast + 0.5;
  if (abs(u_saturation - 1.0) > 0.0001) {
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(luma), col, u_saturation);
  }
  if (abs(u_hue) > 0.0001)
    col = hueRotate(col, u_hue);
  if (abs(u_brightness) > 0.0001)
    col += u_brightness;
  if (u_vignette > 0.0001) {
    float vd = length(screenUv - 0.5) * 1.41421356;
    col *= 1.0 - u_vignette * smoothstep(0.35, 1.0, vd);
  }
  if (u_cursorPresence > 0.001 && u_cursorEffect > 3.5)
    col += (vec3(0.18) + col * 0.12) * cursorMask * u_cursorStrength;
  if (u_grain > 0.0001)
    col += (grainHash(
      gl_FragCoord.xy + vec2(u_seed * 17.0, u_seed * 31.0)) - 0.5) * u_grain;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const grey = (c) => c.concat(Array(24 - c.length).fill(0));
// the OKLab blend is left out (u_oklab = 0 in both recipes), so the colours mix straight
const MESH_RECIPES = {
  mesh: { // "Mesh drift": greys, speed 28, cursor swirl
    shade: MESH_SHADE, speed: 0.63, cursor: 1, cursorVec: [2.0, 0.64, 0.58],
    colours: grey([0.063, 0.063, 0.063, 0.961, 0.961, 0.961, 0.690, 0.690, 0.690, 0.227, 0.227, 0.227]),
    shape: [1.18, 0.75, 0.31, 0.11], surface: [3.36, 1.00, -0.07, 0.96], finish: [3.42, 0.27, 0.008, 0.09], transform: [9818.0, 3.44, 0.17, 0], space: [0.13, 0.22],
  },
  fluted: { // "Fluted Glass": ember reds to cream, speed 64, cursor off
    shade: FLUTED_SHADE, speed: 1.32, cursor: 0, cursorVec: [2.0, 0.65, 0.46],
    colours: grey([0.086, 0.043, 0.043, 0.761, 0.251, 0.165, 0.957, 0.616, 0.216, 1.0, 0.910, 0.761]),
    shape: [1.92, 0.86, 0.32, 0.08], surface: [2.62, 1.00, 0.00, 1.00], finish: [0, 0, 0, 0.09], transform: [5114.0, 1.94, 0, 0], space: [0, 0],
  },
};

/** Starts the Mesh drift background in `host` (a canvas behind its content). Returns { stop() }, or null without WebGL. */
const meshHex = (c) => '#' + [0, 1, 2].map((i) => Math.round(c[i] * 255).toString(16).padStart(2, '0')).join('');
const meshRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
/** The four colours a recipe starts with, as #rrggbb (low to high). */
function meshDefaultColours(kind) { const c = (MESH_RECIPES[kind] || MESH_RECIPES.mesh).colours; return [0, 1, 2, 3].map((i) => meshHex(c.slice(i * 3, i * 3 + 3))); }

function meshDriftStart(host, kind = 'mesh', hexes = null) {
  const R = MESH_RECIPES[kind] || MESH_RECIPES.mesh;
  const canvas = document.createElement('canvas');
  canvas.className = 'vk-mesh' + (kind === 'fluted' ? ' vk-still' : ''); // vk-still: drawn once, then drifted by a CSS transform (styles.css)
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vert = make(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}');
  const frag = make(gl.FRAGMENT_SHADER, MESH_HEAD + R.shade + MESH_MAIN);
  if (!vert || !frag) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vert); gl.attachShader(prog, frag); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); // one triangle over the screen
  const at = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const u = (name) => gl.getUniformLocation(prog, name);
  const uScene = u('u_scene'), uSpace = u('u_space'), uCursor = u('u_cursor');
  const uColors = u('u_colors[0]');
  let redraw = null; // set below once the frame loop exists
  const setColours = (list) => {
    const c = R.colours.slice();
    if (Array.isArray(list)) list.slice(0, 4).forEach((h, i) => { if (/^#[0-9a-f]{6}$/i.test(h)) c.splice(i * 3, 3, ...meshRgb(h)); });
    gl.uniform3fv(uColors, new Float32Array(c));
    if (redraw) redraw();
  };
  setColours(hexes);
  gl.uniform4f(u('u_shape'), ...R.shape);
  gl.uniform4f(u('u_surface'), ...R.surface);
  gl.uniform4f(u('u_finish'), ...R.finish);
  gl.uniform4f(u('u_transform'), ...R.transform);
  host.prepend(canvas);

  const mouse = { x: 0, y: 0, want: 0, presence: 0 };
  const move = (e) => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = 1 - ((e.clientY - r.top) / r.height) * 2;
    mouse.want = 1;
  };
  const leave = () => { mouse.want = 0; };
  window.addEventListener('pointermove', move, { passive: true });
  document.addEventListener('pointerleave', leave);

  let raf = 0, last = 0, clock = 0, gone = false;
  const still = kind === 'fluted'; // Fluted Glass is drawn once, not every frame; it redraws only on resize, new colours or when the window shows again
  const idle = () => document.hidden || (!still && !document.hasFocus()); // a hidden window draws nothing, nor does an unfocused one for the live shader (the still one draws once and only its drift pauses)
  redraw = () => { if (still && !raf && !gone && !idle()) raf = window.requestAnimationFrame(frame); };
  if (still && window.ResizeObserver) new ResizeObserver(redraw).observe(canvas);
  const frame = (now) => {
    raf = 0;
    if (gone || idle()) return; // focus and visibilitychange start it again
    if (!still && last && now - last < 15) { raf = window.requestAnimationFrame(frame); return; } // 60 fps at most, even on 120 Hz screens
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    clock += dt;
    mouse.presence += (mouse.want - mouse.presence) * Math.min(1, dt * 6);
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * 0.5; // half resolution: the pattern is soft, so it looks the same for a quarter of the pixels
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform4f(uScene, w, h, clock * R.speed, 4.0);
    gl.uniform4f(uSpace, R.space[0], R.space[1], mouse.x, mouse.y);
    gl.uniform4f(uCursor, mouse.presence * R.cursor, ...R.cursorVec);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    raf = still ? 0 : window.requestAnimationFrame(frame);
  };
  const wake = () => { document.body.classList.toggle('vk-blurred', document.hidden || !document.hasFocus()); if (!raf && !gone && !idle()) { last = 0; raf = window.requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('focus', wake);
  window.addEventListener('blur', wake);
  wake();
  return {
    canvas, kind, setColours,
    stop() {
      gone = true;
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', leave);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('blur', wake);
      document.body.classList.remove('vk-blurred');
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      canvas.remove();
    },
  };
}

/** The four colour pickers of the shader that is on (low to high); each change shows at once and is kept. */
// Ready-made colour sets, dark to light (Low, Mid, High, Top). They work on both shaders.
const SHADER_PRESETS = [
  ['Aurora', 'Cực quang', ['#05121c', '#0b6b63', '#3ddc97', '#d9fff0']],
  ['Dusk', 'Hoàng hôn', ['#140a24', '#5b2a86', '#e0508f', '#ffc78a']],
  ['Ember', 'Than hồng', ['#120604', '#7a1d0c', '#f0641e', '#ffd9a0']],
  ['Ocean', 'Đại dương', ['#020b1c', '#0a3d91', '#2fa4ff', '#d6f0ff']],
  ['Orchid', 'Phong lan', ['#100818', '#4a2a8c', '#b46cf0', '#f3dcff']],
  ['Mint', 'Bạc hà', ['#06140f', '#1f6b52', '#7fe0b8', '#effff7']],
  ['Graphite', 'Than chì', ['#050505', '#262626', '#7d7d7d', '#f2f2f2']],
  ['Gold', 'Vàng kim', ['#0f0a02', '#5c3d0a', '#c99a2e', '#fff1c4']],
];

function shaderColourRow(parent, plugin) {
  const p = plugin, kind = p.mesh && p.mesh.kind;
  if (!kind) return;
  const saved = () => (p.settings.meshColours || {})[kind] || meshDefaultColours(kind);
  const row = parent.createDiv({ cls: 'tvj-shade-row' });
  const names = [labSay('Low', 'Thấp'), labSay('Mid', 'Giữa'), labSay('High', 'Cao'), labSay('Top', 'Đỉnh')];
  const save = () => Promise.resolve(p.saveData(p.settings)).catch(() => {});
  const inputs = names.map((name, i) => {
    const box = row.createDiv({ cls: 'tvj-shade-pick' });
    const input = box.createEl('input', { type: 'color' });
    input.value = saved()[i];
    box.createSpan({ text: name });
    input.addEventListener('input', () => {
      const list = inputs.map((x) => x.value);
      p.settings.meshColours = { ...(p.settings.meshColours || {}), [kind]: list };
      if (p.mesh) p.mesh.setColours(list);
      save();
    });
    return input;
  });
  const sets = parent.createDiv({ cls: 'tvj-shade-sets' });
  for (const [en, vi, list] of SHADER_PRESETS) {
    const b = sets.createEl('button', { cls: 'tvj-shade-set', attr: { title: labSay(en, vi), 'aria-label': labSay(en, vi) } });
    b.createSpan({ cls: 'tvj-shade-strip', attr: { style: `background:linear-gradient(90deg,${list.join(',')})` } });
    b.createSpan({ cls: 'tvj-shade-name', text: labSay(en, vi) });
    b.addEventListener('click', () => {
      p.settings.meshColours = { ...(p.settings.meshColours || {}), [kind]: list.slice() };
      if (p.mesh) p.mesh.setColours(list);
      inputs.forEach((x, i) => { x.value = list[i]; });
      save();
    });
  }
  parent.createEl('button', { text: labSay('Reset colours', 'Đặt lại màu') }).addEventListener('click', () => {
    const def = meshDefaultColours(kind);
    const rest = { ...(p.settings.meshColours || {}) }; delete rest[kind];
    p.settings.meshColours = rest;
    if (p.mesh) p.mesh.setColours(def);
    inputs.forEach((x, i) => { x.value = def[i]; });
    save();
  });
}

class ShaderColoursModal extends ThemedModal {
  constructor(app, plugin) { super(app); this.plugin = plugin; }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl('h2', { text: labSay('Shader colours', 'Màu nền shader') });
    if (!(this.plugin.mesh && this.plugin.mesh.kind)) contentEl.createEl('p', { text: labSay('Turn a shader background on first (Style → Custom).', 'Hãy bật nền shader trước (Style → Custom).') });
    else shaderColourRow(contentEl, this.plugin);
  }
  onClose() { this.contentEl.empty(); }
}

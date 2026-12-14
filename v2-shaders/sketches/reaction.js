// Direction 7 · GPU simulation. The graphics card as a computer: a chemistry simulation lives in a
// texture, and a shader advances every cell at once, reading one texture and writing the other.
{
  let progs = null, failed = false, fmt = null, targets = [], simW = 0, simH = 0, lastPen = null;

  // Feed and kill rates (Gray-Scott model) for some well-known pattern families.
  const PRESETS = {
    Coral: [0.0545, 0.062], Mitosis: [0.0367, 0.0649], Mazes: [0.029, 0.057], Solitons: [0.03, 0.062],
    Worms: [0.078, 0.061], Waves: [0.014, 0.045], Holes: [0.039, 0.058],
  };

  // One simulation step. Red channel = chemical A, green = chemical B.
  const SIM = `
uniform sampler2D uState;
uniform float uFeed, uKill, uMap, uBrush, uDrawing;
uniform vec4 uPen;  // the pointer's stroke since the last frame, from xy to zw, in simulation pixels

vec2 at(vec2 off) { return texture2D(uState, fract((gl_FragCoord.xy + off) / uRes)).xy; }

float segment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0));
}

void main() {
  vec2 c = at(vec2(0.0));
  // Laplacian: how a cell differs from the average of its neighbours. Diffusion closes that gap.
  vec2 lap = 0.2 * (at(vec2(1.0, 0.0)) + at(vec2(-1.0, 0.0)) + at(vec2(0.0, 1.0)) + at(vec2(0.0, -1.0)))
           + 0.05 * (at(vec2(1.0, 1.0)) + at(vec2(-1.0, 1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, -1.0)))
           - c;
  // Map mode spreads feed along y and kill along x, inside the narrow band where patterns form,
  // so every pattern family grows side by side.
  vec2 uv = gl_FragCoord.xy / uRes;
  float fm = mix(0.01, 0.09, uv.y);
  float km = 0.047 + 0.35 * fm - 1.8 * fm * fm + 0.008 * (uv.x - 0.25);
  float f = mix(uFeed, fm, uMap);
  float k = mix(uKill, km, uMap);
  float a = c.x, b = c.y, abb = a * b * b;
  a += lap.x - abb + f * (1.0 - a);         // A spreads, gets eaten by B, and is fed back in
  b += 0.5 * lap.y + abb - (k + f) * b;     // B spreads half as fast, multiplies by eating A, and dies off
  if (uDrawing > 0.5 && segment(gl_FragCoord.xy, uPen.xy, uPen.zw) < uBrush) b = 0.9;
  gl_FragColor = vec4(clamp(a, 0.0, 1.0), clamp(b, 0.0, 1.0), 0.0, 1.0);
}`;

  // Starting state: chemical A everywhere, plus a scatter of small drops of B.
  const SEED = `
uniform float uSeed;
void main() {
  vec2 g = gl_FragCoord.xy / 24.0;
  float drop = step(0.9, hash21(floor(g) + uSeed)) * step(length(fract(g) - 0.5), 0.3);
  gl_FragColor = vec4(1.0, drop, 0.0, 1.0);
}`;

  // Paints the state: B's amount picks the color, and its slope lights it like an embossed surface.
  const SHOW = `
uniform sampler2D uState;
uniform vec2 uSim;
uniform float uEmboss;
uniform vec3 uColorA, uColorB, uColorC;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes, e = 1.0 / uSim;
  float b = texture2D(uState, uv).y;
  float dx = texture2D(uState, uv + vec2(e.x, 0.0)).y - texture2D(uState, uv - vec2(e.x, 0.0)).y;
  float dy = texture2D(uState, uv + vec2(0.0, e.y)).y - texture2D(uState, uv - vec2(0.0, e.y)).y;
  vec3 n = normalize(vec3(-dx, -dy, 0.12));
  float light = dot(n, normalize(vec3(-0.6, 0.6, 0.5)));
  vec3 col = mix(uColorA, uColorB, smoothstep(0.0, 0.35, b));
  col = mix(col, uColorC, smoothstep(0.25, 0.45, b));
  col *= mix(1.0, 0.45 + 0.9 * light, uEmboss);
  col += uEmboss * 0.4 * pow(max(light, 0.0), 12.0);
  gl_FragColor = vec4(col, 1.0);
}`;

  // The state needs finer steps than 8-bit color allows, so it lives in floating-point textures.
  function floatFormat(gl) {
    const linear = gl.getExtension('OES_texture_float_linear') ? gl.LINEAR : gl.NEAREST;
    if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
      return gl.getExtension('EXT_color_buffer_float') ? { internal: gl.RGBA32F, type: gl.FLOAT, filter: linear } : null;
    }
    if (gl.getExtension('OES_texture_float') && gl.getExtension('WEBGL_color_buffer_float')) {
      return { internal: gl.RGBA, type: gl.FLOAT, filter: linear };
    }
    const half = gl.getExtension('OES_texture_half_float');
    if (half && gl.getExtension('EXT_color_buffer_half_float')) {
      const halfLinear = gl.getExtension('OES_texture_half_float_linear') ? gl.LINEAR : gl.NEAREST;
      return { internal: gl.RGBA, type: half.HALF_FLOAT_OES, filter: halfLinear };
    }
    return null;
  }

  // A texture plus a framebuffer that lets shaders draw into it.
  function makeTarget(gl, w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt.internal, w, h, 0, gl.RGBA, fmt.type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, fmt.filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, fmt.filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return ok ? { tex, fb } : null;
  }

  function fail(message) {
    failed = true;
    console.error(`reaction: ${message}`);
  }

  SKETCHES.push({
    id: 'reaction',
    name: 'Reaction diffusion',
    tag: 'GPU simulation',
    canvas: 'webgl',
    about: 'The graphics card as a computer. Two chemicals live in a texture (an image the GPU can read and write): A is fed in, B eats A to multiply, and both spread to their neighbours. Each frame a shader updates every cell at once, a dozen times over. Click and drag to pour in more B. The Map preset grows every pattern side by side.',
    params: {
      preset: { value: 'Coral', options: [...Object.keys(PRESETS), 'Map', 'Custom'], folder: 'Chemistry' },
      feed: { value: 0.055, min: 0.005, max: 0.1, step: 0.0005, label: 'Feed (Custom)', folder: 'Chemistry' },
      kill: { value: 0.062, min: 0.04, max: 0.075, step: 0.0005, label: 'Kill (Custom)', folder: 'Chemistry' },
      steps: { value: 12, min: 1, max: 40, step: 1, label: 'Steps per frame', folder: 'Chemistry' },
      scale: { value: 0.5, min: 0.25, max: 1, step: 0.05, label: 'Grid detail', reset: true, folder: 'Chemistry' },
      brush: { value: 10, min: 2, max: 40, step: 1, label: 'Brush size', folder: 'Chemistry' },
      colorA: { value: '#0b0d1a', label: 'Background', dark: true, folder: 'Color' },
      colorB: { value: '#2ec5b6', label: 'Pattern', folder: 'Color' },
      colorC: { value: '#f6f1d1', label: 'Peaks', folder: 'Color' },
      emboss: { value: true, label: 'Emboss', folder: 'Color' },
      resolution: GL.RESOLUTION,
    },

    // Allocates the two state textures at the window size times `scale`, and seeds one of them.
    setup({ gl, p, w, h }) {
      if (!gl || failed) return;
      if (!progs) {
        fmt = floatFormat(gl);
        if (!fmt) return fail('this browser cannot draw into floating-point textures.');
        try {
          progs = { sim: GL.compile(gl, SIM), seed: GL.compile(gl, SEED), show: GL.compile(gl, SHOW) };
        } catch (e) {
          return fail(`a shader did not compile.\n${e.message}`);
        }
      }
      for (const t of targets) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
      simW = Math.max(16, Math.round(w * p.scale));
      simH = Math.max(16, Math.round(h * p.scale));
      targets = [makeTarget(gl, simW, simH), makeTarget(gl, simW, simH)];
      if (targets.includes(null)) { targets = []; return fail('could not create the simulation textures.'); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets[0].fb);
      gl.viewport(0, 0, simW, simH);
      GL.draw(gl, progs.seed, { uRes: [simW, simH], uSeed: Math.random() * 100 });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },

    draw({ gl, p, w, h, mouse }) {
      if (!progs || !targets.length) return;
      const [feed, kill] = PRESETS[p.preset] || [p.feed, p.kill];
      const pen = [(mouse.x / w) * simW, (1 - mouse.y / h) * simH];
      const drawing = mouse.down && mouse.inside;
      const stroke = [...(drawing && lastPen ? lastPen : pen), ...pen];
      lastPen = drawing ? pen : null;

      // Ping-pong: read from one texture, write the next step into the other, swap, repeat.
      gl.viewport(0, 0, simW, simH);
      gl.activeTexture(gl.TEXTURE0);
      for (let i = 0; i < p.steps; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, targets[1].fb);
        gl.bindTexture(gl.TEXTURE_2D, targets[0].tex);
        GL.draw(gl, progs.sim, {
          uRes: [simW, simH], uFeed: feed, uKill: kill, uMap: p.preset === 'Map' ? 1 : 0,
          uBrush: p.brush, uDrawing: drawing ? 1 : 0, uPen: stroke,
        });
        targets.reverse();
      }

      const res = GL.fit(gl, w, h, p.resolution);
      gl.bindTexture(gl.TEXTURE_2D, targets[0].tex);
      GL.draw(gl, progs.show, {
        uRes: res, uSim: [simW, simH], uEmboss: p.emboss ? 1 : 0,
        uColorA: GL.asUniform({}, p.colorA), uColorB: GL.asUniform({}, p.colorB), uColorC: GL.asUniform({}, p.colorC),
      });
    },
  });
}

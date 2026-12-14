sketch(function () {
  // Wave interference: circular waves from several sources add up. Crests reinforce; crest plus trough cancel.
  let paint = null, phase = 0;
  const MAX = 12;

  const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform vec2 uSrc[${MAX}];
uniform float uN, uK, uPhase, uStep, uMode, uGain;
uniform vec3 uPos, uNeg;

void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 sum = vec2(0.0); // each wave as a complex number: (cos, sin) of its phase here
  float near = 1e9;
  for (int i = 0; i < ${MAX}; i++) {
    if (float(i) >= uN) break;
    float r = length(p - uSrc[i]);
    near = min(near, r);
    float ph = uK * r - uPhase + uStep * float(i);
    sum += vec2(cos(ph), sin(ph)) / sqrt(max(uK * r / 6.2832, 1.0)); // waves weaken as they spread
  }
  vec3 col;
  if (uMode < 0.5) {
    float v = sum.x * uGain; // water height right now
    col = (v > 0.0 ? uPos : uNeg) * (1.0 - exp(-abs(v) * 2.0));
  } else {
    float v = dot(sum, sum) * uGain * uGain; // average energy: the loud and quiet zones
    col = mix(uNeg * 0.2, uPos, 1.0 - exp(-v * 1.5));
  }
  col += vec3(1.0) * smoothstep(5.0, 2.5, near); // white dots mark the sources
  gl_FragColor = vec4(col, 1.0);
}`;

  return {
    id: 'waves',
    name: 'Wave interference',
    group: 'Physics',
    canvas: 'webgl',
    about: 'Each white dot sends out circular waves, like pebbles dropped in a pond. Where crest meets crest the water rises higher; where crest meets trough the two cancel to flat water. The interference view shows only the loud and quiet zones. Phase step delays each source a little more than the one before, which steers the combined beam sideways: the idea behind phased-array radar and 5G antennas.',
    params: {
      sources: { value: 2, min: 1, max: MAX, step: 1, folder: 'Sources' },
      layout: { value: 'line', options: ['line', 'circle'], folder: 'Sources' },
      spacing: { value: 0.12, min: 0, max: 0.6, step: 0.001, folder: 'Sources' },
      phaseStep: { value: 0, min: -3.14, max: 3.14, step: 0.01, label: 'Phase step (rad)', folder: 'Sources' },
      wavelength: { value: 0.04, min: 0.005, max: 0.3, step: 0.0005, folder: 'Waves' },
      speed: { value: 1, min: 0, max: 4, step: 0.01, label: 'Waves per second', folder: 'Waves' },
      view: { value: 'waves', options: ['waves', 'interference'], folder: 'Waves' },
      gain: { value: 1.5, min: 0.1, max: 5, step: 0.01, label: 'Brightness', folder: 'Waves' },
      crest: { value: '#5fd0ff', folder: 'Color' },
      trough: { value: '#ff5c8a', folder: 'Color' },
      resolution: { value: 1, min: 0.25, max: 2, step: 0.25, label: 'Pixel scale', fixed: true, folder: 'Performance' },
    },

    setup({ gl }) {
      paint ||= shaderProgram(gl, FRAG);
    },

    draw({ gl, p, w, h, dt, caption }) {
      const [W, H] = fitGL(gl, w, h, p.resolution);
      phase += dt * p.speed * TAU;
      const n = p.sources, gap = p.spacing * H, src = new Float32Array(MAX * 2);
      for (let i = 0; i < n; i++) {
        if (p.layout === 'line') { // a row near the bottom, so the beam fans upward
          src[i * 2] = W / 2 + (i - (n - 1) / 2) * gap;
          src[i * 2 + 1] = H * 0.12;
        } else {
          const a = (i / n) * TAU;
          src[i * 2] = W / 2 + Math.cos(a) * gap;
          src[i * 2 + 1] = H / 2 + Math.sin(a) * gap;
        }
      }
      paint(u => {
        gl.uniform2f(u('uRes'), W, H);
        gl.uniform2fv(u('uSrc'), src);
        gl.uniform1f(u('uN'), n);
        gl.uniform1f(u('uK'), TAU / (p.wavelength * H));
        gl.uniform1f(u('uPhase'), phase);
        gl.uniform1f(u('uStep'), p.phaseStep);
        gl.uniform1f(u('uMode'), p.view === 'waves' ? 0 : 1);
        gl.uniform1f(u('uGain'), p.gain);
        gl.uniform3fv(u('uPos'), hexVec(p.crest));
        gl.uniform3fv(u('uNeg'), hexVec(p.trough));
      });
      caption(`${n} source${n > 1 ? 's' : ''} · phase step ${p.phaseStep.toFixed(2)} rad`);
    },
  };
});

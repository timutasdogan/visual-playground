sketch(function () {
  // Julia and Mandelbrot sets: repeat z = z² + c for every pixel and count the steps until z escapes.
  let paint = null, orbit = 0;

  const FRAG = `
precision highp float;
uniform vec2 uRes, uC, uCenter;
uniform float uScale, uIter, uMandel, uHue, uCycle, uGlow;

// Smooth rainbow palette (Inigo Quilez's cosine palette).
vec3 palette(float t) {
  return 0.5 + 0.5 * cos(6.28318 * (t + uHue + vec3(0.0, 0.15, 0.3)));
}

void main() {
  vec2 p = uCenter + (gl_FragCoord.xy - 0.5 * uRes) * uScale;
  vec2 z = mix(p, vec2(0.0), uMandel);   // Julia: start at the pixel. Mandelbrot: start at 0.
  vec2 c = mix(uC, p, uMandel);          // Julia: one c for all pixels. Mandelbrot: c is the pixel.
  float n = 0.0;
  for (int i = 0; i < 2000; i++) {
    if (n >= uIter || dot(z, z) > 256.0) break;
    z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c; // z² + c, written out for complex numbers
    n += 1.0;
  }
  if (n >= uIter) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); // never escaped: inside the set
    return;
  }
  float sn = n + 1.0 - log2(log2(dot(z, z)) * 0.5); // smooth escape count, so colors blend without bands
  vec3 col = palette(sn * 0.03 * uCycle);
  col *= 1.0 - exp(-sn * 0.05 * uGlow);
  gl_FragColor = vec4(col, 1.0);
}`;

  return {
    id: 'julia',
    name: 'Julia set',
    group: 'Math',
    canvas: 'webgl',
    about: 'Every pixel is a complex number z (a point on a 2D number plane). Repeat z = z² + c: some points fly off to infinity, others stay trapped forever (black). Color counts how fast each point escaped. Nudge c by 0.001 with the arrow keys and the whole shape reorganizes; hold the mouse button on the image to set c directly. Mandelbrot mode shows every possible c at once.',
    params: {
      type: { value: 'Julia', options: ['Julia', 'Mandelbrot'], folder: 'Set' },
      cRe: { value: -0.8, min: -2, max: 2, step: 0.001, label: 'c real', folder: 'Set' },
      cIm: { value: 0.156, min: -2, max: 2, step: 0.001, label: 'c imaginary', folder: 'Set' },
      wander: { value: 0.01, min: 0, max: 0.2, step: 0.001, label: 'c wander', folder: 'Set' },
      zoom: { value: 0, min: -1, max: 16, step: 0.01, label: 'Zoom (×2 per 1)', fixed: true, folder: 'View' },
      centerX: { value: 0, min: -2, max: 2, step: 0.0005, label: 'Center x', fixed: true, folder: 'View' },
      centerY: { value: 0, min: -2, max: 2, step: 0.0005, label: 'Center y', fixed: true, folder: 'View' },
      iterations: { value: 300, min: 20, max: 2000, step: 10, fixed: true, folder: 'View' },
      hue: { value: 0.55, min: 0, max: 1, step: 0.005, folder: 'Color' },
      cycle: { value: 1, min: 0.1, max: 6, step: 0.05, label: 'Color bands', folder: 'Color' },
      glow: { value: 1, min: 0.2, max: 4, step: 0.05, folder: 'Color' },
      resolution: { value: 1, min: 0.25, max: 2, step: 0.25, label: 'Pixel scale', fixed: true, folder: 'Performance' },
    },

    setup({ gl }) {
      paint ||= shaderProgram(gl, FRAG);
    },

    draw({ gl, p, w, h, dt, mouse, set, caption }) {
      const [W, H] = fitGL(gl, w, h, p.resolution);
      const scale = 3 / 2 ** p.zoom / H; // complex units per canvas pixel
      const mandel = p.type === 'Mandelbrot';
      if (!mandel && mouse.down && mouse.inside) {
        const k = scale * p.resolution; // complex units per screen pixel
        set('cRe', clamp(+(p.centerX + (mouse.x - w / 2) * k).toFixed(4), -2, 2));
        set('cIm', clamp(+(p.centerY + (h / 2 - mouse.y) * k).toFixed(4), -2, 2));
      }
      orbit += dt * 0.4;
      const cr = p.cRe + Math.cos(orbit) * p.wander, ci = p.cIm + Math.sin(orbit) * p.wander;
      caption(mandel ? `Mandelbrot · zoom 2^${p.zoom.toFixed(2)}` : `c = ${cr.toFixed(4)} ${ci < 0 ? '−' : '+'} ${Math.abs(ci).toFixed(4)}i`);
      paint(u => {
        gl.uniform2f(u('uRes'), W, H);
        gl.uniform2f(u('uC'), cr, ci);
        gl.uniform2f(u('uCenter'), p.centerX, p.centerY);
        gl.uniform1f(u('uScale'), scale);
        gl.uniform1f(u('uIter'), p.iterations);
        gl.uniform1f(u('uMandel'), mandel ? 1 : 0);
        gl.uniform1f(u('uHue'), p.hue);
        gl.uniform1f(u('uCycle'), p.cycle);
        gl.uniform1f(u('uGlow'), p.glow);
      });
    },
  };
});

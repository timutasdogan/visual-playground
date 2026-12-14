// Direction 10 · post-processing. Paint a picture, then throw most of its colors away on purpose.
shaderSketch({
  id: 'dither',
  name: 'Dither',
  tag: 'post-processing',
  about: 'Post-processing. The shader first paints a picture (a lit ball, ripples or clouds), then throws most of the color away: each chunky pixel snaps to a few shades, and a threshold pattern decides which way it rounds. That pattern is the whole look, from 1990s handheld consoles to newspaper halftone. Move the pointer to move the light.',
  params: {
    pattern: { value: 'Bayer', options: ['Bayer', 'Halftone', 'Noise', 'Lines'], label: 'Dither', folder: 'Dither' },
    pixel: { value: 3, min: 1, max: 16, step: 1, label: 'Pixel size', folder: 'Dither' },
    levels: { value: 2, min: 2, max: 6, step: 1, label: 'Shades', folder: 'Dither' },
    contrast: { value: 1.3, min: 0.5, max: 3, step: 0.01, folder: 'Dither' },
    scene: { value: 'Sphere', options: ['Sphere', 'Ripples', 'Clouds'], label: 'Picture', folder: 'Picture' },
    speed: { value: 1, min: 0, max: 3, step: 0.01, folder: 'Picture' },
    ink: { value: '#120e1f', dark: true, folder: 'Color' },
    mid: { value: '#e8505b', label: 'Mid tone', folder: 'Color' },
    paper: { value: '#f2e8d5', folder: 'Color' },
  },
  frag: `
uniform float uPattern, uPixel, uLevels, uContrast, uScene;
uniform vec3 uInk, uMid, uPaper;

// Bayer matrix: a fixed grid of thresholds, ordered so that neighbouring pixels differ as much as possible.
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }

// The picture being dithered: brightness 0-1 at point p.
float scene(vec2 p) {
  vec2 m = (uMouse.xy - 0.5) * uRes / uRes.y;
  if (uScene < 0.5) {
    // A bobbing, spinning checkered ball lit from the pointer's side, over a floor with its shadow.
    vec3 L = normalize(vec3(2.0 * m + vec2(-0.4, 0.5), 0.9));
    vec2 c = vec2(0.0, 0.03 + 0.03 * sin(uTime * 2.0));
    float r = 0.3;
    vec2 d = p - c;
    float lum = mix(0.62, 0.18, smoothstep(-0.5, 0.45, p.y));
    vec2 s = (p - vec2(c.x - 0.15 * L.x, -0.33)) * vec2(1.0, 3.5);
    lum *= 1.0 - 0.6 * smoothstep(0.35, 0.0, length(s));
    if (length(d) < r) {
      vec3 n = vec3(d / r, sqrt(max(0.0, 1.0 - dot(d, d) / (r * r))));
      vec3 q = n;
      q.xz = rot(uTime * 0.8) * q.xz;
      q.xy = rot(0.4) * q.xy;
      float checker = smoothstep(-0.1, 0.1, sin(atan(q.x, q.z) * 4.0) * sin(asin(clamp(q.y, -1.0, 1.0)) * 6.0));
      float dif = max(dot(n, L), 0.0);
      float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 30.0);
      lum = (0.08 + 0.92 * dif) * (0.35 + 0.65 * checker) + 0.8 * spec;
    }
    return lum;
  }
  if (uScene < 1.5) {
    // Ripples: two wave sources, one at the pointer and one circling. Where waves cross they interfere.
    vec2 b = 0.35 * vec2(cos(uTime * 0.4), sin(uTime * 0.53));
    return 0.5 + 0.25 * (sin(length(p - m) * 45.0 - uTime * 4.0) + sin(length(p - b) * 45.0 - uTime * 4.0));
  }
  // Clouds: warped fractal noise.
  vec2 q = p * 2.5 + m;
  vec2 w = vec2(fbm(q + 0.1 * uTime, 4.0), fbm(q + vec2(3.1, 1.7) - 0.08 * uTime, 4.0));
  return smoothstep(0.25, 0.8, fbm(q + 1.5 * w, 5.0));
}

float picture(vec2 px) {
  return clamp((scene((px - 0.5 * uRes) / uRes.y) - 0.5) * uContrast + 0.5, 0.0, 1.0);
}

void main() {
  float s = max(uPixel, 1.0);
  vec3 col;
  if (uPattern > 0.5 && uPattern < 1.5) {
    // Halftone: a printer's grid of dots tilted 45°. The darker the picture there, the bigger the dot.
    float size = s * 4.0;
    vec2 g = rot(PI * 0.25) * gl_FragCoord.xy / size;
    float lum = picture(rot(-PI * 0.25) * (floor(g) + 0.5) * size);
    float r = 0.72 * sqrt(1.0 - lum);
    float d = length(fract(g) - 0.5);
    vec3 dotColor = mix(uInk, uMid, step(3.0, uLevels) * smoothstep(0.3, 0.7, lum));
    col = mix(uPaper, dotColor, smoothstep(r + 0.7 / size, r - 0.7 / size, d));
  } else {
    vec2 cell = floor(gl_FragCoord.xy / s);
    float lum = picture((cell + 0.5) * s);  // one sample per chunky pixel
    float th;
    if (uPattern < 0.5) th = bayer8(cell) + 0.5 / 64.0;                                       // ordered
    else if (uPattern < 2.5) th = hash21(cell + fract(floor(uTime * 12.0) * 0.618) * 100.0);  // static, re-rolled 12 times a second
    else th = abs(fract((cell.x + cell.y) / 8.0) * 2.0 - 1.0);                                // engraving lines
    // Quantize: round to the nearest of uLevels shades, nudged by the threshold. Flat areas become patterns.
    float n = uLevels - 1.0;
    float q = clamp(floor(lum * n + th) / n, 0.0, 1.0);
    col = q < 0.5 ? mix(uInk, uMid, q * 2.0) : mix(uMid, uPaper, q * 2.0 - 1.0);
  }
  gl_FragColor = vec4(col, 1.0);
}`,
});

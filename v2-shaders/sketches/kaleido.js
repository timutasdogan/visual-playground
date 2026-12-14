// Direction 4 · space folding. Mirror the plane into pie slices, then tile and zoom inside them.
shaderSketch({
  id: 'kaleido',
  name: 'Kaleidoscope',
  tag: 'space folding',
  about: 'Space folding. The screen is cut into pie slices and every slice is mirrored onto the first, so whatever appears in one wedge repeats all the way around. Inside the wedge, space is tiled, zoomed and tiled again, and each layer adds a ring of neon lines. Move the pointer to slide the pattern under the mirrors.',
  params: {
    mirrors: { value: 6, min: 2, max: 16, step: 1, folder: 'Pattern' },
    layers: { value: 4, min: 1, max: 6, step: 1, label: 'Fractal layers', folder: 'Pattern' },
    zoom: { value: 1.5, min: 1, max: 3, step: 0.01, label: 'Layer zoom', folder: 'Pattern' },
    twist: { value: 0.4, min: 0, max: 2, step: 0.01, folder: 'Pattern' },
    speed: { value: 0.6, min: 0, max: 3, step: 0.01, folder: 'Pattern' },
    glow: { value: 1, min: 0.2, max: 3, step: 0.01, folder: 'Color' },
    colorA: { value: '#ff3cac', label: 'Color 1', folder: 'Color' },
    colorB: { value: '#ffd23f', label: 'Color 2', folder: 'Color' },
    colorC: { value: '#2b86c5', label: 'Color 3', folder: 'Color' },
  },
  frag: `
uniform float uMirrors, uLayers, uZoom, uTwist, uGlow;
uniform vec3 uColorA, uColorB, uColorC;

// Kaleidoscope fold: cut the plane into n pie slices and mirror every slice onto the first one.
vec2 fold(vec2 p, float n) {
  float seg = TAU / n;
  float a = mod(atan(p.y, p.x), seg);
  a = abs(a - 0.5 * seg);
  return vec2(cos(a), sin(a)) * length(p);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y * 2.0;
  uv = fold(rot(uTime * 0.05) * uv, uMirrors);
  uv += (uMouse.xy - 0.5) * 0.6;
  vec2 uv0 = uv;
  vec3 col = vec3(0.0);

  for (int i = 0; i < 6; i++) {
    if (float(i) >= uLayers) break;
    float fi = float(i);
    // Turn, zoom and tile: every tile repeats the whole picture at a smaller size.
    uv = fract(rot(uTwist * (0.2 * uTime + fi)) * uv * uZoom) - 0.5;
    float d = length(uv) * exp(-length(uv0));
    vec3 c = ramp3(uColorA, uColorB, uColorC, 0.5 * length(uv0) + 0.15 * fi + 0.1 * uTime);
    d = abs(sin(d * 8.0 + uTime) / 8.0);
    col += c * pow(0.01 * uGlow / max(d, 1e-4), 1.2);  // bright where d is near zero: thin glowing rings
  }

  col = 1.0 - exp(-col);
  gl_FragColor = vec4(col, 1.0);
}`,
});

// Direction 1 · noise. Fractal noise fed back into its own coordinates ("domain warping").
// The defaults are the settings from the first playground's GPU shader that started this version.
shaderSketch({
  id: 'nebula',
  name: 'Nebula',
  tag: 'domain warp',
  about: 'Layered noise (smooth randomness, coarse shapes with finer ones stacked on top) is fed back into its own coordinates twice, a trick called domain warping. Each pass smears the last one into marbled smoke. Move the pointer to drift the view.',
  params: {
    zoom: { value: 6.9, min: 0.3, max: 8, step: 0.05, folder: 'Pattern' },
    warp: { value: 3.3, min: 0, max: 8, step: 0.05, label: 'Domain warp', folder: 'Pattern' },
    octaves: { value: 3, min: 1, max: 8, step: 1, label: 'Detail layers', folder: 'Pattern' },
    speed: { value: 0.83, min: 0, max: 3, step: 0.01, folder: 'Pattern' },
    contrast: { value: 0.75, min: 0.5, max: 5, step: 0.05, folder: 'Color' },
    colorA: { value: '#47f160', label: 'Shadow', folder: 'Color' },
    colorB: { value: '#8548f4', label: 'Main', folder: 'Color' },
    colorC: { value: '#c42fe7', label: 'Accent', folder: 'Color' },
    bands: { value: false, label: 'Contour lines', folder: 'Color' },
    grain: { value: 0.055, min: 0, max: 0.25, step: 0.005, label: 'Film grain', folder: 'Color' },
  },
  frag: `
uniform float uZoom, uWarp, uOctaves, uContrast, uBands, uGrain;
uniform vec3 uColorA, uColorB, uColorC;

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y * uZoom + (uMouse.xy - 0.5) * 0.8;
  float t = uTime;

  // Domain warping: feed noise into the coordinates of more noise.
  vec2 q = vec2(fbm(uv + 0.05 * t, uOctaves), fbm(uv + vec2(5.2, 1.3) - 0.04 * t, uOctaves));
  vec2 r = vec2(fbm(uv + uWarp * q + vec2(1.7, 9.2) + 0.12 * t, uOctaves),
                fbm(uv + uWarp * q + vec2(8.3, 2.8) - 0.10 * t, uOctaves));
  float f = fbm(uv + uWarp * r, uOctaves);

  float k = clamp((f - 0.5) * uContrast + 0.5, 0.0, 1.0);
  vec3 col = mix(uColorA, uColorB, smoothstep(0.1, 0.75, k));
  col = mix(col, uColorC, smoothstep(0.45, 0.8, r.x) * 0.85);
  col *= 0.55 + 0.9 * k;

  float band = abs(fract(f * 18.0) - 0.5);
  col *= mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 0.1, band), uBands);

  vec2 v = gl_FragCoord.xy / uRes - 0.5;
  col *= 1.0 - 0.6 * dot(v, v);
  col += (hash21(gl_FragCoord.xy + fract(uTime * 7.13) * 500.0) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}`,
});

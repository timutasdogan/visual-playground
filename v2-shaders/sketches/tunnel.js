// Direction 6 · coordinate remapping. Polar coordinates turn a flat pattern into an endless tube.
shaderSketch({
  id: 'tunnel',
  name: 'Warp tunnel',
  tag: 'polar remap',
  about: 'Polar remap. Each pixel\'s angle around the center becomes a position across the tunnel wall, and 1 divided by its distance from the center becomes depth. A flat, tiling pattern wraps into an endless tube, and adding time to depth flies you down it. Move the pointer to steer.',
  params: {
    style: { value: 'Neon grid', options: ['Neon grid', 'Checker', 'Smoke'], folder: 'Tunnel' },
    round: { value: false, label: 'Round', folder: 'Tunnel' },
    sides: { value: 6, min: 3, max: 12, step: 1, folder: 'Tunnel' },
    segments: { value: 12, min: 1, max: 32, step: 1, label: 'Wall segments', folder: 'Tunnel' },
    twist: { value: 0.5, min: -3, max: 3, step: 0.01, folder: 'Tunnel' },
    speed: { value: 1, min: -3, max: 4, step: 0.01, folder: 'Tunnel' },
    fog: { value: 1, min: 0, max: 3, step: 0.01, folder: 'Color' },
    colorA: { value: '#0a0418', label: 'Walls', dark: true, folder: 'Color' },
    colorB: { value: '#ff2bd6', label: 'Lines', folder: 'Color' },
    colorC: { value: '#22e4ff', label: 'Rings', folder: 'Color' },
  },
  frag: `
uniform float uStyle, uRound, uSides, uSegments, uTwist, uFog;
uniform vec3 uColorA, uColorB, uColorC;

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  p -= (uMouse.xy - 0.5) * 0.5;                            // the vanishing point follows the pointer
  p += 0.06 * vec2(sin(uTime * 0.5), cos(uTime * 0.37));   // and sways a little on its own
  float a = atan(p.y, p.x);
  float r = length(p);
  if (uRound < 0.5) {
    float seg = TAU / uSides;
    r *= cos(mod(a, seg) - 0.5 * seg);  // distance to the nearest flat wall of an n-sided tunnel
  }

  // Polar remap: angle runs around the wall, 1/r runs down the tunnel. Small r means far away.
  float depth = 0.25 / max(r, 1e-4);
  vec2 t = vec2(a / TAU * uSegments + depth * uTwist * 0.25, depth + uTime);

  vec3 col;
  if (uStyle < 0.5) {
    // Neon grid: lines along the tunnel, rings around it, and bright pulses racing toward you.
    vec2 g = 0.5 - abs(fract(t) - 0.5);  // distance to the nearest grid line, per axis
    vec2 line = smoothstep(0.06, 0.0, g) + 0.3 * exp(-12.0 * g);
    float pulse = pow(0.5 + 0.5 * sin((depth + 1.5 * uTime) * 0.8), 6.0);
    col = uColorA * 0.6 + uColorB * line.x + uColorC * line.y * (0.4 + 1.6 * pulse);
  } else if (uStyle < 1.5) {
    // Checker: the classic demo-scene tunnel.
    float ch = mod(floor(t.x) + floor(t.y * 2.0), 2.0);
    col = mix(uColorA, uColorB, ch);
    col = mix(col, uColorC, 0.6 * pow(0.5 + 0.5 * sin((depth + 1.5 * uTime) * 0.8), 6.0));
  } else {
    // Smoke: 3D noise sampled on a ring (cos, sin of the angle), so the wall has no seam.
    float ang = a + depth * uTwist * 0.5;
    float f = fbm3(vec3(1.3 * cos(ang), 1.3 * sin(ang), 0.5 * (depth + uTime)), 5.0);
    col = mix(uColorA, uColorB, smoothstep(0.3, 0.7, f));
    col = mix(col, uColorC, smoothstep(0.62, 0.8, f));
  }

  // Fog: the far end fades to black, which also hides lines packed tighter than a pixel.
  col *= exp(-depth * uFog * 0.35);
  gl_FragColor = vec4(col, 1.0);
}`,
});

// Direction 8 · per-tile randomness. Truchet tiles: one tile design, turned at random, still joins up.
shaderSketch({
  id: 'truchet',
  name: 'Truchet tiles',
  tag: 'random tiling',
  about: 'Truchet tiles. Every square holds the same two quarter circles, turned one of two ways at random. Because each arc ends at the middle of an edge, the random choices still join into long unbroken paths. Each tile flips on its own clock, using a random number made from its grid position. Move the pointer to swell the lines under it.',
  ease: 6,
  params: {
    style: { value: 'Tubes', options: ['Arcs', 'Maze', 'Tubes'], folder: 'Pattern' },
    tiles: { value: 9, min: 2, max: 40, step: 0.5, label: 'Tile count', folder: 'Pattern' },
    width: { value: 0.45, min: 0.05, max: 1, step: 0.01, label: 'Line width', folder: 'Pattern' },
    flip: { value: 0.25, min: 0, max: 2, step: 0.01, label: 'Flip rate', folder: 'Motion' },
    speed: { value: 1, min: 0, max: 3, step: 0.01, folder: 'Motion' },
    lens: { value: 1.2, min: 0, max: 3, step: 0.01, label: 'Pointer lens', folder: 'Motion' },
    colorA: { value: '#14213d', label: 'Background', dark: true, folder: 'Color' },
    colorB: { value: '#fca311', label: 'Lines', folder: 'Color' },
    colorC: { value: '#ff4d6d', label: 'Pulses', folder: 'Color' },
  },
  frag: `
uniform float uStyle, uTiles, uWidth, uFlip, uLens;
uniform vec3 uColorA, uColorB, uColorC;

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec2 m = (uMouse.xy - 0.5) * uRes / uRes.y;
  float lens = uLens * uMouse.z * exp(-10.0 * dot(uv - m, uv - m));
  vec2 q = uv * uTiles + vec2(0.31, 0.17) * uTime;  // drift across the grid
  vec2 id = floor(q), gv = fract(q) - 0.5;
  float h = hash21(id);

  // Each tile turns a quarter now and then, on its own clock. A quarter turn swaps its arc layout.
  float clock = uTime * uFlip * (0.4 + 0.6 * h) + floor(h * 7.0);
  float turn = floor(clock) + smoothstep(0.8, 1.0, fract(clock)) + step(0.5, hash21(id + 5.3));
  gv = rot(turn * PI * 0.5) * gv;

  float d, along;
  if (uStyle > 0.5 && uStyle < 1.5) {
    // Maze: one diagonal per tile, the "10 PRINT" pattern from 1980s home computers.
    d = abs(gv.x + gv.y) * 0.7071;
    along = (gv.x - gv.y) * 1.1107;
  } else {
    // Arcs: quarter circles around two opposite corners. Pick the nearer corner's arc.
    vec2 c = gv - sign(gv.x + gv.y + 1e-5) * 0.5;
    d = abs(length(c) - 0.5);
    along = atan(c.x, c.y);
  }

  // Pulses travel along the paths. Flipping direction on alternate tiles keeps them flowing one way.
  float checker = mod(id.x + id.y, 2.0) * 2.0 - 1.0;
  float flow = 0.5 + 0.5 * sin(checker * along * 8.0 - uTime * 4.0);
  float hw = 0.25 * uWidth * (1.0 + 1.5 * lens);
  float px = uTiles / uRes.y;  // one screen pixel, measured in tiles
  float stroke = smoothstep(hw + px, hw - px, d);

  vec3 bg = uColorA * (0.85 + 0.3 * hash21(id + 1.7));
  vec3 line = mix(uColorB, uColorC, smoothstep(0.55, 0.95, flow));
  if (uStyle > 1.5) {
    // Tubes: shade each stroke like a round pipe, and darken the background beside it.
    float k = clamp(d / hw, 0.0, 1.0);
    float shade = sqrt(1.0 - k * k);
    line = line * (0.2 + 0.9 * shade) + vec3(0.35) * pow(shade, 16.0);
    bg *= 1.0 - 0.55 * smoothstep(hw * 2.2, hw * 0.8, d);
  }
  vec3 col = mix(bg, line, stroke);

  vec2 v = gl_FragCoord.xy / uRes - 0.5;
  col *= 1.0 - 0.4 * dot(v, v);
  gl_FragColor = vec4(col, 1.0);
}`,
});

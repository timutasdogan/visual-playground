// Direction 3 · cellular noise. Voronoi cells: every pixel belongs to its nearest seed point.
shaderSketch({
  id: 'glass',
  name: 'Stained glass',
  tag: 'Voronoi cells',
  about: 'Voronoi cells. Scatter one seed point per grid square, then give every pixel to its nearest seed. The shader also measures how far each pixel is from its cell border, which draws the lead lines, membranes or glowing cracks. Move the pointer to move the light.',
  ease: 6,
  params: {
    mode: { value: 'Glass', options: ['Glass', 'Cells', 'Lava'], label: 'Material', folder: 'Pattern' },
    cells: { value: 6, min: 2, max: 30, step: 0.5, label: 'Cell density', folder: 'Pattern' },
    jitter: { value: 0.9, min: 0, max: 1, step: 0.01, label: 'Irregularity', folder: 'Pattern' },
    edge: { value: 0.35, min: 0.05, max: 1, step: 0.01, label: 'Edge width', folder: 'Pattern' },
    speed: { value: 0.3, min: 0, max: 2, step: 0.01, folder: 'Pattern' },
    glow: { value: 1, min: 0, max: 2.5, step: 0.01, label: 'Light', folder: 'Color' },
    colorA: { value: '#d7263d', label: 'Color 1', folder: 'Color' },
    colorB: { value: '#f9a03f', label: 'Color 2', folder: 'Color' },
    colorC: { value: '#1b6ff2', label: 'Color 3', folder: 'Color' },
    lead: { value: '#16130f', label: 'Edges', dark: true, folder: 'Color' },
  },
  frag: `
uniform float uMode, uCells, uJitter, uEdge, uGlow;
uniform vec3 uColorA, uColorB, uColorC, uLead;

// Where a grid square's seed point sits right now. Each one wanders on its own small orbit.
vec2 seedPoint(vec2 cell) {
  vec2 h = hash22(cell);
  return 0.5 + 0.5 * uJitter * sin(TAU * h + uTime * (0.4 + 0.6 * h.yx));
}

// Returns the distance to the cell border (x) and to the cell's seed (y), and writes the cell id.
// Pass 1 finds the nearest seed; pass 2 measures the gap to the border with each neighbouring cell.
vec2 voronoi(vec2 x, out vec2 cell) {
  vec2 n = floor(x), f = fract(x), mg = vec2(0.0), mr = vec2(0.0);
  float md = 8.0;
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 r = g + seedPoint(n + g) - f;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  float toSeed = sqrt(md);
  md = 8.0;
  for (int j = -2; j <= 2; j++)
  for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(float(i), float(j));
    vec2 r = g + seedPoint(n + g) - f;
    if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  cell = n + mg;
  return vec2(md, toSeed);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec2 m = (uMouse.xy - 0.5) * uRes / uRes.y;  // the pointer, in the same units as uv
  vec2 cell;
  vec2 v = voronoi(uv * uCells, cell);
  float edge = v.x, toSeed = v.y;
  float px = uCells / uRes.y;  // one screen pixel, measured in cells
  float lead = uEdge * 0.12;
  float h = hash21(cell);
  float light = exp(-2.5 * length(uv - m));
  vec3 col;

  if (uMode < 0.5) {
    // Glass: each pane takes one of three colors, with ripples like hand-blown glass,
    // lit from behind by a lamp that follows the pointer.
    vec3 pane = h < 0.333 ? uColorA : h < 0.667 ? uColorB : uColorC;
    pane *= 0.7 + 0.6 * hash21(cell + 3.1);
    pane *= 0.75 + 0.5 * noise(uv * 24.0 + h * 40.0);
    pane *= 0.6 + 0.4 * smoothstep(0.0, 0.3, edge);
    vec3 came = uLead * (0.6 + 1.2 * smoothstep(lead, 0.0, edge));
    col = mix(came, pane * (0.35 + 1.3 * uGlow * light), smoothstep(lead - px, lead + px, edge));
  } else if (uMode < 1.5) {
    // Cells: soft membranes and a nucleus, like tissue under a microscope.
    vec3 body = ramp3(uColorA, uColorB, uColorC, h);
    float membrane = exp(-2.0 * edge / max(lead, 0.01));
    float nucleus = smoothstep(0.16 + px, 0.16 - px, toSeed);
    col = body * (0.15 + 0.35 * smoothstep(0.0, 0.4, edge) + uGlow * membrane);
    col = mix(col, body * 1.4 + 0.15, nucleus * 0.9);
    col *= 0.6 + 0.8 * light;
  } else {
    // Lava: dark cooled crust, cracked, with molten light pulsing up through the cracks.
    float heat = 0.5 + 0.5 * sin(uTime * 2.0 + h * TAU);
    float crack = exp(-1.5 * edge / max(lead, 0.01)) * (0.5 + 0.8 * heat) * uGlow * (0.6 + 1.2 * light);
    vec3 rock = uLead * (0.6 + 0.8 * noise(uv * 40.0));
    col = rock + mix(uColorA, uColorB, clamp(crack, 0.0, 1.0)) * crack + vec3(0.5) * pow(crack, 4.0);
  }

  vec2 vig = gl_FragCoord.xy / uRes - 0.5;
  col *= 1.0 - 0.5 * dot(vig, vig);
  gl_FragColor = vec4(col, 1.0);
}`,
});

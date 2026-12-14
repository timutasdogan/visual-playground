// Direction 9 · volume rendering. Light gathered through stacked slices of a glowing curtain.
shaderSketch({
  id: 'aurora',
  name: 'Aurora',
  tag: 'volumetric light',
  about: 'Volume rendering on a budget. The ray from each pixel passes through 40 stacked slices of sky, and every slice reads the same wavy curtain pattern, so the glow piles up into tall vertical rays: green at the base, violet on top, mirrored in a lake. Move the pointer to look around.',
  params: {
    intensity: { value: 1.2, min: 0, max: 3, step: 0.01, folder: 'Aurora' },
    height: { value: 2.5, min: 0.5, max: 6, step: 0.05, label: 'Curtain height', folder: 'Aurora' },
    speed: { value: 1, min: 0, max: 4, step: 0.01, folder: 'Aurora' },
    colorB: { value: '#2bff88', label: 'Lower glow', folder: 'Aurora' },
    colorC: { value: '#a14bff', label: 'Upper glow', folder: 'Aurora' },
    colorA: { value: '#0b1a3a', label: 'Night sky', dark: true, folder: 'Scene' },
    stars: { value: 1, min: 0, max: 2, step: 0.01, folder: 'Scene' },
    water: { value: true, label: 'Lake', folder: 'Scene' },
    mountains: { value: true, folder: 'Scene' },
    layers: { value: 40, min: 8, max: 64, step: 1, label: 'Volume slices', fixed: true, folder: 'Performance' },
  },
  frag: `
uniform float uIntensity, uHeight, uStars, uWater, uMountains, uLayers;
uniform vec3 uColorA, uColorB, uColorC;

// Seen from below, aurora curtains trace wavy lines across the sky. Brightness at point p of that map.
float curtain(vec2 p) {
  float w = fbm(p * 0.25 + vec2(0.02 * uTime, 0.0), 2.0);
  float y = p.y - 5.0 + 4.0 * (w - 0.5) + 0.8 * sin(p.x * 0.3 + 0.2 * uTime);
  float sheet = exp(-1.5 * y * y) + 0.6 * exp(-2.0 * (y - 3.5) * (y - 3.5));
  float rays = 0.35 + 0.65 * noise(vec2(p.x * 2.5 + 6.0 * w, 0.5 * uTime));
  return sheet * rays;
}

// Adds up the glow from every slice the ray crosses. Each slice reads the same curtain map,
// so a curtain's bright line repeats at every height and stacks into a tall streak.
vec3 aurora(vec3 rd) {
  if (rd.y < 0.01) return vec3(0.0);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 64; i++) {
    if (float(i) >= uLayers) break;
    float f = float(i) / uLayers;  // 0 at the curtain's lower edge, 1 at its top
    vec2 p = rd.xz * ((1.0 + f * uHeight) / rd.y);
    acc += mix(uColorB, uColorC, smoothstep(0.15, 0.85, f)) * curtain(p) * exp(-3.0 * f);
  }
  return acc * uIntensity * 6.0 / uLayers * smoothstep(0.0, 0.12, rd.y);
}

float stars(vec3 rd) {
  vec2 s = vec2(atan(rd.x, rd.z), rd.y) * 140.0;
  vec2 id = floor(s);
  float h = hash21(id);
  float twinkle = 0.6 + 0.4 * sin(uTime * 3.0 + h * 60.0);
  float dot1 = smoothstep(0.25, 0.0, length(fract(s) - 0.5 - 0.25 * (hash22(id) - 0.5)));
  return step(1.0 - 0.015 * uStars, h) * dot1 * twinkle;
}

vec3 sky(vec3 rd) {
  vec3 col = mix(uColorA * 1.8, uColorA * 0.35, smoothstep(0.0, 0.5, rd.y));
  col += vec3(0.9, 0.95, 1.0) * stars(rd) * smoothstep(0.02, 0.2, rd.y);
  col += aurora(rd);
  if (uMountains > 0.5) {
    float top = 0.12 * pow(fbm(vec2(atan(rd.x, rd.z) * 2.0 + 10.0, 1.0), 5.0), 2.0);
    col = mix(col, uColorA * 0.15, smoothstep(top + 0.002, top - 0.002, rd.y));
  }
  return col;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 rd = normalize(vec3(uv, 1.2));
  rd.yz = rot(-0.2) * rd.yz;                     // tilt the camera up a little
  rd.xz = rot((uMouse.x - 0.5) * 1.5) * rd.xz;   // look left and right with the pointer

  vec3 col;
  if (rd.y >= 0.0) {
    col = sky(rd);
  } else if (uWater > 0.5) {
    // A calm lake: look up the mirrored direction, wobbled by small ripples.
    vec2 wp = rd.xz / -rd.y;  // where this ray meets the water
    float ripple = noise(wp * vec2(1.5, 6.0) + vec2(0.0, 0.6 * uTime)) - 0.5;
    vec3 rr = normalize(vec3(rd.x + 0.015 * ripple, max(-rd.y + 0.01 * ripple, 0.0005), rd.z));
    col = sky(rr) * mix(0.25, 0.65, smoothstep(-0.25, 0.0, rd.y));
  } else {
    col = uColorA * 0.12;
  }

  col = 1.0 - exp(-1.5 * col);
  col += (hash21(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * 0.015;  // a little noise hides color banding
  gl_FragColor = vec4(col, 1.0);
}`,
});

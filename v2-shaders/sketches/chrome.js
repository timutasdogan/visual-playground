// Direction 2 · raymarching. A 3D scene with no triangles: each pixel shoots a ray and hops along
// it by the distance to the nearest surface, which a signed distance function reports.
shaderSketch({
  id: 'chrome',
  name: 'Liquid chrome',
  tag: 'raymarching',
  about: 'A 3D scene with no 3D models. Each pixel casts a ray and hops along it by the distance to the nearest surface (raymarching), which a short formula per blob reports. A smooth minimum melts the blobs into each other like mercury, and the chrome shows nothing but a reflected, made-up photo studio. Move the pointer to orbit.',
  params: {
    blobs: { value: 6, min: 1, max: 8, step: 1, folder: 'Shape' },
    size: { value: 0.6, min: 0.2, max: 1.2, step: 0.01, label: 'Blob size', folder: 'Shape' },
    blend: { value: 0.7, min: 0.01, max: 1.5, step: 0.01, label: 'Melt', folder: 'Shape' },
    speed: { value: 0.6, min: 0, max: 3, step: 0.01, folder: 'Shape' },
    metal: { value: 1, min: 0, max: 1, step: 0.01, label: 'Chrome', folder: 'Surface' },
    film: { value: 0.35, min: 0, max: 1, step: 0.01, label: 'Oil-film rainbow', folder: 'Surface' },
    colorA: { value: '#2b3a5c', label: 'Studio', folder: 'Surface' },
    colorB: { value: '#ff8a3d', label: 'Strip lights', folder: 'Surface' },
    colorC: { value: '#58c8ff', label: 'Key light', folder: 'Surface' },
  },
  frag: `
uniform float uBlobs, uSize, uBlend, uMetal, uFilm;
uniform vec3 uColorA, uColorB, uColorC;

vec3 C[8];   // blob centers, worked out once per pixel in main()
float R[8];  // blob radii

// Smooth minimum: like min(a, b), but rounds off the crease where two shapes meet, over width k.
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// Signed distance: how far p is from the nearest blob surface (negative inside).
float map(vec3 p) {
  float d = 1e5;
  for (int i = 0; i < 8; i++) {
    if (float(i) >= uBlobs) break;
    d = smin(d, length(p - C[i]) - R[i], uBlend);
  }
  return d;
}

// The surface's facing direction: which way the distance grows fastest.
vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.001, -0.001);
  return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) +
                   e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}

// A made-up photo studio, seen in direction d. Chrome has no color of its own: it only shows this.
vec3 studio(vec3 d) {
  vec3 walls = mix(uColorA * 1.1, uColorA * 2.4, smoothstep(0.0, 0.9, d.y));
  vec3 ground = uColorA * 0.25 * (1.0 + d.y);
  vec3 col = mix(ground, walls, smoothstep(-0.02, 0.02, d.y));
  float az = atan(d.x, d.z);
  col += uColorB * 2.0 * smoothstep(0.9, 1.0, cos(az * 3.0 + uTime * 0.1)) * smoothstep(-0.05, 0.3, d.y);
  col += vec3(1.5) * smoothstep(0.8, 0.95, d.y);
  col += uColorC * 3.0 * pow(max(dot(d, normalize(vec3(-0.7, 0.35, 0.6))), 0.0), 20.0);
  return col;
}

void main() {
  for (int i = 0; i < 8; i++) {
    float f = float(i);
    C[i] = vec3(1.5 * sin(uTime * (0.31 + 0.07 * f) + f * 1.7),
                0.9 * sin(uTime * (0.43 + 0.05 * f) + f * 2.9),
                0.9 * cos(uTime * (0.37 + 0.06 * f) + f * 4.3));
    R[i] = uSize * (0.7 + 0.5 * hash21(vec2(f, 7.0)));
  }

  // Camera on a sphere around the blobs, steered by the pointer.
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float yaw = (uMouse.x - 0.5) * 3.0 + uTime * 0.05, pitch = (uMouse.y - 0.5) * 1.2;
  vec3 ro = 5.5 * vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
  vec3 fw = normalize(-ro), rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0))), up = cross(rt, fw);
  vec3 rd = normalize(uv.x * rt + uv.y * up + 1.5 * fw);

  // Raymarching: hop along the ray by the distance to the nearest surface until we touch one.
  float t = 0.0, d = 1.0;
  for (int i = 0; i < 100; i++) {
    d = map(ro + rd * t);
    if (d < 0.001 || t > 14.0) break;
    t += d;
  }

  vec3 col = studio(rd) * 0.4;
  if (d < 0.01) {
    vec3 p = ro + rd * t, n = calcNormal(p), r = reflect(rd, n);
    float ndv = clamp(dot(n, -rd), 0.0, 1.0);
    float fres = pow(1.0 - ndv, 5.0);  // Fresnel: every surface turns mirror-like at grazing angles
    // Thin-film interference: the rainbow on a soap bubble, shifting with the viewing angle.
    vec3 film = 0.5 + 0.5 * cos(TAU * (vec3(0.0, 0.33, 0.67) + 1.6 * ndv + 0.05 * uTime));
    vec3 tint = mix(vec3(1.0), film, uFilm);
    vec3 chrome = studio(r) * mix(tint * 0.85, vec3(1.0), fres);
    float dif = clamp(dot(n, normalize(vec3(-0.5, 0.8, 0.4))), 0.0, 1.0);
    vec3 plastic = tint * (uColorC * 0.15 + 0.75 * dif) + studio(r) * (0.04 + 0.6 * fres);
    col = mix(plastic, chrome, uMetal);
  }

  vec2 v = gl_FragCoord.xy / uRes - 0.5;
  col *= 1.0 - 0.5 * dot(v, v);
  col = 1.0 - exp(-1.3 * col);  // tone mapping: bright lights roll off instead of clipping
  gl_FragColor = vec4(col, 1.0);
}`,
});

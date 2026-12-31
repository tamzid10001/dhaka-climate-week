import * as THREE from 'three'
import { cities, stops, venues } from './route.js'
import { landmarks } from './landmarks.js'

const { degToRad, lerp } = THREE.MathUtils
const spherePoint = ([lon, lat], r = 1) => new THREE.Vector3().setFromSphericalCoords(r, degToRad(90 - lat), degToRad(90 + lon))
const altitude = 4.2

// The first three values are bearing, elevation and framing. A venue also has a ground target.
export function shot(atlas, index, phase) {
  const stop = stops[index]
  const drift = phase - 0.5
  if (!stop.day) {
    const [lon, lat, size] = stop.view
    return [lon + drift * 11, lat + drift * 3, size + drift * 0.045]
  }
  const height = venues[stop.key].height
  const [x, z] = atlas.sites[stop.key]
  return [stop.angle + drift * 34, 30 - drift * 9, 4.9 + height * 0.7 - drift * 0.6, x, z, height * 0.52]
}

export function flight(from, to, progress) {
  if (progress >= 1) return to
  const u = progress * progress * (3 - 2 * progress)
  const arc = 4 * u * (1 - u)
  const view = to.map((value, i) => lerp(from[i], value, u))
  if (to.length === 3) {
    const distance = Math.min(1, Math.abs(to[0] - from[0]) / 55)
    view[1] += arc * 9 * distance
    view[2] -= arc * Math.max(0, view[2] - 0.385) * distance
  } else {
    const distance = Math.hypot(from[3] - to[3], from[4] - to[4])
    view[1] += arc * Math.min(distance * 6, 31)
    view[2] += arc * distance * 1.33
  }
  return view
}

const surfaceVertex = `
  varying vec2 tex;
  varying vec3 normalView;
  varying vec3 eye;
  void main() {
    tex = uv;
    normalView = normalMatrix * normal;
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    eye = -p.xyz;
    gl_Position = projectionMatrix * p;
  }`

const earthFragment = `
  uniform sampler2D atlas;
  varying vec2 tex;
  varying vec3 normalView;
  varying vec3 eye;
  void main() {
    vec3 surface = texture2D(atlas, tex).rgb;
    vec3 n = normalize(normalView);
    float sun = dot(n, normalize(vec3(-0.75, 0.58, 0.42)));
    float day = smoothstep(-0.5, 0.85, sun);
    float city = smoothstep(0.035, 0.41, surface.r - surface.b);
    float edge = 1.0 - clamp(dot(n, normalize(eye)), 0.0, 1.0);
    vec3 light = surface * mix(vec3(0.15,0.26,0.31),vec3(1.16,1.23,1.18),day);
    light += vec3(0.03, 0.085, 0.09) * max(0.0, sun);
    light += vec3(0.94, 0.56, 0.18) * city * (1.0 - day * 0.6);
    light += vec3(0.34, 0.83, 0.87) * pow(edge, 3.9) * (0.27 + 0.73 * day);
    gl_FragColor = vec4(light, 1.0);
  }`

const horizonFragment = `
  varying vec3 normalView;
  varying vec3 eye;
  void main() {
    vec3 n = normalize(normalView);
    float edge = abs(dot(n, normalize(eye)));
    float day = smoothstep(-0.6, 0.82, dot(n, vec3(-0.75, 0.58, 0.42)));
    float light = pow(min(1.0, edge / 0.37), 6.0) * (0.17 + day * 0.6);
    gl_FragColor = vec4(0.16, 0.66, 0.76, light);
  }`

function route(scene, curve, width, step) {
  const material = new THREE.ShaderMaterial({
    uniforms: { reach: { value: 0 }, head: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: surfaceVertex,
    fragmentShader: `
      varying vec2 tex;
      uniform float reach;
      uniform float head;
      void main() {
        float dotLight = 1.0 - smoothstep(0.0, 0.075, abs(tex.x - head));
        float visited = 1.0 - step(reach, tex.x);
        vec3 color = mix(vec3(0.93,0.96,0.83),vec3(1.0,0.58,0.21),visited);
        float opacity = mix(0.5 * step(0.35,fract(tex.x * 31.0)),1.0,visited);
        gl_FragColor = vec4(mix(color,vec3(1.0,0.98,0.81),dotLight),max(dotLight,opacity));
      }`,
  })
  const line = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, width, 6, false), material)
  scene.add(line)
  return { curve, step, line }
}

function tracer(scene, radius) {
  const point = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff4c1 }))
  scene.add(point)
  return point
}

function moveAlong(lines, point, index, progress, time) {
  point.visible = false
  for (const { curve, line, step } of lines) {
    const { reach, head } = line.material.uniforms
    reach.value = step === index ? progress : Number(step < index)
    if (step === (index || 1)) {
      head.value = progress < 1 ? progress : (time / 4.5) % 1
      point.visible = true
      curve.getPointAt(head.value, point.position)
    } else head.value = -1
  }
}

export function globe(atlas, texture) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 9)
  const surface = new THREE.ShaderMaterial({
    uniforms: { atlas: { value: texture } }, vertexShader: surfaceVertex, fragmentShader: earthFragment,
  })
  const horizon = new THREE.ShaderMaterial({
    vertexShader: surfaceVertex, fragmentShader: horizonFragment,
    side: THREE.BackSide, transparent: true, depthWrite: false,
  })
  const sphere = new THREE.SphereGeometry(1, 160, 96)
  const air = new THREE.Mesh(sphere, horizon)
  air.scale.setScalar(1.07)
  air.renderOrder = -1
  scene.add(new THREE.Mesh(sphere, surface), air)
  const pins = cities.map(({ key, name }) => ({ key, name, anchor: spherePoint(atlas.cities[key]) }))
  const lines = atlas.routes.map((leg, i) => {
    // Geodesics come from the WGS84 atlas; only the height of the arc is stylised.
    const lift = Math.min(0.24, 0.04 + pins[i].anchor.distanceTo(pins[i + 1].anchor) * 0.16)
    const points = leg.map((ll, k) => spherePoint(ll, 1.004 + Math.sin(Math.PI * k / (leg.length - 1)) * lift))
    return route(scene, new THREE.CatmullRomCurve3(points), 0.0036, i + 1)
  })
  const point = tracer(scene, 0.0115)

  function frame(view, index, progress, time, aspect) {
    camera.aspect = aspect
    camera.zoom = 2 * view[2] * Math.min(1, aspect) * Math.tan(degToRad(camera.fov / 2)) * Math.sqrt(altitude ** 2 - 1)
    camera.position.copy(spherePoint(view, altitude))
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for (const pin of pins) pin.hidden = camera.position.dot(pin.anchor) < 1.02
    moveAlong(lines, point, index, progress, time)
  }
  return { scene, camera, pins, frame }
}

export function dhaka(atlas, texture) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(31, 1, 0.05, 65)
  scene.fog = new THREE.Fog(0x06191d, 7, 19)
  texture.colorSpace = THREE.SRGBColorSpace
  const map = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ map: texture }))
  map.rotation.x = -Math.PI / 2
  const sun = new THREE.DirectionalLight(0xffeed2, 2.55)
  sun.position.set(-5, 10, 6)
  scene.add(map, landmarks(atlas.sites), sun, new THREE.HemisphereLight(0xf0ffff, 0x99baba, 1.85))
  const pins = Object.entries(venues).map(([key, venue]) => {
    const [x, z] = atlas.sites[key]
    return { key, name: venue.area, anchor: new THREE.Vector3(x, venue.height + 0.08, z) }
  })
  const lines = []
  let prev
  for (let i = cities.length; i < stops.length; i++) {
    const [x, z] = atlas.sites[stops[i].key]
    const p = new THREE.Vector3(x, 0.065, z)
    if (prev && !prev.equals(p)) {
      const middle = prev.clone().lerp(p, 0.5)
      middle.y += prev.distanceTo(p) * 0.095
      // Reuse the same corridor when we return to Gulshan after the airport events.
      const segment = route(scene, new THREE.QuadraticBezierCurve3(prev, middle, p), 0.018, i)
      const outbound = lines.find(({ curve }) => curve.v0.equals(p) && curve.v2.equals(prev))
      if (outbound) {
        outbound.until = i
        segment.start = i
      }
      lines.push(segment)
    }
    prev = p
  }
  const point = tracer(scene, 0.048)
  const ring = new THREE.Mesh(new THREE.RingGeometry(1, 1.024, 100), new THREE.MeshBasicMaterial({ color: 0xffac54 }))
  ring.rotation.x = -Math.PI / 2
  scene.add(ring)

  function frame(view, index, progress, time, aspect) {
    const [angle, elevation, distance, x, z, y] = view
    const range = distance / Math.min(1, aspect * 1.1)
    camera.aspect = aspect
    camera.position.setFromSphericalCoords(range, degToRad(90 - elevation), degToRad(angle))
    camera.position.add(new THREE.Vector3(x, y, z))
    camera.lookAt(x, y, z)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    scene.fog.near = range + 0.3
    scene.fog.far = range + 11
    const [east, south] = atlas.sites[stops[index].key]
    ring.position.set(east, 0.026, south)
    ring.scale.setScalar(stops[index].key === 'gulshan' ? 0.94 : 1.22)
    for (const { line, start = 0, until = Infinity } of lines) line.visible = index >= start && index < until
    moveAlong(lines, point, index, progress, time)
  }
  return { scene, camera, pins, frame }
}

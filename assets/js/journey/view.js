import * as THREE from 'three'
import { globe, dhaka, shot, flight } from './scenes.js'
import { stops } from './route.js'

const resource = path => new URL(`../../journey/${path}`, import.meta.url)
const { clamp } = THREE.MathUtils

export async function createView(container, onDrag, onLost) {
  const canvas = container.querySelector('canvas')
  const layer = container.querySelector('[data-pins]')
  const reset = container.querySelector('[data-recenter]')
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power' })
  if (!context) return null
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  const loader = new THREE.TextureLoader().setCrossOrigin('anonymous')
  const response = await fetch(resource('atlas.json'))
  if (!response.ok) throw new Error('Map unavailable')
  const atlas = await response.json()
  let world, city, current, index, view, origin, drag, manual, duration, elapsed, width, height
  const location = new THREE.Vector3()

  async function load(local) {
    const map = await loader.loadAsync(resource(local ? 'dhaka.webp' : 'earth.webp'))
    map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
    const model = local ? dhaka(atlas, map) : globe(atlas, map)
    for (const pin of model.pins) {
      const dot = document.createElement('span')
      dot.className = 'journey__pin'
      const name = document.createElement('span')
      name.textContent = pin.name
      dot.append(name)
      pin.dot = dot
    }
    return model
  }

  function prepare(local) {
    return local ? (city ??= load(true)) : (world ??= load(false))
  }

  async function focus(stop, speed) {
    const local = !!stops[stop].day
    index = stop
    manual = drag = null
    reset.hidden = true
    const model = await prepare(local)
    if (index !== stop) return
    duration = speed
    elapsed = 0
    if (current === model && view) {
      origin = view
    } else {
      origin = local ? [-50, 54, 20, -3, 1, 0.4] : [-37, 22, 0.39]
      layer.replaceChildren(...model.pins.map(pin => pin.dot))
    }
    current = model
    for (const pin of model.pins) pin.dot.classList.toggle('is-active', pin.key === stops[index].key)
  }

  function draw(phase, time, dt) {
    if (!current || !width || !height) return false
    const { scene, camera, pins } = current
    const local = !!stops[index].day
    elapsed += dt
    const progress = duration ? Math.min(elapsed / duration, 1) : 1
    view = manual ?? flight(origin, shot(atlas, index, phase), progress)
    current.frame(view, index, progress, time, width / height)
    renderer.render(scene, camera)
    const active = pins.find(pin => pin.key === stops[index].key)
    const anchor = active.anchor.clone().project(camera)
    for (const pin of pins) {
      const { dot } = pin
      location.copy(pin.anchor).project(camera)
      const x = (1 + location.x) * width / 2
      const y = (1 - location.y) * height / 2
      dot.hidden = pin.hidden || location.z > 1 || x < 10 || x > width - 10 || y < 6 || y > height - 10 || (local && pin !== active)
      if (dot.hidden) continue
      dot.style.transform = `translate3d(${x}px,${y}px,0)`
      const clear = Math.abs(anchor.x - location.x) * width / 2 > 138 || Math.abs(anchor.y - location.y) * height / 2 > 65
      const secondary = !local && clear && Math.abs(index - pins.indexOf(pin)) === 1
      dot.classList.toggle('has-label', (pin === active || secondary) && y > 53 && x > 62 && x < width - 62)
    }
    return progress < 1
  }

  function resize() {
    width = container.clientWidth
    height = container.clientHeight
    renderer.setPixelRatio(Math.min(1.65, devicePixelRatio || 1))
    renderer.setSize(width, height, false)
  }
  resize()
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('pointerdown', event => {
    if (!current || !view || !event.isPrimary || event.button !== 0) return
    canvas.setPointerCapture(event.pointerId)
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: view }
  })
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return
    const dx = (event.clientX - drag.x) / width
    const dy = (event.clientY - drag.y) / height
    if (Math.abs(dx) + Math.abs(dy) < 0.009 && !manual) return
    const local = !!stops[index].day
    manual = [...drag.start]
    manual[0] -= dx * 150
    manual[1] = clamp(manual[1] + dy * 95, local ? 20 : -79, local ? 68 : 79)
    reset.hidden = false
    duration = 0
    onDrag()
  })
  canvas.addEventListener('lostpointercapture', () => { drag = null })
  return { focus, draw, resize }
}

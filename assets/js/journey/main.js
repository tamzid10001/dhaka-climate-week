import { cities, venues, visits, stops } from './route.js'

const section = document.getElementById('journey')
const find = selector => section.querySelector(selector)
const film = document.getElementById('journey-film')
const video = film.querySelector('video')
const map = find('[data-map]')
const credits = find('.journey__credits')
const still = find('.journey__still')
const rail = find('[data-rail]')
const source = find('[data-source]')
const visitsList = find('[data-visits]')
const play = find('[data-play]')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const themes = Array.from(document.querySelectorAll('.program__theme'), el => el.textContent)
const days = themes.map((_, i) => stops.findIndex(stop => stop.day === i + 1))
const firstVenue = cities.length
const lastStop = stops.length - 1
let index = 0
let playing = !reduce.matches
let elapsed = 0
let time = 0
let visible = false
let lastFrame = 0
let animation = 0
let view = null
let loading = false
let flying = false
let done = false
let hasVisitedVenues = false
let changing = 0

function stopButton(label, target, short) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = label
  if (short) {
    const name = document.createElement('span')
    name.textContent = label
    const code = document.createElement('span')
    code.textContent = short
    code.className = 'journey__short'
    button.replaceChildren(name, code)
    button.setAttribute('aria-label', label)
  }
  button.dataset.index = target
  button.addEventListener('click', () => select(target))
  return button
}

const cityButtons = cities.map((stop, i) => stopButton(stop.name, i, ['NYC', 'SF'][i]))
const dayButtons = days.map((start, i) => stopButton(`Day ${i + 1}`, start))
const subStops = visits.map((stop, i) => {
  const label = stop.event || (stop.key === 'gulshan' ? 'Gulshan' : venues[stop.key].name)
  return stopButton(label, firstVenue + i)
})

function updateStops() {
  const stop = stops[index]
  const local = !!stop.day
  const buttons = local ? dayButtons : cityButtons
  const current = local ? stop.day - 1 : index
  if (!rail.contains(buttons[0])) rail.replaceChildren(...buttons)
  buttons.forEach((button, i) => {
    button.classList.toggle('is-past', i < current)
    if (i === current) button.setAttribute('aria-current', 'step')
    else button.removeAttribute('aria-current')
  })
  find('[data-mode="world"]').setAttribute('aria-pressed', String(!local))
  find('[data-mode="local"]').setAttribute('aria-pressed', String(local))
  find('[data-prev]').disabled = index === 0
  find('[data-next]').disabled = index === lastStop
  find('[data-world-credit]').hidden = local
  find('[data-city-credit]').hidden = !local
  section.classList.toggle('journey--local', local)
}

function updateStory() {
  const stop = stops[index]
  const { day } = stop
  const place = find('[data-place]')
  const heading = find('[data-stop]')
  const description = find('[data-description]')
  source.hidden = !!day
  visitsList.hidden = !day
  if (day) {
    place.textContent = `Day 0${day} · ${day + 16} January 2027`
    heading.textContent = venues[stop.key].name
    description.textContent = stop.event || themes[day - 1]
    if (day === 2) description.append(document.createElement('br'), 'Side events: ActionAid and BYLC')
    const options = subStops.filter(button => stops[button.dataset.index].day === day)
    if (options.length > 1) {
      if (!visitsList.contains(options[0])) visitsList.replaceChildren(...options)
      for (const button of options) button.setAttribute('aria-pressed', String(Number(button.dataset.index) === index))
    } else {
      const link = document.createElement('a')
      link.href = '#agenda'
      link.textContent = 'View programme ↓'
      visitsList.replaceChildren(link)
    }
  } else {
    place.textContent = stop.place
    heading.textContent = stop.name
    description.textContent = stop.story
    source.href = stop.source
    source.firstElementChild.textContent = stop.link
  }
  if (visible && !reduce.matches) {
    find('[data-story]').animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 450, easing: 'ease-out' })
  }
}

function updatePlayback() {
  play.setAttribute('aria-label', done ? 'Replay journey' : playing ? 'Pause journey' : 'Play journey')
  find('[data-play-icon]').toggleAttribute('hidden', playing || done)
  find('[data-pause-icon]').toggleAttribute('hidden', !playing)
  find('[data-repeat-icon]').toggleAttribute('hidden', !done)
  find('[data-story]').setAttribute('aria-live', playing ? 'off' : 'polite')
  section.classList.toggle('is-playing', playing)
}

function progress() {
  const { seconds, day } = stops[index]
  const phase = elapsed / seconds
  if (!day) return phase
  const start = days[day - 1]
  const count = (days[day] ?? stops.length) - start
  return (index - start + phase) / count
}

function requestFrame() {
  if (!animation && visible && !film.open && !document.hidden) animation = requestAnimationFrame(frame)
}

function frame(now) {
  animation = 0
  const delta = lastFrame ? Math.min(0.12, (now - lastFrame) / 1000) : 0
  lastFrame = now
  if (loading) return
  if (playing) {
    elapsed += delta
    time += delta
    if (elapsed >= stops[index].seconds) {
      if (index !== lastStop) return select(index + 1, true)
      elapsed = stops[index].seconds
      done = true
      playing = false
      updatePlayback()
    }
  }
  if (view) {
    const phase = reduce.matches ? 0.5 : elapsed / stops[index].seconds
    flying = view.draw(phase, time, flying ? delta : 0) && flying
  }
  rail.style.setProperty('--played', progress())
  if (playing || flying) requestFrame()
  else lastFrame = 0
}

function fallback() {
  changing++
  view = null
  loading = flying = false
  section.classList.remove('is-live')
  find('[data-recenter]').hidden = true
  still.src = `assets/journey/stop-${index}.webp`
  requestFrame()
}

async function focusView(seconds) {
  if (!view) return fallback()
  const request = ++changing
  loading = true
  try {
    await view.focus(index, reduce.matches ? 0 : seconds)
    if (request !== changing) return
    loading = false
    flying = !reduce.matches && seconds > 0
    lastFrame = 0
    section.classList.add('is-live')
    requestFrame()
  } catch {
    if (request === changing) fallback()
  }
}

function select(next, auto = false) {
  if (next < 0 || next > lastStop) return
  index = next
  elapsed = 0
  done = false
  updateStops()
  // The first automatic arrival shows attribution briefly; map clicks already count as interaction.
  if (auto && index === firstVenue && !hasVisitedVenues && !credits.open) {
    credits.open = true
    const timer = setTimeout(() => {
      if (!credits.matches(':focus-within, :hover')) credits.open = false
    }, 5000)
    credits.addEventListener('click', () => clearTimeout(timer), { once: true })
  }
  if (index >= firstVenue) hasVisitedVenues = true
  updatePlayback()
  updateStory()
  focusView(auto ? 2.8 : 1.45)
}

function pause() {
  playing = flying = false
  updatePlayback()
  requestFrame()
}

function syncVisibility() {
  document.documentElement.classList.toggle('journey-active', visible && !!view)
  document.dispatchEvent(new Event('journeychange'))
  if (visible && !document.hidden && !film.open) requestFrame()
  else {
    cancelAnimationFrame(animation)
    animation = lastFrame = 0
  }
}

play.addEventListener('click', () => {
  if (playing) return pause()
  playing = true
  if (done) return select(0)
  if (!find('[data-recenter]').hidden) focusView(1)
  else flying = true
  updatePlayback()
  requestFrame()
})
find('[data-prev]').addEventListener('click', () => select(index - 1))
find('[data-next]').addEventListener('click', () => select(index + 1))
find('[data-mode="world"]').addEventListener('click', () => select(0))
find('[data-mode="local"]').addEventListener('click', () => select(firstVenue))
find('[data-recenter]').addEventListener('click', () => {
  focusView(0.9)
  play.focus({ preventScroll: true })
})
section.addEventListener('pointerdown', event => {
  if (!credits.contains(event.target)) credits.open = false
})
credits.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return
  credits.open = false
  credits.querySelector('summary').focus()
})
find('.journey__copy').addEventListener('focusin', pause)
reduce.addEventListener('change', () => {
  if (reduce.matches) {
    pause()
    focusView(0)
  }
})
for (const link of document.querySelectorAll('[data-day]')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    select(days[Number(link.dataset.day) - 1])
  })
}

for (const link of document.querySelectorAll('[data-watch]')) {
  link.addEventListener('click', event => {
    if (!film.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    film.showModal()
    syncVisibility()
    video.play().catch(() => { /* The native player remains available when autoplay is blocked. */ })
  })
}
film.addEventListener('click', event => { if (event.target === film) film.close() })
film.addEventListener('close', () => {
  video.pause()
  film.querySelector('details').open = false
  syncVisibility()
})
document.addEventListener('visibilitychange', syncVisibility)

async function loadView() {
  try {
    const { createView } = await import('./view.js')
    view = await createView(map, pause, () => { fallback(); syncVisibility() })
    await focusView(2.1)
    syncVisibility()
  } catch {
    fallback()
  }
}

select(0)
section.classList.add('is-ready')
new ResizeObserver(() => {
  if (view) {
    view.resize()
    requestFrame()
  }
}).observe(map)
new IntersectionObserver(([entry], observer) => {
  if (!entry.isIntersecting) return
  observer.disconnect()
  loadView()
}, { rootMargin: '300px 0px' }).observe(section)
new IntersectionObserver(([entry]) => {
  visible = entry.intersectionRatio >= 0.32
  syncVisibility()
}, { threshold: [0, 0.32] }).observe(map)

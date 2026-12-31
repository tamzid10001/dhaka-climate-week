import * as THREE from 'three'

// The pin locations use the map projection, but the buildings are enlarged like architectural models.
export function landmarks(sites) {
  const blocks = [], trees = []
  const stone = 0xf1ead6, trim = 0x95b9ad, tile = 0x527d72, glass = 0x235564
  const brick = 0xb85b35, dark = 0x16383d, gold = 0xffac54, pool = 0x39c8c0
  let origin, turn

  function add(list, x, y, z, w, h, d, color) {
    const matrix = new THREE.Matrix4().makeRotationY(turn)
    matrix.scale(new THREE.Vector3(w, h, d))
    matrix.setPosition(origin[0] + x * Math.cos(turn) + z * Math.sin(turn), y, origin[1] + z * Math.cos(turn) - x * Math.sin(turn))
    list.push({ matrix, color: new THREE.Color(color) })
  }
  const box = (...args) => add(blocks, ...args)

  function grounds(key, angle, width, depth) {
    origin = sites[key]
    turn = THREE.MathUtils.degToRad(angle)
    box(0, 0.025, 0, width, 0.05, depth, dark)
    box(0, 0.056, 0, width, 0.015, depth, gold)
    box(0, 0.075, 0, width, 0.025, depth, trim)
    box(0, 0.09, 0, width - 0.08, 0.01, depth - 0.08, tile)
    box(0, 0.095, 0.25, 0.32, 0.01, depth * 0.53, stone)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = (width / 2 - 0.085) * side, z = (i - 2) * (depth - 0.15) / 4
        const h = 0.13 + 0.018 * ((i * i + side + 1) % 4)
        box(x, 0.14, z, 0.019, 0.12, 0.019, dark)
        add(trees, x, 0.16 + h / 2, z, 0.078, h * 0.6, 0.078, i % 2 ? 0x689869 : 0x346d56)
      }
    }
  }

  function wing(x, y, z, w, d, floors, level, material, bays) {
    const height = level * floors
    box(x, y + height / 2, z, w, height, d, glass)
    for (let i = 0; i < floors; i++) {
      const floor = y + level * i
      box(x, floor, z, w + 0.028, level * 0.29, d + 0.028, material)
      for (let j = 0; j < bays; j++) {
        if ((j * 7 + i * 3 + i * j) % 13 < 3) {
          box(x + ((j + 0.5) / bays - 0.5) * w, floor + level / 2, z + d / 2, w / bays * 0.85, level * 0.56, 0.008, gold)
        }
      }
    }
    for (let i = 0; i <= bays; i++) {
      const end = i === 0 || i === bays
      box(x + (i / bays - 0.5) * w, y + height / 2, z, end ? 0.035 : 0.012, height, d + 0.023, end ? material : trim)
    }
    box(x, y + height, z, w + 0.05, 0.036, d + 0.05, stone)
    box(x, y + height + 0.02, z, w - 0.022, 0.012, d - 0.015, trim)
    return y + height + 0.026
  }

  function entrance(z, w = 0.44) {
    box(0, 0.28, z, w, 0.04, 0.265, stone)
    box(0, 0.255, z, w, 0.014, 0.27, gold)
    for (const x of [-0.45, -0.25, 0.25, 0.45]) box(x * w, 0.17, z + 0.1, 0.022, 0.18, 0.022, stone)
    box(0, 0.106, z + 0.11, w * 0.82, 0.02, 0.14, stone)
  }

  grounds('meridien', -5, 1.65, 1.08)
  const deck = wing(0, 0.11, -0.04, 1.26, 0.58, 3, 0.08, stone, 12)
  const top = wing(0, deck, -0.13, 1.12, 0.37, 12, 0.068, trim, 14)
  box(-0.38, 0.77, 0.085, 0.18, 0.86, 0.06, stone)
  box(-0.38, 0.77, 0.12, 0.085, 0.84, 0.018, glass)
  box(-0.35, top + 0.06, -0.15, 0.32, 0.12, 0.23, stone)
  box(0.18, top + 0.013, -0.11, 0.59, 0.026, 0.15, pool)
  entrance(0.32)

  grounds('buet', 6, 1.93, 1.32)
  wing(0, 0.11, -0.25, 1.5, 0.34, 6, 0.095, brick, 16)
  for (const side of [-1, 1]) wing(side * 0.59, 0.11, 0.15, 0.3, 0.5, 4, 0.086, brick, 4)
  for (let i = -3; i <= 3; i++) box(i * 0.09, 0.4, -0.058, 0.033, 0.6, 0.075, stone)
  box(0, 0.715, -0.09, 0.68, 0.04, 0.12, stone)
  entrance(0.048, 0.64)

  grounds('wilson', -4, 1.93, 1.38)
  wing(-0.24, 0.11, -0.33, 1.06, 0.28, 5, 0.09, stone, 10)
  wing(-0.59, 0.11, 0.13, 0.31, 0.62, 3, 0.09, brick, 4)
  wing(0.48, 0.11, -0.095, 0.47, 0.78, 4, 0.082, stone, 5)
  box(-0.07, 0.115, 0.2, 0.54, 0.02, 0.62, stone)
  box(-0.07, 0.13, 0.2, 0.51, 0.018, 0.59, 0x458763)
  box(-0.07, 0.142, 0.2, 0.51, 0.005, 0.012, stone)
  for (let i = 0; i < 3; i++) box(0.36 + i * 0.13, 0.27, 0.315, 0.045, 0.36, 0.05, brick)

  grounds('gulshan', 5, 1.21, 1.02)
  const podium = wing(0, 0.11, -0.04, 0.88, 0.54, 4, 0.071, stone, 8)
  const roof = wing(0, podium, -0.1, 0.57, 0.4, 22, 0.056, trim, 8)
  box(0.18, 1.025, 0.11, 0.085, 1.28, 0.068, stone)
  box(-0.1, roof + 0.05, -0.18, 0.3, 0.1, 0.16, stone)
  box(0, roof + 0.01, -0.01, 0.44, 0.02, 0.12, pool)
  entrance(0.31, 0.37)

  grounds('airport', 9, 1.87, 1.24)
  const mall = wing(0, 0.11, -0.032, 1.48, 0.72, 4, 0.073, tile, 14)
  const terrace = wing(-0.1, mall, -0.19, 1.16, 0.32, 7, 0.076, stone, 13)
  wing(0.48, mall, 0.085, 0.34, 0.34, 6, 0.076, trim, 4)
  box(-0.24, mall + 0.013, 0.115, 0.8, 0.026, 0.16, pool)
  box(-0.09, terrace + 0.04, -0.19, 0.45, 0.08, 0.19, stone)
  entrance(0.415, 0.53)

  const group = new THREE.Group()
  const material = new THREE.MeshLambertMaterial()
  for (const [list, shape] of [[blocks, new THREE.BoxGeometry()], [trees, new THREE.DodecahedronGeometry(1)]]) {
    const mesh = new THREE.InstancedMesh(shape, material, list.length)
    list.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color)
    })
    group.add(mesh)
  }
  return group
}

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'

// Creates a rounded-square extruded geometry centered on X/Z with base at y = 0.
function createRoundedBarGeometry(width = 0.56, depth = 0.56, radius = 0.1, bevel = 0.045) {
  const hw = width / 2 - bevel
  const hd = depth / 2 - bevel
  const r = Math.min(radius, hw * 0.8, hd * 0.8)
  const s = new THREE.Shape()
  s.moveTo(-hw + r, -hd)
  s.lineTo(hw - r, -hd)
  s.quadraticCurveTo(hw, -hd, hw, -hd + r)
  s.lineTo(hw, hd - r)
  s.quadraticCurveTo(hw, hd, hw - r, hd)
  s.lineTo(-hw + r, hd)
  s.quadraticCurveTo(-hw, hd, -hw, hd - r)
  s.lineTo(-hw, -hd + r)
  s.quadraticCurveTo(-hw, -hd, -hw + r, -hd)

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 8,
  })
  // Rotate so extrusion grows upward along +Y, with bottom flush at y = 0.
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, bevel, 0)
  geo.computeVertexNormals()
  return geo
}

function createRoundedSlabGeometry(width, depth, height, radius = 0.5, bevel = 0.08) {
  const hw = width / 2 - bevel
  const hd = depth / 2 - bevel
  const r = Math.min(radius, hw * 0.4, hd * 0.4)
  const s = new THREE.Shape()
  s.moveTo(-hw + r, -hd)
  s.lineTo(hw - r, -hd)
  s.quadraticCurveTo(hw, -hd, hw, -hd + r)
  s.lineTo(hw, hd - r)
  s.quadraticCurveTo(hw, hd, hw - r, hd)
  s.lineTo(-hw + r, hd)
  s.quadraticCurveTo(-hw, hd, -hw, hd - r)
  s.lineTo(-hw, -hd + r)
  s.quadraticCurveTo(-hw, -hd, -hw + r, -hd)

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.05, height - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 10,
  })
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, bevel, 0)
  geo.computeVertexNormals()
  return geo
}

// Graceful fallback for environments where WebGL is unavailable.
function FallbackCanvas3D({ theme, mode }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return undefined
    const ctx = c.getContext('2d')
    const dark = theme === 'dark'
    const bgA = dark ? '#2A1F19' : '#FFFDF9'
    const bgB = dark ? '#16110E' : '#EFE4D7'
    const stroke = dark ? 'rgba(255,235,215,0.16)' : 'rgba(255,253,249,0.55)'
    const colors = mode === 'inventory'
      ? [71, 122, 99]
      : mode === 'multiuser'
        ? [185, 117, 47]
        : [184, 92, 45]
    let raf, w = 1, h = 1, dpr = 1
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = c.clientWidth || 1
      h = c.clientHeight || 1
      c.width = w * dpr
      c.height = h * dpr
    }
    const FACES = [[2, 3, 7, 6, 0, 1, 0], [0, 1, 3, 2, 0, 0, -1], [4, 5, 7, 6, 0, 0, 1], [0, 2, 6, 4, -1, 0, 0], [1, 3, 7, 5, 1, 0, 0]]
    const draw = (ms) => {
      const t = ms / 1000
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const g = ctx.createRadialGradient(w * 0.5, h * 0.35, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.7)
      g.addColorStop(0, bgA)
      g.addColorStop(1, bgB)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      const yaw = t * 0.32
      const pitch = 0.58
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
      const f = Math.min(w, h) * 1.15
      const rot = (x, y, z) => {
        const X = x * cy + z * sy
        const Z0 = -x * sy + z * cy
        return [X, y * cp + Z0 * sp, -y * sp + Z0 * cp + 11]
      }
      const proj = ([X, Y, Z]) => [w / 2 + (X * f) / Z, h * 0.62 - (Y * f) / Z]
      const cells = []
      for (let i = -2; i <= 2; i++) {
        for (let j = -2; j <= 2; j++) {
          const d0 = Math.hypot(i, j)
          const hh = 0.5 + 2.2 * Math.exp(-d0 * d0 / 6) * (0.55 + 0.45 * Math.sin(t * 1.2 + i * 0.7 + j * 0.5))
          cells.push({ x: i * 1.1 - 0.38, z: j * 1.1 - 0.38, hh, d: rot(i * 1.1, 0, j * 1.1)[2] })
        }
      }
      cells.sort((a, b) => b.d - a.d)
      for (const { x, z, hh } of cells) {
        const P = Array.from({ length: 8 }, (_, k) => rot(x + (k & 1) * 0.76, hh * ((k >> 1) & 1), z + (k >> 2) * 0.76))
        for (const [a, b, c2, e, nx, ny, nz] of FACES) {
          const q = [P[a], P[b], P[c2], P[e]]
          const shade = 0.6 + 0.48 * Math.max(0, (nx * -0.4 + ny * 0.8 + nz * -0.5))
          const r = Math.min(255, Math.round(colors[0] * shade + (ny > 0 ? 32 : 0)))
          const gg = Math.min(255, Math.round(colors[1] * shade + (ny > 0 ? 22 : 0)))
          const bb = Math.min(255, Math.round(colors[2] * shade + (ny > 0 ? 16 : 0)))
          ctx.beginPath()
          q.map(proj).forEach(([px, py], idx) => (idx ? ctx.lineTo(px, py) : ctx.moveTo(px, py)))
          ctx.closePath()
          ctx.fillStyle = `rgb(${r},${gg},${bb})`
          ctx.fill()
          ctx.strokeStyle = stroke
          ctx.lineWidth = 0.8
          ctx.stroke()
        }
      }
      raf = requestAnimationFrame(draw)
    }
    resize()
    raf = requestAnimationFrame(draw)
    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [theme, mode])
  return <canvas ref={ref} aria-hidden="true" className="h-full w-full" />
}

const PALETTES = {
  light: {
    plinthTop: 0xfffaf2,
    plinthBase: 0xe6d7c6,
    grid: 0xcab59e,
    barA: 0xb85c2d, // terracotta
    barB: 0xd4834f, // warm copper
    barC: 0x477a63, // sage green
    barD: 0xc48b48, // burnished amber
    barE: 0x8f4726, // deep rust
    ring: 0xba8b63,
    ring2: 0x477a63,
    arc: 0xb85c2d,
    pulse: 0xffd7b0,
    crystal: 0xd87c45,
    wire: 0x7d4c31,
    dome: 0x477a63,
    scanner: 0x477a63,
    keyLight: 0xfff5e8,
    rimLight: 0xd4834f,
    coolLight: 0xc3dfd2,
    ambient: 0xfff8f0,
    hemiSky: 0xfffaf2,
    hemiGround: 0xd6bfa6,
  },
  dark: {
    plinthTop: 0x2b211b,
    plinthBase: 0x1b1410,
    grid: 0x5c4638,
    barA: 0xd9733f,
    barB: 0xeb9b5e,
    barC: 0x62b08b,
    barD: 0xe2ab5a,
    barE: 0xa64e28,
    ring: 0xcf8756,
    ring2: 0x62b08b,
    arc: 0xe0824a,
    pulse: 0xffdfbd,
    crystal: 0xf09356,
    wire: 0xffcfa6,
    dome: 0x62b08b,
    scanner: 0x62b08b,
    keyLight: 0xffe4c4,
    rimLight: 0xf08543,
    coolLight: 0x65b08f,
    ambient: 0x3a2b22,
    hemiSky: 0x6e513e,
    hemiGround: 0x140e0b,
  },
}

export default function HeroScene3D({ theme = 'light', mode = 'overview' }) {
  const hostRef = useRef(null)
  const modeRef = useRef(mode)
  const themeRef = useRef(theme)
  const [webglFailed, setWebglFailed] = useState(false)

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  useEffect(() => {
    themeRef.current = theme
  }, [theme])

  useEffect(() => {
    const container = hostRef.current
    if (!container) return undefined

    let renderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      setWebglFailed(true)
      return undefined
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.display = 'block'
    renderer.domElement.setAttribute('aria-hidden', 'true')
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100)
    camera.position.set(8.6, 6.8, 9.8)
    camera.lookAt(0, 1.35, 0)

    const disposables = []
    const trackGeo = (g) => { disposables.push(g); return g }
    const trackMat = (m) => { disposables.push(m); return m }

    // Studio Lighting Rig
    const ambient = new THREE.AmbientLight(0xffffff, 0.72)
    const hemi = new THREE.HemisphereLight(0xfffaf2, 0xd6bfa6, 0.85)
    const keyLight = new THREE.DirectionalLight(0xfff5e8, 2.05)
    keyLight.position.set(6.5, 11.5, 6.2)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    keyLight.shadow.camera.near = 2
    keyLight.shadow.camera.far = 26
    const sBound = 6
    keyLight.shadow.camera.left = -sBound
    keyLight.shadow.camera.right = sBound
    keyLight.shadow.camera.top = sBound
    keyLight.shadow.camera.bottom = -sBound
    keyLight.shadow.bias = -0.0005
    keyLight.shadow.radius = 4

    const rimLight = new THREE.DirectionalLight(0xd4834f, 1.1)
    rimLight.position.set(-7.5, 5.5, -6)
    const coolLight = new THREE.PointLight(0xc3dfd2, 18, 22, 1.6)
    coolLight.position.set(-4.2, 4.5, 4.8)

    scene.add(ambient, hemi, keyLight, rimLight, coolLight)

    // Root turntable group (rotates smoothly + drags with pointer).
    const root = new THREE.Group()
    scene.add(root)

    // --- Architectural Base Plinth ---
    const plinthBaseMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6d7c6, roughness: 0.72, metalness: 0.08 }))
    const plinthTopMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfffaf2, roughness: 0.56, metalness: 0.05 }))
    const plinthBase = new THREE.Mesh(trackGeo(createRoundedSlabGeometry(5.6, 5.6, 0.36, 0.75, 0.08)), plinthBaseMat)
    plinthBase.position.y = -0.58
    plinthBase.receiveShadow = true
    plinthBase.castShadow = true

    const plinthTop = new THREE.Mesh(trackGeo(createRoundedSlabGeometry(4.95, 4.95, 0.24, 0.55, 0.06)), plinthTopMat)
    plinthTop.position.y = -0.24
    plinthTop.receiveShadow = true
    plinthTop.castShadow = true

    const gridHelper = new THREE.GridHelper(4.2, 8, 0xcab59e, 0xcab59e)
    gridHelper.position.y = 0.006
    gridHelper.material.transparent = true
    gridHelper.material.opacity = 0.34
    disposables.push(gridHelper.geometry, gridHelper.material)

    root.add(plinthBase, plinthTop, gridHelper)

    // --- 5x5 Beveled Data Pillars Matrix (morphs across modes) ---
    const barGeo = trackGeo(createRoundedBarGeometry(0.58, 0.58, 0.11, 0.045))
    const barsGroup = new THREE.Group()
    root.add(barsGroup)

    const bars = []
    const N = 2
    const SPACING = 0.82
    for (let i = -N; i <= N; i++) {
      for (let j = -N; j <= N; j++) {
        const mat = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xb85c2d,
            roughness: 0.34,
            metalness: 0.14,
          })
        )
        const mesh = new THREE.Mesh(barGeo, mat)
        mesh.position.set(i * SPACING, 0, j * SPACING)
        mesh.castShadow = true
        mesh.receiveShadow = true

        // Subtle cap accent layer on top of each pillar for crisp studio realism.
        const capMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.22,
            metalness: 0.35,
            transparent: true,
            opacity: 0.22,
          })
        )
        const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.008, 0.36)), capMat)
        cap.position.y = 1.092
        mesh.add(cap)

        barsGroup.add(mesh)
        const dist = Math.hypot(i, j)
        const phase = (i * 0.72) + (j * 0.51) + dist * 0.4
        bars.push({
          mesh,
          mat,
          i,
          j,
          dist,
          phase,
          curH: 0.6,
          curX: i * SPACING,
          curZ: j * SPACING,
          curScaleXZ: 1,
          curColor: new THREE.Color(0xb85c2d),
          targetColor: new THREE.Color(0xb85c2d),
          isCenter: i === 0 && j === 0,
        })
      }
    }

    // --- Stacked Warehouse Crates Layer (visible in 'inventory' mode) ---
    const scannerMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x477a63,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
    const scannerFrame = new THREE.Mesh(trackGeo(new THREE.RingGeometry(2.1, 2.38, 4)), scannerMat)
    scannerFrame.rotation.x = -Math.PI / 2
    scannerFrame.rotation.z = Math.PI / 4
    scannerFrame.position.y = 1.2
    root.add(scannerFrame)

    // --- Orbiting Precision Rings & Nodes ---
    const ringMat1 = trackMat(new THREE.MeshStandardMaterial({ color: 0xba8b63, roughness: 0.28, metalness: 0.72 }))
    const ringMat2 = trackMat(new THREE.MeshStandardMaterial({ color: 0x477a63, roughness: 0.32, metalness: 0.68 }))
    const ring1 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.62, 0.032, 16, 128)), ringMat1)
    ring1.rotation.x = Math.PI / 2.2
    ring1.rotation.y = 0.2
    ring1.position.y = 1.95

    const ring2 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.15, 0.022, 16, 108)), ringMat2)
    ring2.rotation.x = Math.PI / 2.02
    ring2.rotation.z = -0.24
    ring2.position.y = 2.15

    const orbitNodes = []
    const nodeGeo = trackGeo(new THREE.SphereGeometry(0.11, 20, 20))
    const nodeGlowGeo = trackGeo(new THREE.SphereGeometry(0.19, 16, 16))
    for (let k = 0; k < 4; k++) {
      const nMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffd7b0, emissive: 0xd4834f, emissiveIntensity: 0.85, roughness: 0.15, metalness: 0.4 }))
      const n = new THREE.Mesh(nodeGeo, nMat)
      const gMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xd4834f, transparent: true, opacity: 0.2 }))
      const gMesh = new THREE.Mesh(nodeGlowGeo, gMat)
      n.add(gMesh)
      ;(k % 2 === 0 ? ring1 : ring2).add(n)
      orbitNodes.push({ mesh: n, mat: nMat, glowMat: gMat, angle: (k * Math.PI) / 2, radius: k % 2 === 0 ? 3.62 : 3.15, speed: k % 2 === 0 ? 0.38 : -0.46 })
    }
    root.add(ring1, ring2)

    // --- Floating Faceted Core Crystal + Wireframe Gyro ---
    const coreGroup = new THREE.Group()
    coreGroup.position.set(0, 3.65, 0)
    const crystalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd87c45,
        roughness: 0.14,
        metalness: 0.18,
        transmission: 0.25,
        thickness: 0.8,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
      })
    )
    const crystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.48, 0)), crystalMat)
    const wireMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x7d4c31, wireframe: true, transparent: true, opacity: 0.42 }))
    const wireCage = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.68, 0)), wireMat)
    const haloMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xd4834f, transparent: true, opacity: 0.45 }))
    const halo = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.86, 0.015, 8, 64)), haloMat)
    halo.rotation.x = Math.PI / 2
    coreGroup.add(crystal, wireCage, halo)
    root.add(coreGroup)

    // --- Supply-Chain Flow Arcs & Animated Packet Beads ---
    const arcEndpoints = [
      new THREE.Vector3(-2.35, 0.08, -2.1),
      new THREE.Vector3(2.35, 0.08, -1.95),
      new THREE.Vector3(-2.2, 0.08, 2.2),
      new THREE.Vector3(2.25, 0.08, 2.05),
    ]
    const arcMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xb85c2d, transparent: true, opacity: 0.42 }))
    const pulseGeo = trackGeo(new THREE.SphereGeometry(0.085, 16, 16))
    const pulseMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd7b0 }))
    const arcs = []

    arcEndpoints.forEach((pt, idx) => {
      const targetCore = new THREE.Vector3(0, 3.65, 0)
      const mid = pt.clone().lerp(targetCore, 0.48)
      mid.y += 1.05 + (idx % 2) * 0.35
      const curve = new THREE.QuadraticBezierCurve3(pt, mid, targetCore)
      const tube = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 36, 0.018, 6, false)), arcMat)
      const anchor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.19, 0.12, 16)), ringMat1)
      anchor.position.set(pt.x, 0.04, pt.z)
      const bead = new THREE.Mesh(pulseGeo, pulseMat)
      root.add(tube, anchor, bead)
      arcs.push({ curve, bead, offset: idx * 0.25, speed: 0.28 + (idx % 2) * 0.08 })
    })

    // --- Translucent Workspace Shield Domes (emphasized in 'multiuser' mode) ---
    const domePositions = [
      new THREE.Vector3(-1.45, 0, -0.95),
      new THREE.Vector3(1.5, 0, -0.75),
      new THREE.Vector3(0.05, 0, 1.55),
    ]
    const domeMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x477a63,
        roughness: 0.12,
        metalness: 0.05,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
    const domeWireMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x477a63,
        wireframe: true,
        transparent: true,
        opacity: 0,
      })
    )
    const domeGroup = new THREE.Group()
    const domeGeo = trackGeo(new THREE.SphereGeometry(0.95, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2))
    const domeWireGeo = trackGeo(new THREE.IcosahedronGeometry(0.97, 1))
    const domes = domePositions.map((pos, idx) => {
      const holder = new THREE.Group()
      holder.position.copy(pos)
      const shell = new THREE.Mesh(domeGeo, domeMat)
      const wMesh = new THREE.Mesh(domeWireGeo, domeWireMat)
      wMesh.scale.set(1, 0.85, 1)
      wMesh.position.y = 0.05
      const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.95, 0.025, 10, 48)), ringMat2)
      ring.rotation.x = Math.PI / 2
      ring.position.y = 0.03
      holder.add(shell, wMesh, ring)
      domeGroup.add(holder)
      return { holder, pos, idx }
    })
    root.add(domeGroup)

    // --- Ambient Floating Data Motes ---
    const particleCount = 68
    const pPositions = new Float32Array(particleCount * 3)
    for (let i = 0; i < particleCount; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 2.1 + Math.random() * 2.9
      pPositions[i * 3] = Math.cos(a) * r
      pPositions[i * 3 + 1] = 0.3 + Math.random() * 4.4
      pPositions[i * 3 + 2] = Math.sin(a) * r
    }
    const pGeo = trackGeo(new THREE.BufferGeometry())
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3))
    const pMat = trackMat(new THREE.PointsMaterial({ color: 0xd4834f, size: 0.065, transparent: true, opacity: 0.55, sizeAttenuation: true }))
    const particles = new THREE.Points(pGeo, pMat)
    root.add(particles)

    // Scratch colors for theme interpolation (zero per-frame allocations).
    const cA = new THREE.Color()
    const cB = new THREE.Color()
    const cC = new THREE.Color()
    const cD = new THREE.Color()
    const cE = new THREE.Color()
    const tmpPt = new THREE.Vector3()

    const applyPalette = (tName) => {
      const pal = PALETTES[tName] || PALETTES.light
      plinthTopMat.color.setHex(pal.plinthTop)
      plinthBaseMat.color.setHex(pal.plinthBase)
      gridHelper.material.color.setHex(pal.grid)
      ringMat1.color.setHex(pal.ring)
      ringMat2.color.setHex(pal.ring2)
      arcMat.color.setHex(pal.arc)
      pulseMat.color.setHex(pal.pulse)
      crystalMat.color.setHex(pal.crystal)
      wireMat.color.setHex(pal.wire)
      haloMat.color.setHex(pal.rimLight)
      domeMat.color.setHex(pal.dome)
      domeWireMat.color.setHex(pal.dome)
      scannerMat.color.setHex(pal.scanner)
      pMat.color.setHex(pal.barB)
      keyLight.color.setHex(pal.keyLight)
      rimLight.color.setHex(pal.rimLight)
      coolLight.color.setHex(pal.coolLight)
      ambient.color.setHex(pal.ambient)
      ambient.intensity = tName === 'dark' ? 1.1 : 0.78
      hemi.color.setHex(pal.hemiSky)
      hemi.groundColor.setHex(pal.hemiGround)
      cA.setHex(pal.barA)
      cB.setHex(pal.barB)
      cC.setHex(pal.barC)
      cD.setHex(pal.barD)
      cE.setHex(pal.barE)
      orbitNodes.forEach((n) => {
        n.mat.color.setHex(pal.pulse)
        n.mat.emissive.setHex(pal.rimLight)
        n.glowMat.color.setHex(pal.rimLight)
      })
    }

    let lastTheme = themeRef.current
    applyPalette(lastTheme)

    // --- Pointer Drag Orbit + Parallax ---
    let isDragging = false
    let lastX = 0
    let lastY = 0
    let userYaw = 0.25
    let targetYaw = 0.25
    let userPitch = 0.04
    let targetPitch = 0.04
    let mx = 0
    let my = 0
    let lastDragAt = 0

    const onDown = (e) => {
      isDragging = true
      lastX = e.clientX
      lastY = e.clientY
      lastDragAt = performance.now()
      renderer.domElement.style.cursor = 'grabbing'
    }
    const onMove = (e) => {
      const rect = container.getBoundingClientRect()
      if (rect.width && rect.height) {
        mx = ((e.clientX - rect.left) / rect.width) - 0.5
        my = ((e.clientY - rect.top) / rect.height) - 0.5
      }
      if (!isDragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      targetYaw += dx * 0.0085
      targetPitch = Math.max(-0.26, Math.min(0.32, targetPitch + dy * 0.005))
      lastDragAt = performance.now()
    }
    const onUp = () => {
      isDragging = false
      renderer.domElement.style.cursor = 'grab'
    }

    renderer.domElement.style.cursor = 'grab'
    renderer.domElement.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)

    // --- Resize Observer ---
    const resize = () => {
      const w = container.clientWidth || 1
      const h = container.clientHeight || 1
      camera.aspect = w / h
      camera.fov = w < 480 ? 40 : 33
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(container)

    // --- Animation Loop ---
    let rafId
    const startMs = performance.now()
    const render = (nowMs) => {
      const t = reducedMotion ? 1.8 : (nowMs - startMs) / 1000
      const activeMode = modeRef.current
      if (themeRef.current !== lastTheme) {
        lastTheme = themeRef.current
        applyPalette(lastTheme)
      }

      // Gentle auto-orbit resumes cleanly 1.8s after dragging ends.
      if (!reducedMotion && !isDragging && nowMs - lastDragAt > 1800) {
        targetYaw += 0.0022
      }
      userYaw += (targetYaw - userYaw) * 0.08
      userPitch += (targetPitch - userPitch) * 0.08

      root.rotation.y = userYaw + mx * 0.14
      root.rotation.x = userPitch + my * 0.08

      // Smoothly morph all 25 pillars to the selected 3D modeling mode.
      for (const b of bars) {
        let th = 0.6
        let tx = b.i * SPACING
        let tz = b.j * SPACING
        let tsxz = 1

        if (activeMode === 'overview') {
          const ridge = Math.exp(-(b.dist * b.dist) / 4.2)
          th = 0.4 + 1.95 * ridge * (0.62 + 0.38 * Math.sin(t * 1.15 + b.phase)) + 0.24 * Math.abs(Math.sin(b.i * 1.7 + b.j * 2.3 + t * 0.5))
          if (b.isCenter) {
            th = 2.05 + 0.14 * Math.sin(t * 1.6)
            b.targetColor.copy(cE)
          } else if (b.dist < 1.2) {
            b.targetColor.copy(cA)
          } else if ((b.i + b.j) % 3 === 0) {
            b.targetColor.copy(cC)
          } else if ((b.i - b.j) % 2 === 0) {
            b.targetColor.copy(cB)
          } else {
            b.targetColor.copy(cD)
          }
        } else if (activeMode === 'inventory') {
          // Structured stepped warehouse racks with animated stock pulse.
          const rackTier = Math.abs(b.i) === 1 ? 1.85 : Math.abs(b.i) === 2 ? 0.9 : 2.35
          const wave = Math.sin(t * 1.4 + b.j * 0.9 + b.i * 0.4) * 0.36
          th = Math.max(0.28, rackTier + wave)
          tsxz = 0.88
          if (th > 1.75) b.targetColor.copy(cC)
          else if (th > 1.0) b.targetColor.copy(cD)
          else b.targetColor.copy(cA)
        } else {
          // Multi-user isolated cluster islands around the central auth core.
          const d0 = Math.hypot(b.i - -1.4, b.j - -1.1)
          const d1 = Math.hypot(b.i - 1.4, b.j - -0.9)
          const d2 = Math.hypot(b.i - 0, b.j - 1.6)
          const minD = Math.min(d0, d1, d2)
          if (b.isCenter) {
            th = 1.9 + 0.16 * Math.sin(t * 2)
            b.targetColor.copy(cE)
            tsxz = 1.08
          } else if (minD < 1.15) {
            th = 0.85 + 0.9 * (1 - minD / 1.4) + 0.25 * Math.sin(t * 1.6 + b.phase)
            if (d0 === minD) { tx -= 0.18; tz -= 0.12; b.targetColor.copy(cA) }
            else if (d1 === minD) { tx += 0.2; tz -= 0.1; b.targetColor.copy(cC) }
            else { tz += 0.18; b.targetColor.copy(cD) }
            tsxz = 0.92
          } else {
            th = 0.12
            tsxz = 0.55
            b.targetColor.copy(cB)
          }
        }

        b.curH += (th - b.curH) * 0.085
        b.curX += (tx - b.curX) * 0.085
        b.curZ += (tz - b.curZ) * 0.085
        b.curScaleXZ += (tsxz - b.curScaleXZ) * 0.085
        b.curColor.lerp(b.targetColor, 0.07)

        b.mesh.position.x = b.curX
        b.mesh.position.z = b.curZ
        b.mesh.scale.set(b.curScaleXZ, Math.max(0.08, b.curH), b.curScaleXZ)
        b.mat.color.copy(b.curColor)
      }

      // Inventory scanner ring sweep
      const scanTarget = activeMode === 'inventory' ? 0.58 : 0
      scannerMat.opacity += (scanTarget - scannerMat.opacity) * 0.08
      scannerFrame.position.y = 0.45 + (0.5 + 0.5 * Math.sin(t * 1.7)) * 2.15

      // Multi-user shield domes
      const domeTarget = activeMode === 'multiuser' ? 0.16 : 0
      const domeWireTarget = activeMode === 'multiuser' ? 0.34 : 0
      domeMat.opacity += (domeTarget - domeMat.opacity) * 0.08
      domeWireMat.opacity += (domeWireTarget - domeWireMat.opacity) * 0.08
      domeGroup.visible = domeMat.opacity > 0.006 || domeWireMat.opacity > 0.006
      domes.forEach((d) => {
        d.holder.position.y = activeMode === 'multiuser' ? Math.sin(t * 1.4 + d.idx * 2) * 0.03 : 0
      })

      // Floating crystal core & gyroscope
      coreGroup.position.y = 3.65 + Math.sin(t * 1.5) * 0.14
      crystal.rotation.y = t * 0.68
      crystal.rotation.x = Math.sin(t * 0.7) * 0.2
      wireCage.rotation.y = -t * 0.42
      wireCage.rotation.z = t * 0.25
      halo.rotation.z = t * 0.55

      // Orbiting rings & nodes
      ring1.rotation.z = t * 0.12
      ring2.rotation.y = -t * 0.16
      for (const n of orbitNodes) {
        const a = n.angle + t * n.speed
        n.mesh.position.set(Math.cos(a) * n.radius, Math.sin(a) * n.radius, 0)
      }

      // Traveling order-flow beads along Bézier arcs
      for (const arc of arcs) {
        const u = (t * arc.speed + arc.offset) % 1
        arc.curve.getPointAt(u, tmpPt)
        arc.bead.position.copy(tmpPt)
        const s = 0.65 + 0.55 * Math.sin(u * Math.PI)
        arc.bead.scale.setScalar(s)
      }

      // Floating ambient motes
      particles.rotation.y = t * 0.06
      particles.position.y = Math.sin(t * 0.8) * 0.12

      // Slight camera altitude response to mode
      const camTargetY = activeMode === 'multiuser' ? 7.2 : activeMode === 'inventory' ? 6.5 : 6.8
      camera.position.y += (camTargetY - camera.position.y) * 0.05
      camera.lookAt(0, 1.4, 0)

      renderer.render(scene, camera)
      if (!reducedMotion) rafId = requestAnimationFrame(render)
    }

    rafId = requestAnimationFrame(render)

    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      disposables.forEach((d) => d.dispose?.())
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [])

  if (webglFailed) {
    return <FallbackCanvas3D theme={theme} mode={mode} />
  }
  return <div ref={hostRef} className="h-full w-full touch-none select-none" />
}

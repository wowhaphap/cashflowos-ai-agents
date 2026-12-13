'use client'
// 🎠 The 43 Office cloud park. A floating pastel theme park where every ride is a
// section of the OS. Tap the ground and the girl walks there; tap a ride and she walks
// up to it, then a bubble shows one live number and an Open button.
// Plain three.js, smooth "toy" materials, everything built from code (no model files).
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { MusicBox } from './music'

export type Ride = { key: string; label: string; href: string; line: string; sub?: string }

// ---------- palette ----------
const C = {
  pink: 0xf7b8cc, pinkDeep: 0xf08fb3, mint: 0xa9e5cf, lav: 0xc8b8f3, sky: 0xaed8f2,
  cream: 0xfff3e6, white: 0xffffff, gold: 0xe9c46a, skin: 0xf8e3d3, peach: 0xffd3b8,
  hair: 0xf58fbf, yellow: 0xffd75e, ink: 0x2b2233,
}
const EMOJI: Record<string, string> = {
  events: '🎠', 'cash-in': '🎡', 'cash-out': '🎢', leads: '🎟️', customers: '☕', content: '🎈',
  tasks: '🕰️', approvals: '🏰', employees: '🤖', vault: '💎', admin: '🗼', dashboard: '📊',
}
const RING_ORDER = ['leads', 'customers', 'content', 'cash-in', 'approvals', 'cash-out', 'tasks', 'admin', 'employees', 'vault']

export default function Park3D({ rides, name }: { rides: Ride[]; name: string }) {
  const mount = useRef<HTMLDivElement>(null)
  const bubbleRef = useRef<HTMLDivElement>(null)
  const goRef = useRef<(key: string) => void>(() => {})
  const musicRef = useRef<MusicBox | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const [sound, setSound] = useState(false)
  const [menu, setMenu] = useState(false)
  const [ready, setReady] = useState(false)
  const byKey = Object.fromEntries(rides.map(r => [r.key, r]))

  useEffect(() => {
    const host = mount.current
    if (!host) return
    const W = () => host.clientWidth, H = () => host.clientHeight

    // ---------- renderer / scene ----------
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(W(), H())
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.82
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    host.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTex
    scene.environmentIntensity = 0.55
    scene.fog = new THREE.Fog(0xe9c9e6, 70, 170)

    const camera = new THREE.PerspectiveCamera(40, W() / H(), 0.1, 500)
    camera.position.set(0, 24, 44)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.enablePan = false
    controls.minDistance = 12
    controls.maxDistance = 70
    controls.minPolarAngle = 0.35
    controls.maxPolarAngle = 1.32
    controls.target.set(0, 2, 10)

    // lights
    scene.add(new THREE.HemisphereLight(0xfff0fb, 0xb9a2e8, 0.55))
    const sun = new THREE.DirectionalLight(0xfff1e6, 1.9)
    sun.position.set(18, 32, 14)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 90 })
    sun.shadow.bias = -0.0005
    sun.shadow.radius = 4
    scene.add(sun)

    // ---------- helpers ----------
    const toy = (color: number, extra: THREE.MeshPhysicalMaterialParameters = {}) =>
      new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 0.9, clearcoatRoughness: 0.18, ...extra })
    const GOLD = new THREE.MeshStandardMaterial({ color: C.gold, metalness: 0.9, roughness: 0.28, envMapIntensity: 1.4 })
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = true) => {
      const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o
    }
    const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); return o }
    const cyl = (rt: number, rb: number, h: number, m: THREE.Material, seg = 40) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m)
    const sph = (r: number, m: THREE.Material, seg = 32) => mesh(new THREE.SphereGeometry(r, seg, Math.max(12, seg / 2)), m)
    const ring = (r: number, t: number, m: THREE.Material) => { const o = mesh(new THREE.TorusGeometry(r, t, 12, 72), m); o.rotation.x = Math.PI / 2; return o }
    const capsule = (r: number, len: number, m: THREE.Material) => mesh(new THREE.CapsuleGeometry(r, len, 8, 20), m)
    const heartShape = (() => {
      const s = new THREE.Shape(), x = 0, y = 0
      s.moveTo(x, y + 0.25); s.bezierCurveTo(x, y + 0.25, x - 0.05, y, x - 0.25, y)
      s.bezierCurveTo(x - 0.55, y, x - 0.55, y + 0.35, x - 0.55, y + 0.35)
      s.bezierCurveTo(x - 0.55, y + 0.55, x - 0.35, y + 0.77, x, y + 0.95)
      s.bezierCurveTo(x + 0.35, y + 0.77, x + 0.55, y + 0.55, x + 0.55, y + 0.35)
      s.bezierCurveTo(x + 0.55, y + 0.35, x + 0.55, y, x + 0.25, y)
      s.bezierCurveTo(x + 0.1, y, x, y + 0.25, x, y + 0.25)
      return s
    })()
    const heart = (size: number, m: THREE.Material) => {
      const g = new THREE.ExtrudeGeometry(heartShape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 16 })
      g.center(); g.rotateZ(Math.PI); g.scale(size, size, size)
      return mesh(g, m)
    }
    const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h
      draw(c.getContext('2d')!)
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
      return t
    }
    const roundRect = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
      g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r)
      g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath()
    }
    const label = (text: string) => {
      const tex = canvasTex(512, 128, g => {
        g.font = '600 50px Poppins, "Segoe UI", Arial, sans-serif'
        const w = Math.min(500, g.measureText(text).width + 70)
        roundRect(g, (512 - w) / 2, 14, w, 100, 50)
        g.fillStyle = 'rgba(255,255,255,0.92)'; g.fill()
        g.lineWidth = 5; g.strokeStyle = '#f5b3cb'; g.stroke()
        g.fillStyle = '#6b4a7a'; g.textAlign = 'center'; g.textBaseline = 'middle'
        g.fillText(text, 256, 66)
      })
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }))
      s.scale.set(6.4, 1.6, 1)
      s.renderOrder = 10
      return s
    }

    // ---------- sky ----------
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(300, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: {},
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `varying vec3 vP;
          void main(){
            float h = vP.y;
            vec3 top = vec3(0.50,0.49,0.82), mid = vec3(0.86,0.70,0.88), low = vec3(1.0,0.85,0.82);
            vec3 c = h > 0.15 ? mix(mid, top, smoothstep(0.15, 0.75, h)) : mix(low, mid, smoothstep(-0.35, 0.15, h));
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    )
    scene.add(sky)

    // sparkles (stars + glitter trails)
    const dot = canvasTex(64, 64, g => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,240,250,0.8)'); r.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = r; g.fillRect(0, 0, 64, 64)
    })
    const starGeo = new THREE.BufferGeometry()
    const starN = 900, starPos = new Float32Array(starN * 3)
    for (let i = 0; i < starN; i++) {
      let x: number, y: number, z: number
      if (i < 500) { // random stars
        const th = Math.random() * Math.PI * 2, ph = Math.random() * 1.1
        x = Math.cos(th) * Math.sin(ph) * 200; y = 30 + Math.cos(ph) * 150; z = Math.sin(th) * Math.sin(ph) * 200
      } else { // two glittery swooshes
        const t = Math.random(), arm = i % 2 ? 1 : -1
        x = arm * (40 + t * 120); y = 50 + Math.sin(t * 3) * 25 + (Math.random() - 0.5) * 6; z = -140 + t * 40 + (Math.random() - 0.5) * 8
      }
      starPos.set([x, y, z], i * 3)
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3))
    const starMat = new THREE.PointsMaterial({ map: dot, size: 2.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xfff0fa, fog: false })
    scene.add(new THREE.Points(starGeo, starMat))

    // clouds
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xf6dcef, emissiveIntensity: 0.12 })
    const cloudGeo = new THREE.SphereGeometry(1, 24, 16)
    const cloud = (s: number) => {
      const g = new THREE.Group()
      const n = 5 + Math.floor(Math.random() * 4)
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(cloudGeo, cloudMat)
        const r = 1 + Math.random() * 1.2
        m.scale.setScalar(r)
        m.position.set((i - n / 2) * 1.3 + Math.random(), Math.random() * 0.8 * r, (Math.random() - 0.5) * 1.8)
        g.add(m)
      }
      g.scale.setScalar(s)
      return g
    }
    const drifting: THREE.Group[] = []
    for (let i = 0; i < 26; i++) { // ring of clouds hugging the island's underside
      const a = (i / 26) * Math.PI * 2
      const c = cloud(1.6 + Math.random() * 1.2)
      c.position.set(Math.cos(a) * 25.5, -7 - Math.random() * 3, Math.sin(a) * 25.5)
      c.rotation.y = -a
      scene.add(c)
    }
    for (let i = 0; i < 18; i++) { // far floating clouds
      const a = Math.random() * Math.PI * 2, d = 55 + Math.random() * 60
      const c = cloud(2.5 + Math.random() * 3)
      c.position.set(Math.cos(a) * d, -22 + Math.random() * 18, Math.sin(a) * d)
      c.userData.speed = 0.02 + Math.random() * 0.03
      scene.add(c); drifting.push(c)
    }
    // rainbow puffs (striped balls, like the photo) + a rainbow arc
    const rainbowTex = canvasTex(512, 256, g => {
      const cols = ['#ff9fb6', '#ffc79a', '#fff09a', '#b6f0b0', '#a6d8ff', '#c8b4ff']
      cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, (i * 256) / cols.length, 512, 256 / cols.length + 1) })
    })
    const rbMat = new THREE.MeshPhysicalMaterial({ map: rainbowTex, roughness: 0.4, clearcoat: 0.6 })
    for (const [x, y, z, s] of [[-30, -6, 8, 5], [32, -7, -2, 6], [-20, -9, -30, 4.5], [24, -8, 26, 4]] as const) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), rbMat)
      b.scale.set(s, s * 0.8, s); b.position.set(x, y, z); scene.add(b)
    }
    const arcCols = [0xff9fb6, 0xffc79a, 0xfff09a, 0xb6f0b0, 0xa6d8ff, 0xc8b4ff]
    arcCols.forEach((c, i) => {
      const a = new THREE.Mesh(new THREE.TorusGeometry(70 - i * 2.2, 1.1, 10, 96, Math.PI), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, fog: false }))
      a.position.set(-10, -20, -150); scene.add(a)
    })

    // ---------- the island ----------
    const ISLAND = 23
    const island = new THREE.Group(); scene.add(island)
    const groundTex = canvasTex(1024, 1024, g => {
      g.fillStyle = '#f7c9dc'; g.fillRect(0, 0, 1024, 1024)
      // soft checker tiles
      for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) if ((i + j) % 2) { g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(i * 32, j * 32, 32, 32) }
      // path ring + entrance path
      g.strokeStyle = '#fff6e9'; g.lineWidth = 70
      g.beginPath(); g.arc(512, 512, 512 * (10.5 / ISLAND), 0, Math.PI * 2); g.stroke()
      g.lineWidth = 6; g.strokeStyle = '#f6c6d8'
      g.beginPath(); g.arc(512, 512, 512 * (10.5 / ISLAND) + 36, 0, Math.PI * 2); g.stroke()
      g.beginPath(); g.arc(512, 512, 512 * (10.5 / ISLAND) - 36, 0, Math.PI * 2); g.stroke()
      // grass edge
      const r = g.createRadialGradient(512, 512, 400, 512, 512, 512)
      r.addColorStop(0, 'rgba(169,229,207,0)'); r.addColorStop(0.75, 'rgba(169,229,207,0.85)'); r.addColorStop(1, 'rgba(150,220,195,1)')
      g.fillStyle = r; g.fillRect(0, 0, 1024, 1024)
    })
    const top = mesh(new THREE.CircleGeometry(ISLAND, 128), new THREE.MeshPhysicalMaterial({ map: groundTex, roughness: 0.7 }), false)
    top.rotation.x = -Math.PI / 2; top.position.y = 0.005; top.receiveShadow = true; top.name = 'ground'
    island.add(top)
    island.add(at(cyl(ISLAND, ISLAND - 0.6, 1.2, toy(C.lav), 128), 0, -0.64, 0))
    const rock = mesh(new THREE.ConeGeometry(ISLAND - 0.6, 16, 64, 4), toy(0xd9c9f5, { roughness: 0.6, clearcoat: 0.2 }), false)
    rock.rotation.x = Math.PI; rock.position.y = -9.2; island.add(rock)
    island.add(at(ring(ISLAND, 0.22, GOLD), 0, 0.05, 0))
    // lollipop trees, lamps, flowers around the edge
    const treeColors = [C.pink, C.mint, C.lav, C.sky]
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + 0.07
      if (Math.abs(((a - Math.PI / 2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.22) continue // keep the front entrance open
      const r = ISLAND - 1.8
      const t = new THREE.Group()
      t.add(at(cyl(0.12, 0.15, 2, toy(C.cream)), 0, 1, 0))
      t.add(at(sph(0.9, toy(treeColors[i % 4])), 0, 2.6, 0))
      t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r)
      island.add(t)
    }
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1b8, emissiveIntensity: 1.6 })
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.PI / 12
      const lamp = new THREE.Group()
      lamp.add(at(cyl(0.08, 0.12, 3, GOLD), 0, 1.5, 0))
      lamp.add(at(sph(0.32, bulbMat, 20), 0, 3.2, 0))
      lamp.position.set(Math.cos(a) * 12.4, 0, Math.sin(a) * 12.4)
      island.add(lamp)
    }

    // ---------- rides ----------
    type Built = { group: THREE.Group; r: number; labelY: number; tick?: (t: number, dt: number) => void }
    const obstacles: { x: number; z: number; r: number; key?: string }[] = []
    const hitTargets: THREE.Object3D[] = []
    const rideInfo: Record<string, { pos: THREE.Vector3; r: number; labelY: number }> = {}

    const panelCols = [C.mint, C.pink, C.sky, C.lav]
    const builders: Record<string, () => Built> = {
      events: () => { // carousel
        const g = new THREE.Group()
        g.add(at(cyl(5.2, 5.4, 0.7, toy(C.pink), 72), 0, 0.35, 0))
        g.add(at(ring(5.3, 0.12, GOLD), 0, 0.72, 0))
        g.add(at(cyl(0.75, 0.9, 6.4, toy(C.pinkDeep)), 0, 3.6, 0))
        for (const y of [1.2, 3.6, 6]) g.add(at(ring(0.85, 0.09, GOLD), 0, y, 0))
        const spin = new THREE.Group(); g.add(spin)
        // canopy
        spin.add(at(cyl(5.8, 5.8, 1.1, toy(C.pink), 72), 0, 7.3, 0))
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2
          const p = mesh(new THREE.BoxGeometry(2.6, 0.9, 0.2), toy(panelCols[i % 4]))
          p.position.set(Math.cos(a) * 5.85, 7.3, Math.sin(a) * 5.85); p.rotation.y = -a + Math.PI / 2
          spin.add(p)
          const h = heart(0.55, GOLD); h.position.set(Math.cos(a) * 6.02, 7.3, Math.sin(a) * 6.02); h.rotation.y = -a + Math.PI / 2
          spin.add(h)
          // scalloped trim
          const s = sph(0.32, GOLD, 16); s.scale.y = 0.6; s.position.set(Math.cos(a + 0.13) * 5.85, 6.7, Math.sin(a + 0.13) * 5.85); spin.add(s)
        }
        spin.add(at(ring(5.85, 0.1, GOLD), 0, 7.85, 0))
        spin.add(at(ring(5.85, 0.1, GOLD), 0, 6.75, 0))
        const roof = mesh(new THREE.ConeGeometry(6.2, 3, 72), toy(C.pink)); roof.position.y = 9.35; spin.add(roof)
        for (let i = 0; i < 12; i++) { // roof stripes
          const a = (i / 12) * Math.PI * 2
          const st = mesh(new THREE.ConeGeometry(6.22, 3, 72, 1, true, a, 0.18), toy(C.cream)); st.position.y = 9.36; spin.add(st)
        }
        spin.add(at(cyl(0.5, 0.5, 0.4, GOLD), 0, 10.9, 0))
        spin.add(at(sph(0.6, toy(C.pink)), 0, 11.5, 0))
        // horses
        const horses: THREE.Group[] = []
        const hCols = [C.lav, C.mint, C.pink]
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2
          const pole = cyl(0.07, 0.07, 6, GOLD, 12); pole.position.set(Math.cos(a) * 3.7, 3.9, Math.sin(a) * 3.7); spin.add(pole)
          const h = horse(hCols[i % 3])
          h.position.set(Math.cos(a) * 3.7, 2.6, Math.sin(a) * 3.7)
          h.rotation.y = -a // face along the circle
          h.userData.phase = i * 1.1
          spin.add(h); horses.push(h)
        }
        return {
          group: g, r: 5.6, labelY: 13,
          tick: (t) => {
            spin.rotation.y = t * 0.35
            horses.forEach(h => { h.position.y = 2.6 + Math.sin(t * 2 + h.userData.phase) * 0.45 })
          },
        }
      },
      'cash-in': () => { // ferris wheel
        const g = new THREE.Group()
        const R = 4.6, cy = 6.2
        for (const z of [-1.2, 1.2]) {
          for (const s of [-1, 1]) { const leg = cyl(0.16, 0.22, 6.8, toy(C.cream), 16); leg.position.set(s * 1.7, 3.1, z); leg.rotation.z = s * 0.27; g.add(leg) }
        }
        g.add(at(mesh(new THREE.BoxGeometry(5, 0.4, 3.2), toy(C.lav)), 0, 0.2, 0))
        const wheel = new THREE.Group(); wheel.position.y = cy; g.add(wheel)
        for (const z of [-0.6, 0.6]) {
          const rim = mesh(new THREE.TorusGeometry(R, 0.13, 12, 80), toy(C.pink)); rim.position.z = z; wheel.add(rim)
          const rim2 = mesh(new THREE.TorusGeometry(R * 0.55, 0.08, 10, 60), GOLD); rim2.position.z = z; wheel.add(rim2)
          for (let i = 0; i < 12; i++) {
            const sp = cyl(0.05, 0.05, R, GOLD, 8); const a = (i / 12) * Math.PI * 2
            sp.position.set(Math.cos(a) * R / 2, Math.sin(a) * R / 2, z); sp.rotation.z = a - Math.PI / 2; wheel.add(sp)
          }
        }
        const hub = cyl(0.5, 0.5, 1.6, GOLD, 24); hub.rotation.x = Math.PI / 2; wheel.add(hub)
        const cabins: THREE.Group[] = []
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2
          const cab = new THREE.Group()
          cab.add(at(cyl(0.55, 0.45, 0.8, toy(panelCols[i % 4]), 24), 0, -0.6, 0))
          cab.add(at(mesh(new THREE.ConeGeometry(0.65, 0.45, 24), toy(C.cream)), 0, -0.02, 0))
          cab.add(at(cyl(0.03, 0.03, 0.4, GOLD, 6), 0, 0.2, 0))
          cab.position.set(Math.cos(a) * R, Math.sin(a) * R, 0)
          wheel.add(cab); cabins.push(cab)
        }
        return { group: g, r: 3.4, labelY: 12.6, tick: (t) => { wheel.rotation.z = t * 0.25; cabins.forEach(c => { c.rotation.z = -t * 0.25 }) } }
      },
      'cash-out': () => { // swing ride
        const g = new THREE.Group()
        g.add(at(cyl(2.2, 2.4, 0.4, toy(C.lav)), 0, 0.2, 0))
        g.add(at(cyl(0.35, 0.5, 6, toy(C.mint)), 0, 3.2, 0))
        g.add(at(ring(0.45, 0.07, GOLD), 0, 2, 0))
        const spin = new THREE.Group(); spin.position.y = 6.3; g.add(spin)
        spin.add(at(cyl(2.8, 2.8, 0.45, toy(C.pink), 48), 0, 0, 0))
        spin.add(at(ring(2.8, 0.08, GOLD), 0, -0.24, 0))
        const cap = mesh(new THREE.ConeGeometry(3.1, 1.8, 48), toy(C.mint)); cap.position.y = 1.1; spin.add(cap)
        spin.add(at(sph(0.3, GOLD), 0, 2.1, 0))
        const swings: THREE.Group[] = []
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2
          const pivot = new THREE.Group(); pivot.position.set(Math.cos(a) * 2.5, -0.2, Math.sin(a) * 2.5); pivot.rotation.y = -a
          const arm = new THREE.Group(); pivot.add(arm)
          arm.add(at(cyl(0.025, 0.025, 2.6, GOLD, 6), 0, -1.3, 0))
          arm.add(at(mesh(new THREE.BoxGeometry(0.5, 0.12, 0.45), toy(panelCols[i % 4])), 0, -2.65, 0))
          spin.add(pivot); swings.push(arm)
        }
        return {
          group: g, r: 3, labelY: 10.6,
          tick: (t) => { spin.rotation.y = -t * 0.9; const out = 0.55 + Math.sin(t * 0.5) * 0.1; swings.forEach(s => { s.rotation.z = out }) },
        }
      },
      leads: () => { // ticket booth
        const g = new THREE.Group()
        g.add(at(mesh(new THREE.BoxGeometry(2.6, 2.6, 2), toy(C.cream)), 0, 1.3, 0))
        g.add(at(mesh(new THREE.BoxGeometry(1.6, 0.9, 0.1), toy(C.sky, { transmission: 0.3 })), 0, 1.6, 1.01))
        g.add(at(mesh(new THREE.BoxGeometry(1.8, 0.12, 0.4), toy(C.pinkDeep)), 0, 1.1, 1.15))
        for (let i = 0; i < 6; i++) { // striped awning
          const s = mesh(new THREE.BoxGeometry(0.5, 0.08, 1.3), toy(i % 2 ? C.white : C.pink)); s.position.set(-1.25 + i * 0.5, 2.55, 1.35); s.rotation.x = 0.35; g.add(s)
        }
        g.add(at(mesh(new THREE.ConeGeometry(2.1, 1.4, 4), toy(C.pink)), 0, 3.3, 0)).rotation.y = Math.PI / 4
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.6), new THREE.MeshBasicMaterial({
          map: canvasTex(512, 140, c => { c.fillStyle = '#f08fb3'; roundRect(c, 4, 4, 504, 132, 40); c.fill(); c.fillStyle = '#fff'; c.font = '700 74px Poppins, Arial'; c.textAlign = 'center'; c.fillText('TICKETS', 256, 96) }),
          transparent: true,
        }))
        sign.position.set(0, 4.25, 0.3); g.add(sign)
        return { group: g, r: 1.9, labelY: 5.8 }
      },
      customers: () => { // teacups
        const g = new THREE.Group()
        g.add(at(cyl(3.3, 3.4, 0.4, toy(C.mint), 64), 0, 0.2, 0))
        g.add(at(ring(3.35, 0.09, GOLD), 0, 0.4, 0))
        const plate = new THREE.Group(); plate.position.y = 0.42; g.add(plate)
        const pts = [[0, 0], [0.55, 0.02], [0.9, 0.25], [1.05, 0.65], [1.1, 1.0]].map(([x, y]) => new THREE.Vector2(x, y))
        const cups: THREE.Group[] = []
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2
          const cup = new THREE.Group()
          cup.add(mesh(new THREE.LatheGeometry(pts, 48), toy([C.pink, C.lav, C.sky][i], { side: THREE.DoubleSide })))
          cup.add(at(ring(1.1, 0.06, GOLD), 0, 1.0, 0))
          const hd = mesh(new THREE.TorusGeometry(0.3, 0.07, 10, 24, Math.PI * 1.3), toy(C.cream)); hd.position.set(1.15, 0.55, 0); hd.rotation.z = -Math.PI / 2 - 0.3; cup.add(hd)
          cup.position.set(Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9)
          plate.add(cup); cups.push(cup)
        }
        return { group: g, r: 3.4, labelY: 4.2, tick: (t) => { plate.rotation.y = t * 0.4; cups.forEach((c, i) => { c.rotation.y = -t * (1.2 + i * 0.3) }) } }
      },
      content: () => { // hot-air balloon
        const g = new THREE.Group()
        g.add(at(cyl(0.9, 1, 0.3, toy(C.lav)), 0, 0.15, 0))
        g.add(at(cyl(0.08, 0.08, 1.6, GOLD, 8), 0, 0.9, 0))
        const float = new THREE.Group(); g.add(float)
        const stripes = canvasTex(1024, 256, c => {
          const cols = ['#f7b8cc', '#fff3e6', '#a9e5cf', '#fff3e6', '#c8b8f3', '#fff3e6']
          for (let i = 0; i < 12; i++) { c.fillStyle = cols[i % cols.length]; c.fillRect(i * (1024 / 12), 0, 1024 / 12 + 1, 256) }
        })
        const bal = mesh(new THREE.SphereGeometry(2.1, 48, 32), new THREE.MeshPhysicalMaterial({ map: stripes, roughness: 0.4, clearcoat: 0.8 }))
        bal.scale.set(1, 1.2, 1); bal.position.y = 7.2; float.add(bal)
        const neck = mesh(new THREE.ConeGeometry(1.1, 1.4, 32, 1, true), toy(C.pink, { side: THREE.DoubleSide })); neck.rotation.x = Math.PI; neck.position.y = 4.6; float.add(neck)
        float.add(at(mesh(new THREE.BoxGeometry(1.1, 0.8, 1.1), toy(0xe8c39e, { clearcoat: 0.2, roughness: 0.7 })), 0, 3.1, 0))
        float.add(at(ring(0.6, 0.06, GOLD), 0, 3.5, 0))
        for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) float.add(at(cyl(0.02, 0.02, 1.0, GOLD, 4), x, 3.95, z))
        const rope = cyl(0.015, 0.015, 1.6, toy(C.cream), 4); rope.position.y = 2.1; g.add(rope)
        return { group: g, r: 1.4, labelY: 10.6, tick: (t) => { float.position.y = Math.sin(t * 0.9) * 0.35; float.rotation.y = Math.sin(t * 0.3) * 0.2 } }
      },
      tasks: () => { // clock tower
        const g = new THREE.Group()
        g.add(at(mesh(new THREE.BoxGeometry(2.4, 0.5, 2.4), toy(C.pink)), 0, 0.25, 0))
        g.add(at(mesh(new THREE.BoxGeometry(1.9, 6.5, 1.9), toy(C.lav)), 0, 3.5, 0))
        g.add(at(mesh(new THREE.BoxGeometry(2.2, 0.25, 2.2), GOLD), 0, 6.8, 0))
        const roof = mesh(new THREE.ConeGeometry(1.75, 2.4, 4), toy(C.pink)); roof.rotation.y = Math.PI / 4; roof.position.y = 8.1; g.add(roof)
        g.add(at(sph(0.25, GOLD), 0, 9.4, 0))
        const clockCanvas = document.createElement('canvas'); clockCanvas.width = clockCanvas.height = 256
        const clockTex = new THREE.CanvasTexture(clockCanvas); clockTex.colorSpace = THREE.SRGBColorSpace
        const drawClock = () => {
          const c = clockCanvas.getContext('2d')!, now = new Date()
          c.clearRect(0, 0, 256, 256)
          c.fillStyle = '#fff8ef'; c.beginPath(); c.arc(128, 128, 120, 0, Math.PI * 2); c.fill()
          c.lineWidth = 12; c.strokeStyle = '#e9c46a'; c.stroke()
          c.fillStyle = '#f08fb3'
          for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.beginPath(); c.arc(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92, i % 3 ? 5 : 9, 0, Math.PI * 2); c.fill() }
          const hand = (a: number, len: number, w: number, col: string) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + Math.sin(a) * len, 128 - Math.cos(a) * len); c.stroke() }
          const h = now.getHours() % 12, m = now.getMinutes()
          hand(((h + m / 60) / 12) * Math.PI * 2, 55, 10, '#6b4a7a'); hand((m / 60) * Math.PI * 2, 82, 6, '#6b4a7a')
          c.fillStyle = '#e9c46a'; c.beginPath(); c.arc(128, 128, 10, 0, Math.PI * 2); c.fill()
          clockTex.needsUpdate = true
        }
        drawClock()
        const faceMat = new THREE.MeshBasicMaterial({ map: clockTex, transparent: true })
        for (let i = 0; i < 4; i++) {
          const f = new THREE.Mesh(new THREE.CircleGeometry(0.8, 48), faceMat)
          const a = (i / 4) * Math.PI * 2
          f.position.set(Math.sin(a) * 0.96, 5.6, Math.cos(a) * 0.96); f.rotation.y = a; g.add(f)
          const fr = mesh(new THREE.TorusGeometry(0.82, 0.07, 10, 48), GOLD); fr.position.copy(f.position); fr.rotation.y = a; g.add(fr)
        }
        let last = 0
        return { group: g, r: 1.7, labelY: 11, tick: (t) => { if (t - last > 20) { last = t; drawClock() } } }
      },
      approvals: () => { // castle gate
        const g = new THREE.Group()
        const wallShape = new THREE.Shape()
        wallShape.moveTo(-2.4, 0); wallShape.lineTo(2.4, 0); wallShape.lineTo(2.4, 4.2); wallShape.lineTo(-2.4, 4.2); wallShape.lineTo(-2.4, 0)
        const arch = new THREE.Path(); arch.moveTo(-1, 0); arch.lineTo(-1, 2); arch.absarc(0, 2, 1, Math.PI, 0, true); arch.lineTo(1, 0); arch.lineTo(-1, 0)
        wallShape.holes.push(arch)
        const wallGeo = new THREE.ExtrudeGeometry(wallShape, { depth: 1.2, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 3, curveSegments: 24 })
        wallGeo.translate(0, 0, -0.6)
        g.add(mesh(wallGeo, toy(C.cream)))
        for (let i = 0; i < 5; i++) g.add(at(mesh(new THREE.BoxGeometry(0.55, 0.55, 1.3), toy(C.cream)), -2 + i, 4.5, 0))
        const hg = heart(0.9, toy(C.pinkDeep)); hg.position.set(0, 3.25, 0.72); g.add(hg)
        const flags: THREE.Mesh[] = []
        for (const s of [-1, 1]) {
          g.add(at(cyl(1.05, 1.15, 6.4, toy(C.pink)), s * 2.9, 3.2, 0))
          g.add(at(ring(1.08, 0.08, GOLD), s * 2.9, 6.3, 0))
          g.add(at(mesh(new THREE.ConeGeometry(1.35, 2.6, 40), toy(C.lav)), s * 2.9, 7.7, 0))
          g.add(at(cyl(0.03, 0.03, 1.2, GOLD, 6), s * 2.9, 9.4, 0))
          const flag = mesh(new THREE.PlaneGeometry(0.8, 0.45, 8, 1), toy(C.mint, { side: THREE.DoubleSide }), false)
          flag.geometry.translate(0.4, 0, 0); flag.position.set(s * 2.9, 9.75, 0); g.add(flag); flags.push(flag)
          const win = heart(0.35, GOLD); win.position.set(s * 2.9, 4.6, 1.12); g.add(win)
        }
        return {
          group: g, r: 3.8, labelY: 11.4,
          tick: (t) => flags.forEach((f, i) => { f.rotation.y = Math.sin(t * 3 + i) * 0.35 }),
        }
      },
      employees: () => { // robot booth
        const g = new THREE.Group()
        g.add(at(cyl(1.6, 1.7, 0.4, toy(C.sky)), 0, 0.2, 0))
        g.add(at(ring(1.65, 0.07, GOLD), 0, 0.4, 0))
        const bot = new THREE.Group(); bot.position.y = 0.4; g.add(bot)
        bot.add(at(capsule(0.75, 0.9, toy(C.mint)), 0, 1.4, 0))
        bot.add(at(sph(0.85, toy(C.white)), 0, 3.0, 0))
        const visor = sph(0.62, toy(C.ink, { roughness: 0.15 })); visor.scale.set(1, 0.6, 0.6); visor.position.set(0, 3.0, 0.45); bot.add(visor)
        const eyeM = new THREE.MeshBasicMaterial({ color: 0x9ff7e0 })
        for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), eyeM); e.position.set(s * 0.22, 3.05, 0.83); bot.add(e) }
        bot.add(at(cyl(0.03, 0.03, 0.6, GOLD, 6), 0, 4.0, 0))
        const ant = sph(0.14, new THREE.MeshStandardMaterial({ color: C.pinkDeep, emissive: C.pinkDeep, emissiveIntensity: 1 }), 16); ant.position.y = 4.35; bot.add(ant)
        for (const s of [-1, 1]) { const ear = cyl(0.2, 0.2, 0.2, toy(C.pink), 20); ear.rotation.z = Math.PI / 2; ear.position.set(s * 0.88, 3, 0); bot.add(ear) }
        const armL = new THREE.Group(); armL.position.set(-0.9, 2, 0); bot.add(armL)
        armL.add(at(capsule(0.16, 0.7, toy(C.white)), 0, -0.4, 0))
        const armR = new THREE.Group(); armR.position.set(0.9, 2, 0); bot.add(armR)
        armR.add(at(capsule(0.16, 0.7, toy(C.white)), 0, -0.4, 0))
        armL.rotation.z = -0.25
        return {
          group: g, r: 1.8, labelY: 6.2,
          tick: (t) => { armR.rotation.z = 2.4 + Math.sin(t * 5) * 0.5; bot.rotation.y = Math.sin(t * 0.7) * 0.3; ant.scale.setScalar(1 + Math.sin(t * 6) * 0.15) },
        }
      },
      vault: () => { // treasure chest
        const g = new THREE.Group()
        g.add(at(cyl(1.9, 2, 0.3, toy(C.lav)), 0, 0.15, 0))
        g.add(at(mesh(new THREE.BoxGeometry(2.6, 1.5, 1.7), toy(C.pinkDeep)), 0, 1.05, 0))
        for (const x of [-0.9, 0.9]) g.add(at(mesh(new THREE.BoxGeometry(0.2, 1.55, 1.75), GOLD), x, 1.05, 0))
        const lidPivot = new THREE.Group(); lidPivot.position.set(0, 1.8, -0.85); g.add(lidPivot)
        const lid = mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.6, 32, 1, false, 0, Math.PI), toy(C.pink))
        lid.rotation.z = Math.PI / 2; lid.position.z = 0.85; lidPivot.add(lid)
        const coinM = new THREE.MeshStandardMaterial({ color: 0xffd76a, metalness: 0.8, roughness: 0.25, emissive: 0x7a5a10, emissiveIntensity: 0.4 })
        for (let i = 0; i < 14; i++) {
          const c = mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 20), coinM, false)
          c.position.set((Math.random() - 0.5) * 2, 1.85 + Math.random() * 0.25, (Math.random() - 0.5) * 1.2)
          c.rotation.set(Math.random(), Math.random(), Math.random()); g.add(c)
        }
        const gem = mesh(new THREE.OctahedronGeometry(0.4), new THREE.MeshPhysicalMaterial({ color: 0xc8b8f3, transmission: 0.6, roughness: 0.05, thickness: 0.5, clearcoat: 1 }))
        gem.position.set(0, 2.6, 0); g.add(gem)
        return { group: g, r: 2, labelY: 5, tick: (t) => { lidPivot.rotation.x = -1.1 - Math.sin(t * 1.3) * 0.12; gem.rotation.y = t; gem.position.y = 2.6 + Math.sin(t * 2) * 0.15 } }
      },
      admin: () => { // control tower
        const g = new THREE.Group()
        g.add(at(cyl(1.4, 1.6, 0.4, toy(C.pink)), 0, 0.2, 0))
        g.add(at(cyl(0.55, 0.85, 7, toy(C.cream)), 0, 3.9, 0))
        for (const y of [2, 4, 6]) g.add(at(ring(0.7, 0.07, GOLD), 0, y, 0))
        g.add(at(cyl(1.5, 1.1, 0.4, toy(C.lav)), 0, 7.5, 0))
        g.add(at(cyl(1.4, 1.4, 1.1, new THREE.MeshPhysicalMaterial({ color: C.sky, transmission: 0.5, roughness: 0.05, thickness: 0.3, clearcoat: 1 })), 0, 8.25, 0))
        g.add(at(mesh(new THREE.SphereGeometry(1.5, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), toy(C.pink)), 0, 8.8, 0))
        const light = sph(0.25, new THREE.MeshStandardMaterial({ color: 0xff8fb8, emissive: 0xff6fa5, emissiveIntensity: 2 }), 16); light.position.y = 10.5; g.add(light)
        g.add(at(cyl(0.04, 0.04, 0.9, GOLD, 6), 0, 10, 0))
        return { group: g, r: 1.6, labelY: 12.2, tick: (t) => { light.visible = Math.sin(t * 4) > -0.3 } }
      },
    }

    function horse(color: number) {
      const h = new THREE.Group()
      const body = capsule(0.42, 1.1, toy(color)); body.rotation.z = Math.PI / 2; h.add(body)
      const neck = capsule(0.25, 0.6, toy(color)); neck.position.set(0.75, 0.45, 0); neck.rotation.z = -0.6; h.add(neck)
      const head = capsule(0.24, 0.45, toy(color)); head.position.set(1.05, 0.8, 0); head.rotation.z = Math.PI / 2 - 0.4; h.add(head)
      for (const s of [-1, 1]) { const ear = mesh(new THREE.ConeGeometry(0.08, 0.22, 10), toy(color)); ear.position.set(0.95, 1.12, s * 0.1); h.add(ear) }
      const mane = capsule(0.12, 0.7, GOLD); mane.position.set(0.68, 0.72, 0); mane.rotation.z = -0.7; h.add(mane)
      const tail = capsule(0.1, 0.55, GOLD); tail.position.set(-1.0, 0.05, 0); tail.rotation.z = 0.9; h.add(tail)
      const saddle = mesh(new THREE.BoxGeometry(0.6, 0.12, 0.85), toy(C.sky)); saddle.position.set(-0.05, 0.42, 0); h.add(saddle)
      for (const [x, s, k] of [[0.5, 1, 0.5], [0.5, -1, 0.9], [-0.55, 1, -0.4], [-0.55, -1, -0.7]] as const) {
        const leg = capsule(0.09, 0.55, toy(color)); leg.position.set(x, -0.5, s * 0.2); leg.rotation.z = k * 0.6; h.add(leg)
        const hoof = sph(0.1, GOLD, 12); hoof.position.set(x + Math.sin(k * 0.6) * 0.38, -0.85, s * 0.2); h.add(hoof)
      }
      return h
    }

    const ticks: ((t: number, dt: number) => void)[] = []
    const place = (key: string, x: number, z: number) => {
      const b = builders[key]?.()
      if (!b) return
      b.group.position.set(x, 0, z)
      if (x || z) b.group.rotation.y = Math.atan2(-x, -z) + Math.PI // face the middle
      b.group.traverse(o => { o.userData.key = key })
      scene.add(b.group)
      const lab = label(`${EMOJI[key] ?? ''} ${byKey[key]?.label ?? key}`.trim())
      lab.position.set(x, b.labelY, z); lab.userData.key = key; scene.add(lab)
      hitTargets.push(b.group, lab)
      obstacles.push({ x, z, r: b.r, key })
      rideInfo[key] = { pos: new THREE.Vector3(x, 0, z), r: b.r, labelY: b.labelY }
      if (b.tick) ticks.push(b.tick)
    }
    if (byKey.events) place('events', 0, 0)
    const ringKeys = RING_ORDER.filter(k => byKey[k])
    const RING_R = 16.5
    ringKeys.forEach((k, i) => {
      const a0 = Math.PI / 2 + 0.55, span = Math.PI * 2 - 1.1
      const a = ringKeys.length === 1 ? Math.PI * 1.5 : a0 + (span * i) / (ringKeys.length - 1)
      place(k, Math.cos(a) * RING_R, Math.sin(a) * RING_R)
    })
    // lamps are small obstacles too
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + Math.PI / 12; obstacles.push({ x: Math.cos(a) * 12.4, z: Math.sin(a) * 12.4, r: 0.35 }) }

    // ---------- the girl ----------
    const girl = new THREE.Group()
    const body = new THREE.Group(); girl.add(body)
    const SKIN = toy(C.skin, { clearcoat: 0.5, roughness: 0.45 })
    const WHITE = toy(0xfbf8f6, { clearcoat: 0.6, roughness: 0.4 })
    const PINK = toy(C.hair, { clearcoat: 1, clearcoatRoughness: 0.08, roughness: 0.25 })
    const legs: THREE.Group[] = [], arms: THREE.Group[] = []
    for (const s of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(s * 0.15, 0.95, 0); body.add(leg); legs.push(leg)
      leg.add(at(cyl(0.085, 0.075, 0.72, SKIN, 20), 0, -0.4, 0))
      const shoe = capsule(0.14, 0.22, WHITE); shoe.rotation.x = Math.PI / 2; shoe.position.set(0, -0.82, 0.07); shoe.scale.set(1, 1, 0.85); leg.add(shoe)
      leg.add(at(ring(0.13, 0.025, toy(0xf3d9e3)), 0, -0.72, 0.02))
    }
    body.add(at(cyl(0.3, 0.33, 0.3, WHITE, 32), 0, 1.0, 0)) // shorts
    body.add(at(ring(0.335, 0.025, PINK), 0, 0.86, 0))
    const sDot = sph(0.035, PINK, 10); sDot.position.set(-0.12, 1.08, 0.3); body.add(sDot)
    const sDot2 = sph(0.035, PINK, 10); sDot2.position.set(0.12, 1.08, 0.3); body.add(sDot2)
    body.add(at(cyl(0.22, 0.25, 0.1, SKIN, 32), 0, 1.19, 0)) // midriff
    body.add(at(cyl(0.25, 0.3, 0.5, WHITE, 32), 0, 1.48, 0)) // cropped hoodie
    body.add(at(ring(0.3, 0.03, PINK), 0, 1.24, 0))
    const hood = sph(0.27, WHITE, 24); hood.scale.set(1.1, 0.7, 0.8); hood.position.set(0, 1.74, -0.18); body.add(hood)
    for (const s of [-1, 1]) { body.add(at(cyl(0.012, 0.012, 0.22, toy(0xf3d9e3), 6), s * 0.06, 1.58, 0.28)); body.add(at(sph(0.025, PINK, 8), s * 0.06, 1.46, 0.28)) }
    for (const s of [-1, 1]) {
      const arm = new THREE.Group(); arm.position.set(s * 0.32, 1.66, 0); body.add(arm); arms.push(arm)
      const sl = capsule(0.1, 0.45, WHITE); sl.position.y = -0.3; arm.add(sl)
      arm.add(at(ring(0.105, 0.025, PINK), 0, -0.5, 0))
      arm.add(at(sph(0.08, SKIN, 16), 0, -0.62, 0))
      arm.rotation.z = s * 0.12
    }
    const head = new THREE.Group(); head.position.y = 2.15; body.add(head)
    const skull = sph(0.42, SKIN, 40); skull.scale.set(1, 0.96, 0.95); head.add(skull)
    const hairTop = mesh(new THREE.SphereGeometry(0.455, 48, 24, 0, Math.PI * 2, 0, 1.25), PINK); hairTop.position.y = 0.02; head.add(hairTop)
    const hairBack = mesh(new THREE.SphereGeometry(0.47, 48, 24, Math.PI / 2 + 0.75, Math.PI * 2 - 1.5, 0.5, 1.75), PINK); head.add(hairBack)
    hairBack.scale.set(1, 1.02, 1)
    const fringe = mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.16, 32, 1, true, -0.95, 1.9), PINK); fringe.position.y = 0.06; fringe.scale.z = 0.98; head.add(fringe)
    // headphones
    for (const s of [-1, 1]) {
      const cup = sph(0.18, PINK, 28); cup.scale.set(0.65, 1, 1); cup.position.set(s * 0.5, -0.02, 0); head.add(cup)
      const r = mesh(new THREE.TorusGeometry(0.15, 0.03, 10, 32), toy(C.yellow)); r.rotation.y = Math.PI / 2; r.position.set(s * 0.46, -0.02, 0); head.add(r)
    }
    const band = mesh(new THREE.TorusGeometry(0.52, 0.035, 10, 48, Math.PI), PINK); band.position.y = -0.02; band.rotation.y = Math.PI / 2; band.rotation.x = 0; head.add(band)
    band.rotation.set(0, Math.PI / 2, 0)
    // face
    const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x1d1620, roughness: 0.1, clearcoat: 1 })
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), eyeM); e.scale.set(1, 1.25, 0.6); e.position.set(s * 0.14, -0.04, 0.39); head.add(e)
      const ch = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: 0xf7a8c0, transparent: true, opacity: 0.55 }))
      ch.scale.set(1, 0.55, 0.3); ch.position.set(s * 0.22, -0.14, 0.36); head.add(ch)
    }
    const nose = sph(0.03, PINK, 10); nose.position.set(0, -0.11, 0.41); head.add(nose)
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 16, Math.PI), new THREE.MeshBasicMaterial({ color: 0x8a4a5e }))
    smile.rotation.z = Math.PI; smile.position.set(0, -0.19, 0.395); head.add(smile)
    girl.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true })
    girl.scale.setScalar(1.75)
    girl.position.set(0, 0, 10.5)
    scene.add(girl)
    // her soft shadow blob (helps on phones) + the tap marker
    const marker = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.75, 40), new THREE.MeshBasicMaterial({ color: 0xf08fb3, transparent: true, opacity: 0 }))
    marker.rotation.x = -Math.PI / 2; marker.position.y = 0.03; scene.add(marker)

    // ---------- walking ----------
    const target = new THREE.Vector3().copy(girl.position)
    let goal: string | null = null
    let walking = false, running = false, yaw = 0, walkT = 0, markerT = 0, stuck = 0
    const SPEED = 6.5, RUN_SPEED = 14
    const clampIsland = (v: THREE.Vector3) => { const d = Math.hypot(v.x, v.z); if (d > ISLAND - 2.2) { v.x *= (ISLAND - 2.2) / d; v.z *= (ISLAND - 2.2) / d } return v }

    const walkTo = (p: THREE.Vector3, rideKey: string | null, run = false) => {
      target.copy(clampIsland(p.clone())); target.y = 0
      goal = rideKey; walking = true; running = run; stuck = 0
      setActive(null)
      marker.position.set(target.x, 0.03, target.z); markerT = 1
    }
    const goToRide = (key: string, run = false) => {
      const info = rideInfo[key]; if (!info) return
      const from = new THREE.Vector3(girl.position.x - info.pos.x, 0, girl.position.z - info.pos.z)
      // approach from the side facing the middle of the park (paths are there)
      const toCenter = new THREE.Vector3(-info.pos.x, 0, -info.pos.z)
      const dir = (toCenter.lengthSq() > 1 ? toCenter : from).normalize()
      if (from.lengthSq() > 0.01 && toCenter.lengthSq() > 1) dir.lerp(from.normalize(), 0.35).normalize()
      walkTo(info.pos.clone().add(dir.multiplyScalar(info.r + 1.4)), key, run)
    }
    goRef.current = goToRide

    const step = (dt: number) => {
      if (!walking) return
      const pos = girl.position
      const to = new THREE.Vector3(target.x - pos.x, 0, target.z - pos.z)
      const dist = to.length()
      if (dist < 0.15) {
        walking = false; running = false
        if (goal) {
          const info = rideInfo[goal]
          yaw = Math.atan2(info.pos.x - pos.x, info.pos.z - pos.z)
          setActive(goal)
        }
        return
      }
      to.normalize()
      const move = Math.min(dist, (running ? RUN_SPEED : SPEED) * dt)
      const next = pos.clone().addScaledVector(to, move)
      // slide around rides / lamps
      for (const o of obstacles) {
        const dx = next.x - o.x, dz = next.z - o.z, d = Math.hypot(dx, dz), min = o.r + 0.55
        if (d < min) {
          if (goal && o.key === goal && Math.hypot(target.x - o.x, target.z - o.z) < min + 0.3) { target.set(next.x, 0, next.z) }
          const nx = dx / (d || 1), nz = dz / (d || 1)
          next.x = o.x + nx * min; next.z = o.z + nz * min
        }
      }
      clampIsland(next)
      const moved = Math.hypot(next.x - pos.x, next.z - pos.z)
      stuck = moved < move * 0.15 ? stuck + dt : 0
      if (stuck > 0.6) { target.set(pos.x, 0, pos.z) } // give up rather than jitter
      if (moved > 0.0001) yaw = Math.atan2(next.x - pos.x, next.z - pos.z)
      pos.x = next.x; pos.z = next.z
      walkT += dt * (running ? 15 : 9)
      musicRef.current?.step(walkT)
    }

    // ---------- tapping ----------
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
    let downX = 0, downY = 0, downT = 0, lastTapT = 0, lastTapX = 0, lastTapY = 0
    const onDown = (e: PointerEvent) => { downX = e.clientX; downY = e.clientY; downT = performance.now() }
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 7 || performance.now() - downT > 600) return // that was a drag
      // A second tap close in time and place = double tap → run. (The first tap already started a walk.)
      const now = performance.now()
      const run = now - lastTapT < 350 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 40
      lastTapT = run ? 0 : now; lastTapX = e.clientX; lastTapY = e.clientY
      const rect = renderer.domElement.getBoundingClientRect()
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      const hit = ray.intersectObjects(hitTargets, true)[0]
      const key = hit?.object.userData.key as string | undefined
      if (key) { goToRide(key, run); return }
      const g = ray.intersectObject(top)[0]
      if (g) walkTo(g.point, null, run)
    }
    renderer.domElement.addEventListener('pointerdown', onDown)
    renderer.domElement.addEventListener('pointerup', onUp)

    // ---------- loop ----------
    const clock = new THREE.Clock()
    let raf = 0, visible = true
    const prevGirl = girl.position.clone()
    const proj = new THREE.Vector3()
    const loop = () => {
      raf = requestAnimationFrame(loop)
      if (!visible || document.hidden) { clock.getDelta(); return }
      const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime
      ticks.forEach(f => f(t, dt))
      step(dt)
      // girl animation
      let dy = yaw - girl.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy))
      girl.rotation.y += dy * Math.min(1, dt * 10)
      const sw = walking ? Math.sin(walkT) : 0
      const k = walking ? (running ? 1.6 : 1) : 0
      legs[0].rotation.x += (sw * 0.6 * k - legs[0].rotation.x) * 0.3
      legs[1].rotation.x += (-sw * 0.6 * k - legs[1].rotation.x) * 0.3
      arms[0].rotation.x += (-sw * 0.55 * k - arms[0].rotation.x) * 0.3
      arms[1].rotation.x += (sw * 0.55 * k - arms[1].rotation.x) * 0.3
      body.rotation.x += ((running ? 0.18 : 0) - body.rotation.x) * 0.2
      body.position.y = walking ? Math.abs(Math.sin(walkT)) * (running ? 0.16 : 0.06) : Math.sin(t * 2) * 0.012
      head.rotation.z = walking ? Math.sin(walkT) * 0.04 : Math.sin(t * 0.8) * 0.05
      // marker pulse
      if (markerT > 0) { markerT = Math.max(0, markerT - dt * 0.9); (marker.material as THREE.MeshBasicMaterial).opacity = markerT; marker.scale.setScalar(1 + (1 - markerT) * 0.8) }
      // follow cam: move target + camera by how far she moved
      const d = girl.position.clone().sub(prevGirl); prevGirl.copy(girl.position)
      const want = new THREE.Vector3(girl.position.x, 2.2, girl.position.z)
      const lerp = want.sub(controls.target).multiplyScalar(Math.min(1, dt * 3))
      controls.target.add(lerp); camera.position.add(lerp)
      void d
      drifting.forEach(c => { c.position.x += c.userData.speed; if (c.position.x > 130) c.position.x = -130 })
      starMat.opacity = 0.75 + Math.sin(t * 1.5) * 0.2
      controls.update()
      renderer.render(scene, camera)
      // bubble follows its ride
      const b = bubbleRef.current
      if (b && b.dataset.key) {
        const info = rideInfo[b.dataset.key]
        if (info) {
          proj.set(info.pos.x, info.labelY + 1.2, info.pos.z).project(camera)
          const x = (proj.x * 0.5 + 0.5) * W(), y = (-proj.y * 0.5 + 0.5) * H()
          const cx = Math.max(130, Math.min(W() - 130, x)), cy = Math.max(170, Math.min(H() - 20, y))
          b.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -100%)`
          b.style.opacity = proj.z < 1 ? '1' : '0'
        }
      }
    }
    loop()
    setReady(true)

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting })
    io.observe(host)
    const ro = new ResizeObserver(() => { renderer.setSize(W(), H()); camera.aspect = W() / H(); camera.updateProjectionMatrix() })
    ro.observe(host)

    return () => {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onDown)
      renderer.domElement.removeEventListener('pointerup', onUp)
      controls.dispose()
      scene.traverse(o => {
        const m = o as THREE.Mesh
        m.geometry?.dispose?.()
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
        mats.forEach(x => { (x as THREE.MeshBasicMaterial).map?.dispose(); x.dispose() })
      })
      envTex.dispose(); pmrem.dispose(); renderer.dispose()
      host.removeChild(renderer.domElement)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => () => musicRef.current?.stop(), [])
  const toggleSound = () => {
    if (!musicRef.current) musicRef.current = new MusicBox()
    if (sound) musicRef.current.stop(); else musicRef.current.start()
    setSound(!sound)
  }

  const ride = active ? byKey[active] : null
  return (
    <div className="park">
      <div ref={mount} className="park-canvas" aria-label="3D park. Tap a ride to visit that section." />
      {!ready ? <div className="park-loading">Building your park…</div> : null}

      <div className="park-top">
        <div className="park-hello">
          <img src="/icons/logo-mark-white.png" alt="43 Office" />
          <span>Hi {name}! Tap a ride to visit.</span>
        </div>
        <div className="park-btns">
          <button className="park-btn" onClick={() => setMenu(m => !m)} aria-expanded={menu}>☰ Rides</button>
          <button className="park-btn" onClick={toggleSound} aria-pressed={sound} title={sound ? 'Sound off' : 'Sound on'}>{sound ? '🔊' : '🔈'}</button>
          <a className="park-btn solid" href="/">📊 Dashboard</a>
        </div>
      </div>

      {menu ? (
        <div className="park-menu">
          {rides.map(r => (
            <button key={r.key} onClick={() => { setMenu(false); goRef.current(r.key) }}>
              <span>{EMOJI[r.key]}</span><b>{r.label}</b><small>{r.line}</small>
            </button>
          ))}
        </div>
      ) : null}

      <div ref={bubbleRef} className={`park-bubble${ride ? ' on' : ''}`} data-key={active ?? ''}>
        {ride ? (
          <>
            <p className="pb-title"><span>{EMOJI[ride.key]}</span>{ride.label}</p>
            <p className="pb-line">{ride.line}</p>
            {ride.sub ? <p className="pb-sub">{ride.sub}</p> : null}
            <a href={ride.href} className="pb-open">Open ›</a>
          </>
        ) : null}
      </div>

      <p className="park-hint">Tap to walk · double-tap to run · tap a ride to visit · drag to look around</p>
    </div>
  )
}

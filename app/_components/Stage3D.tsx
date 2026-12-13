'use client'
// The 3D event stage on the Dashboard. It builds up as the event progresses:
//   0%   empty floor        20% truss frame     40% lights rig
//   60%  LED screens        80% crowd           100% fireworks + confetti
// Plain three.js, low-poly, in the app colours. Drag to rotate. Pauses when off-screen.
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export type StageEventView = {
  name: string; date: string; pct: number
  tasks: [number, number]; pay: [number, number]; ms: [number, number]
}

const ORANGE = 0xff7a1a, PURPLE = 0x8b5cf6, INK = 0x16161a
const TIERS = [
  { at: 20, label: 'Truss frame' },
  { at: 40, label: 'Lights rig' },
  { at: 60, label: 'LED screens' },
  { at: 80, label: 'Crowd' },
  { at: 100, label: 'Fireworks' },
]

export default function Stage3D({ events }: { events: StageEventView[] }) {
  const [idx, setIdx] = useState(0)
  const ev = events[idx]
  const mount = useRef<HTMLDivElement>(null)
  const api = useRef<{ setProgress: (pct: number, name: string) => void } | null>(null)

  // Build the scene once.
  useEffect(() => {
    const host = mount.current
    if (!host) return
    const w = () => host.clientWidth, h = () => host.clientHeight

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(w(), h())
    host.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.fog = new THREE.Fog(0x0e0e10, 22, 48)
    const camera = new THREE.PerspectiveCamera(42, w() / h(), 0.1, 200)
    camera.position.set(9, 7, 15)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.set(0, 2.2, 0)
    controls.enableDamping = true
    controls.enablePan = false
    controls.minDistance = 9
    controls.maxDistance = 26
    controls.maxPolarAngle = Math.PI * 0.47
    controls.autoRotate = true
    controls.autoRotateSpeed = 0.6

    scene.add(new THREE.HemisphereLight(0xffffff, 0x222233, 1.1))
    const sun = new THREE.DirectionalLight(0xffffff, 1.4)
    sun.position.set(6, 12, 8)
    scene.add(sun)

    const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.15, flatShading: true, ...extra })
    const box = (wd: number, ht: number, dp: number, m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(wd, ht, dp), m)

    // ---- always: ground + stage deck ----
    const ground = new THREE.Mesh(new THREE.CircleGeometry(22, 48), mat(0x1c1c22))
    ground.rotation.x = -Math.PI / 2
    scene.add(ground)
    const grid = new THREE.GridHelper(30, 30, 0x3a3a48, 0x26262e)
    grid.position.y = 0.01
    scene.add(grid)
    const deck = box(12, 0.8, 6, mat(0x2a2a33))
    deck.position.set(0, 0.4, -1)
    scene.add(deck)
    const edge = box(12.1, 0.12, 0.12, mat(ORANGE, { emissive: ORANGE, emissiveIntensity: 0.5 }))
    edge.position.set(0, 0.82, 2)
    scene.add(edge)

    // ---- tier groups (grow in when unlocked) ----
    const tiers: THREE.Group[] = TIERS.map(() => { const g = new THREE.Group(); g.scale.set(1, 0.001, 1); g.visible = false; scene.add(g); return g })

    // T1 truss: 4 posts + top beams
    const trussM = mat(0x9aa0ad, { metalness: 0.6, roughness: 0.35 })
    for (const x of [-6, 6]) for (const z of [-3.6, 1.6]) {
      const p = box(0.32, 7, 0.32, trussM); p.position.set(x, 3.5 + 0.8, z); tiers[0].add(p)
    }
    for (const z of [-3.6, 1.6]) { const b = box(12.4, 0.32, 0.32, trussM); b.position.set(0, 7.8, z); tiers[0].add(b) }
    for (const x of [-6, 6]) { const b = box(0.32, 0.32, 5.5, trussM); b.position.set(x, 7.8, -1); tiers[0].add(b) }

    // T2 lights: lamp heads + sweeping cones
    const cones: THREE.Mesh[] = []
    const coneM = new THREE.MeshBasicMaterial({ color: PURPLE, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    const coneM2 = coneM.clone(); coneM2.color = new THREE.Color(ORANGE)
    for (let i = 0; i < 6; i++) {
      const x = -5 + i * 2
      const lamp = box(0.5, 0.5, 0.5, mat(INK, { emissive: i % 2 ? ORANGE : PURPLE, emissiveIntensity: 1 }))
      lamp.position.set(x, 7.45, 1.6)
      tiers[1].add(lamp)
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.6, 7, 20, 1, true), i % 2 ? coneM2 : coneM)
      cone.geometry.translate(0, -3.5, 0) // pivot at the lamp
      cone.position.set(x, 7.3, 1.6)
      cone.userData.phase = i
      tiers[1].add(cone)
      cones.push(cone)
    }

    // T3 screens: canvas texture with the event name + progress
    const canvas = document.createElement('canvas')
    canvas.width = 1024; canvas.height = 512
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    const screenM = new THREE.MeshBasicMaterial({ map: tex })
    const main = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), screenM)
    main.position.set(0, 4.3, -3.3)
    tiers[2].add(main)
    const frame = box(9.4, 4.9, 0.2, mat(INK)); frame.position.set(0, 4.3, -3.45); tiers[2].add(frame)
    const sideM = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: PURPLE, emissiveIntensity: 0.9 })
    for (const x of [-7.6, 7.6]) {
      const s = box(2.2, 4, 0.2, sideM); s.position.set(x, 3.6, -1.5); s.rotation.y = x < 0 ? 0.35 : -0.35; tiers[2].add(s)
    }

    // T4 crowd: instanced bodies + heads
    const N = 160
    const bodies = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.3, 1.1, 6), mat(0xffffff), N)
    const heads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.22, 0), mat(0xf1c7a3), N)
    const crowdPos: { x: number; z: number; ph: number }[] = []
    const palette = [ORANGE, PURPLE, 0xffffff, 0x3b82f6, 0xf43f5e, 0x22c55e, 0xfacc15]
    for (let i = 0; i < N; i++) {
      const row = Math.floor(i / 20), col = i % 20
      const x = -9.5 + col + (row % 2) * 0.5 + (Math.random() - 0.5) * 0.3
      const z = 4 + row * 1.05 + (Math.random() - 0.5) * 0.3
      crowdPos.push({ x, z, ph: Math.random() * Math.PI * 2 })
      bodies.setColorAt(i, new THREE.Color(palette[i % palette.length]))
    }
    tiers[3].add(bodies, heads)

    // T5 fireworks + confetti
    const bursts: { pts: THREE.Points; vel: Float32Array; life: number }[] = []
    for (let b = 0; b < 5; b++) {
      const n = 90
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
      const pm = new THREE.PointsMaterial({ color: palette[b % palette.length], size: 0.22, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
      const pts = new THREE.Points(geo, pm)
      tiers[4].add(pts)
      bursts.push({ pts, vel: new Float32Array(n * 3), life: -b * 0.6 })
    }
    const confN = 220
    const confGeo = new THREE.BufferGeometry()
    const confPos = new Float32Array(confN * 3)
    for (let i = 0; i < confN; i++) { confPos[i * 3] = (Math.random() - 0.5) * 18; confPos[i * 3 + 1] = Math.random() * 12; confPos[i * 3 + 2] = (Math.random() - 0.5) * 10 }
    confGeo.setAttribute('position', new THREE.BufferAttribute(confPos, 3))
    const confetti = new THREE.Points(confGeo, new THREE.PointsMaterial({ size: 0.16, vertexColors: false, color: 0xffd36e }))
    tiers[4].add(confetti)

    const resetBurst = (b: (typeof bursts)[number]) => {
      const pos = b.pts.geometry.getAttribute('position') as THREE.BufferAttribute
      const cx = (Math.random() - 0.5) * 14, cy = 10 + Math.random() * 4, cz = -2 + (Math.random() - 0.5) * 6
      for (let i = 0; i < pos.count; i++) {
        pos.setXYZ(i, cx, cy, cz)
        const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), sp = 3 + Math.random() * 2
        b.vel[i * 3] = sp * Math.sin(ph) * Math.cos(th); b.vel[i * 3 + 1] = sp * Math.cos(ph); b.vel[i * 3 + 2] = sp * Math.sin(ph) * Math.sin(th)
      }
      pos.needsUpdate = true
      b.life = 0
    }

    // ---- screen painter ----
    let label = '', pctNow = 0
    const paint = () => {
      const g = canvas.getContext('2d')!
      const grad = g.createLinearGradient(0, 0, 1024, 512)
      grad.addColorStop(0, '#5b21b6'); grad.addColorStop(1, '#ff7a1a')
      g.fillStyle = grad; g.fillRect(0, 0, 1024, 512)
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 380, 1024, 132)
      g.fillStyle = '#fff'; g.textAlign = 'center'
      g.font = '700 84px Poppins, Arial, sans-serif'
      g.fillText('43 OFFICE', 512, 150)
      g.font = '600 52px Poppins, Arial, sans-serif'
      g.fillText(label.length > 30 ? label.slice(0, 29) + '…' : label, 512, 260)
      g.font = '700 64px Poppins, Arial, sans-serif'
      g.fillText(`${pctNow}% READY`, 512, 470)
      tex.needsUpdate = true
    }

    api.current = {
      setProgress: (pct, name) => {
        label = name; pctNow = pct
        TIERS.forEach((t, i) => {
          const on = pct >= t.at
          if (on && !tiers[i].visible) { tiers[i].visible = true; tiers[i].scale.y = 0.001 }
          tiers[i].userData.on = on
        })
        paint()
      },
    }

    // ---- loop (paused when hidden / off-screen) ----
    let visible = true, raf = 0
    const clock = new THREE.Clock()
    const m4 = new THREE.Matrix4()
    const tick = () => {
      raf = requestAnimationFrame(tick)
      if (!visible || document.hidden) return
      const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime
      tiers.forEach(g => {
        const target = g.userData.on ? 1 : 0.001
        g.scale.y += (target - g.scale.y) * Math.min(1, dt * 3)
        if (!g.userData.on && g.scale.y < 0.01) g.visible = false
      })
      if (tiers[1].visible) cones.forEach(c => { c.rotation.z = Math.sin(t * 0.9 + c.userData.phase) * 0.45; c.rotation.x = 0.35 + Math.cos(t * 0.7 + c.userData.phase) * 0.15 })
      if (tiers[2].visible) sideM.emissiveIntensity = 0.6 + Math.sin(t * 2) * 0.3
      if (tiers[3].visible) {
        crowdPos.forEach((p, i) => {
          const y = 0.55 + Math.max(0, Math.sin(t * 4 + p.ph)) * 0.25
          m4.makeTranslation(p.x, y, p.z); bodies.setMatrixAt(i, m4)
          m4.makeTranslation(p.x, y + 0.75, p.z); heads.setMatrixAt(i, m4)
        })
        bodies.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true
      }
      if (tiers[4].visible) {
        for (const b of bursts) {
          b.life += dt
          if (b.life < 0) { b.pts.visible = false; continue }
          if (b.life > 2.2) resetBurst(b)
          b.pts.visible = true
          const pos = b.pts.geometry.getAttribute('position') as THREE.BufferAttribute
          for (let i = 0; i < pos.count; i++) {
            b.vel[i * 3 + 1] -= 3.2 * dt
            pos.setXYZ(i, pos.getX(i) + b.vel[i * 3] * dt, pos.getY(i) + b.vel[i * 3 + 1] * dt, pos.getZ(i) + b.vel[i * 3 + 2] * dt)
          }
          pos.needsUpdate = true
          ;(b.pts.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - b.life / 2.2)
        }
        for (let i = 0; i < confN; i++) { confPos[i * 3 + 1] -= dt * 1.4; if (confPos[i * 3 + 1] < 0) confPos[i * 3 + 1] = 12 }
        confGeo.getAttribute('position').needsUpdate = true
      }
      controls.update()
      renderer.render(scene, camera)
    }
    tick()

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting })
    io.observe(host)
    const ro = new ResizeObserver(() => { renderer.setSize(w(), h()); camera.aspect = w() / h(); camera.updateProjectionMatrix() })
    ro.observe(host)
    const stopSpin = () => { controls.autoRotate = false }
    renderer.domElement.addEventListener('pointerdown', stopSpin)

    return () => {
      cancelAnimationFrame(raf)
      io.disconnect(); ro.disconnect()
      renderer.domElement.removeEventListener('pointerdown', stopSpin)
      controls.dispose()
      scene.traverse(o => {
        const m = o as THREE.Mesh
        m.geometry?.dispose?.()
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
        mats.forEach(x => x.dispose())
      })
      tex.dispose()
      renderer.dispose()
      host.removeChild(renderer.domElement)
      api.current = null
    }
  }, [])

  useEffect(() => { if (ev) api.current?.setProgress(ev.pct, ev.name) }, [ev])

  const next = ev ? TIERS.find(t => ev.pct < t.at) : null
  const frac = ([a, b]: [number, number]) => `${a}/${b}`

  return (
    <div className="stage3d">
      <div ref={mount} className="stage3d-canvas" aria-label="3D event stage" />
      <div className="stage3d-top">
        {events.length > 1 ? (
          <select className="stage3d-pick" value={idx} onChange={e => setIdx(Number(e.target.value))} aria-label="Choose event">
            {events.map((e, i) => <option key={e.name} value={i}>{e.name}</option>)}
          </select>
        ) : <span className="stage3d-name">{ev?.name ?? 'No events yet'}</span>}
        {ev?.date ? <span className="stage3d-date">{ev.date}</span> : null}
      </div>
      {ev ? (
        <div className="stage3d-bottom">
          <div className="stage3d-pct">{ev.pct}<small>%</small></div>
          <div className="stage3d-meta">
            <div className="stage3d-bar"><span style={{ width: `${ev.pct}%` }} /></div>
            <p>Tasks {frac(ev.tasks)} · Payments {frac(ev.pay)} · Milestones {frac(ev.ms)}</p>
            <p className="stage3d-next">{next ? `Next unlock at ${next.at}%: ${next.label}` : 'Fully built. Showtime! 🎆'}</p>
          </div>
        </div>
      ) : (
        <div className="stage3d-bottom"><p>Add an event on the Events tab and the stage starts building.</p></div>
      )}
    </div>
  )
}

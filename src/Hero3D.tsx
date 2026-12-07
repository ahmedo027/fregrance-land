import { useEffect, useRef } from 'react'

/**
 * Real-time 3D hero: a glass perfume bottle with amber liquid, gold cap and label,
 * on a stone pedestal, ringed by gold orbits, droplets and drifting dust.
 * three.js is loaded lazily so the shop's first paint isn't blocked by it.
 */
export default function Hero3D() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let disposed = false
    let cleanup = () => {}

    void (async () => {
      const THREE = await import('three')
      const { RoundedBoxGeometry } = await import('three/examples/jsm/geometries/RoundedBoxGeometry.js')
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js')
      if (disposed) return

      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      let renderer: InstanceType<typeof THREE.WebGLRenderer>
      try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }) }
      catch { canvas.style.display = 'none'; return }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.05
      renderer.outputColorSpace = THREE.SRGBColorSpace

      const scene = new THREE.Scene()
      const pmrem = new THREE.PMREMGenerator(renderer)
      const envTex = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture
      scene.environment = envTex

      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100)
      camera.position.set(0, 0.2, 8.4)

      scene.add(new THREE.AmbientLight(0xffe2c4, 0.25))
      const key = new THREE.DirectionalLight(0xffe6cc, 2.2); key.position.set(3, 4, 5); scene.add(key)
      const rim = new THREE.DirectionalLight(0xffb36b, 2.4); rim.position.set(-4, 2, -3); scene.add(rim)
      const glow = new THREE.PointLight(0xff8a1f, 30, 8, 2); glow.position.set(0, -0.2, -1.4); scene.add(glow)

      const glass = new THREE.MeshPhysicalMaterial({
        color: 0xfff1e0, metalness: 0, roughness: 0.02, transmission: 1, thickness: 0.35, ior: 1.45,
        clearcoat: 1, clearcoatRoughness: 0.03, attenuationColor: new THREE.Color(0xffc68a), attenuationDistance: 4,
        specularIntensity: 0.8, envMapIntensity: 0.55,
      })
      // Opaque liquid: three.js transmission does not render other transmissive meshes.
      const liquid = new THREE.MeshPhysicalMaterial({ color: 0xf28a22, roughness: 0.18, emissive: 0xb84a00, emissiveIntensity: 0.55, clearcoat: 1, clearcoatRoughness: 0.1 })
      const gold = new THREE.MeshStandardMaterial({ color: 0xd9a85b, metalness: 1, roughness: 0.22, envMapIntensity: 1.4 })
      const stone = new THREE.MeshStandardMaterial({ color: 0x1a120d, metalness: 0.4, roughness: 0.35 })

      const bottle = new THREE.Group()
      bottle.add(new THREE.Mesh(new RoundedBoxGeometry(1.5, 2.0, 0.78, 8, 0.24), glass))
      const juice = new THREE.Mesh(new RoundedBoxGeometry(1.26, 1.42, 0.56, 6, 0.16), liquid); juice.position.y = -0.24; bottle.add(juice)
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.26, 40), glass); neck.position.y = 1.12; bottle.add(neck)
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 48), gold); collar.position.y = 1.27; bottle.add(collar)
      const cap = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.62, 0.72, 6, 0.1), gold); cap.position.y = 1.62; bottle.add(cap)

      // Label
      try { await document.fonts.load('500 120px Cormorant') } catch { /* fallback font is fine */ }
      if (disposed) { renderer.dispose(); return }
      const lc = document.createElement('canvas'); lc.width = 512; lc.height = 360
      const g = lc.getContext('2d')!
      g.fillStyle = 'rgba(28,16,8,.82)'; g.fillRect(14, 14, 484, 332)
      g.strokeStyle = 'rgba(231,189,116,.95)'; g.lineWidth = 4; g.strokeRect(14, 14, 484, 332)
      g.lineWidth = 1.5; g.strokeRect(28, 28, 456, 304)
      g.fillStyle = '#ecc27c'; g.textAlign = 'center'
      g.font = '500 150px Cormorant, Georgia, serif'; g.fillText('FL', 256, 205)
      g.font = '500 26px Montserrat, sans-serif'; g.fillText('N O .  0 1', 256, 280)
      const labelTex = new THREE.CanvasTexture(lc); labelTex.colorSpace = THREE.SRGBColorSpace; labelTex.anisotropy = 8
      const label = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.69), new THREE.MeshBasicMaterial({ map: labelTex, transparent: true, depthWrite: false }))
      label.position.set(0, 0.05, 0.395); bottle.add(label)

      const pedestal = new THREE.Group()
      const edge = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.018, 16, 160), gold); edge.rotation.x = Math.PI / 2; edge.position.y = 0.11
      pedestal.add(new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.45, 0.22, 96), stone), edge)
      pedestal.position.y = -1.22

      const ringA = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.01, 12, 220), gold); ringA.rotation.set(1.2, 0.2, 0)
      const ringB = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.006, 12, 220), gold); ringB.rotation.set(1.35, -0.35, 0.4)

      // Deterministic droplet layout so the scene looks the same on every load
      const drops = [0.14, 0.1, 0.18, 0.09, 0.13].map((s, i) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(s, 32, 32), i % 2 ? glass : gold)
        m.userData = { r: 1.9 + (i % 3) * 0.35, a: i * 1.26, sp: 0.16 + i * 0.04, y: [-0.8, 0.6, -0.2, 0.9, -1][i] }
        return m
      })

      const hero = new THREE.Group()
      hero.add(bottle, pedestal, ringA, ringB, ...drops)
      bottle.position.y = 0.05
      scene.add(hero)

      const N = 700, pos = new Float32Array(N * 3)
      let seed = 7
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      for (let i = 0; i < N; i++) {
        const r = 3 + rnd() * 6, t = rnd() * Math.PI * 2, p = Math.acos(2 * rnd() - 1)
        pos[i * 3] = r * Math.sin(p) * Math.cos(t); pos[i * 3 + 1] = r * Math.cos(p) * 0.6; pos[i * 3 + 2] = r * Math.sin(p) * Math.sin(t) - 2
      }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      const dust = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffc98a, size: 0.028, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }))
      scene.add(dust)

      let mobile = false, baseX = 0, baseY = 0
      const resize = () => {
        const w = canvas.clientWidth, h = canvas.clientHeight
        if (!w || !h) return
        renderer.setSize(w, h, false)
        camera.aspect = w / h; camera.updateProjectionMatrix()
        mobile = w < 860
        if (mobile) { hero.position.set(0, 0.95, 0); hero.scale.setScalar(w / h > 0.7 ? 0.62 : 0.52) }
        else { hero.position.set(w > 1300 ? 2.25 : 1.85, -0.05, 0); hero.scale.setScalar(w > 1100 ? 0.95 : 0.8) }
        baseX = hero.position.x; baseY = hero.position.y
      }
      const ro = new ResizeObserver(resize); ro.observe(canvas); resize()

      const mouse = { x: 0, y: 0, tx: 0, ty: 0 }
      const onMove = (e: PointerEvent) => { mouse.tx = (e.clientX / window.innerWidth - 0.5) * 2; mouse.ty = (e.clientY / window.innerHeight - 0.5) * 2 }
      window.addEventListener('pointermove', onMove, { passive: true })

      let visible = true
      const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting }); io.observe(canvas)

      const clock = new THREE.Clock()
      let raf = 0
      const frame = () => {
        raf = requestAnimationFrame(frame)
        if (!visible) return
        const t = reduce ? 0 : clock.getElapsedTime()
        mouse.x += (mouse.tx - mouse.x) * 0.05; mouse.y += (mouse.ty - mouse.y) * 0.05
        const sp = Math.min(1, window.scrollY / window.innerHeight)
        bottle.rotation.y = -0.45 + Math.sin(t * 0.35) * 0.35 + mouse.x * 0.55 + sp * 1.6
        bottle.rotation.x = mouse.y * 0.12 + sp * 0.25
        bottle.position.y = 0.05 + Math.sin(t * 1.1) * 0.06
        ringA.rotation.z = t * 0.18; ringB.rotation.z = -t * 0.12
        drops.forEach(d => { const u = d.userData; const a = u.a + t * u.sp; d.position.set(Math.cos(a) * u.r, u.y + Math.sin(t * 0.8 + u.a) * 0.15, Math.sin(a) * u.r * 0.6) })
        dust.rotation.y = t * 0.02 + mouse.x * 0.05; dust.rotation.x = mouse.y * 0.03
        hero.position.y = baseY + sp * 1.4
        hero.position.x = baseX + (mobile ? 0 : -sp * 0.4)
        glow.intensity = 26 + Math.sin(t * 1.6) * 6
        camera.position.x = mouse.x * 0.25; camera.lookAt(0, 0.1, 0)
        renderer.render(scene, camera)
      }
      frame()

      cleanup = () => {
        cancelAnimationFrame(raf); ro.disconnect(); io.disconnect()
        window.removeEventListener('pointermove', onMove)
        scene.traverse(obj => {
          const mesh = obj as InstanceType<typeof THREE.Mesh>
          mesh.geometry?.dispose?.()
          const mat = mesh.material as InstanceType<typeof THREE.Material> | undefined
          mat?.dispose?.()
        })
        labelTex.dispose(); envTex.dispose(); pmrem.dispose(); renderer.dispose()
      }
    })()

    return () => { disposed = true; cleanup() }
  }, [])

  return <canvas ref={canvasRef} className="hero-gl" aria-hidden="true" />
}

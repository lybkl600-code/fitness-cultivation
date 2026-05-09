import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import gsap from 'gsap'

/**
 * "海上生明月" 全屏异象
 * 纯 DOM + Canvas 实现，无需 React Three Fiber 环境
 */
export default function SeaMoonVision({ data }) {
  const canvasRef = useRef(null)
  const animRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const width = window.innerWidth
    const height = window.innerHeight
    canvas.width = width
    canvas.height = height

    // --- Three.js 场景 ---
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#0A0A1A')

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 100)
    camera.position.set(0, 3, 10)
    camera.lookAt(0, 2, 0)

    // --- 光照 ---
    const ambientLight = new THREE.AmbientLight('#1a2a4a', 0.6)
    scene.add(ambientLight)

    const moonLight = new THREE.PointLight('#FFE8C0', 0, 30)
    moonLight.position.set(0, 5, -5)
    scene.add(moonLight)

    // --- 海面 (海浪平面) ---
    const seaGeo = new THREE.PlaneGeometry(30, 30, 80, 80)
    const seaMat = new THREE.MeshStandardMaterial({
      color: '#0A1A2A',
      roughness: 0.4,
      metalness: 0.8,
      emissive: '#001122',
    })
    const sea = new THREE.Mesh(seaGeo, seaMat)
    sea.rotation.x = -Math.PI / 2
    sea.position.y = -1
    scene.add(sea)

    // 海浪顶点偏移
    const startTime = Date.now()
    const positions = seaGeo.attributes.position
    const originalY = new Float32Array(positions.count)
    for (let i = 0; i < positions.count; i++) {
      originalY[i] = positions.getY(i)
    }

    // --- 明月 ---
    const moonGeo = new THREE.SphereGeometry(0.8, 64, 64)
    const moonMat = new THREE.MeshStandardMaterial({
      color: '#FFE8C0',
      roughness: 0.2,
      metalness: 0.1,
      emissive: '#FFC060',
      emissiveIntensity: 0,
    })
    const moon = new THREE.Mesh(moonGeo, moonMat)
    moon.position.set(0, 0, -5)
    scene.add(moon)

    // 月光光晕
    const glowGeo = new THREE.SphereGeometry(1.0, 32, 32)
    const glowMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color('#FFC060') },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vPosition;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vPosition = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vPosition;
        uniform float uTime;
        uniform vec3 uColor;
        void main() {
          float intensity = pow(0.7 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.0);
          float alpha = intensity * 0.4 * (0.8 + 0.2 * sin(uTime * 0.5));
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
    })
    const glow = new THREE.Mesh(glowGeo, glowMat)
    moon.add(glow)

    // --- 粒子 (星点 / 灵光) ---
    const particlesGeo = new THREE.BufferGeometry()
    const particleCount = 200
    const particlePositions = new Float32Array(particleCount * 3)
    for (let i = 0; i < particleCount; i++) {
      particlePositions[i * 3] = (Math.random() - 0.5) * 15
      particlePositions[i * 3 + 1] = Math.random() * 8 + 1
      particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 8 - 3
    }
    particlesGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3))
    const particlesMat = new THREE.PointsMaterial({
      color: '#D4AF37',
      size: 0.04,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const particles = new THREE.Points(particlesGeo, particlesMat)
    scene.add(particles)

    // --- 动画 ---
    const tl = gsap.timeline()

    // 月亮升起
    tl.to(moon.position, { y: 4.5, duration: 3, ease: 'power3.out' }, 0)
    tl.to(moonLight, { intensity: 4, duration: 3, ease: 'power3.out' }, 0)
    tl.to(moonMat, { emissiveIntensity: 2.5, duration: 2.5, ease: 'power2.out' }, 0.5)

    // 光晕
    tl.to(glowMat.uniforms.uColor.value, { r: 1, g: 0.85, b: 0.5 }, 2.5, 0.5)

    // 粒子显现
    tl.to(particlesMat, { opacity: 0.8, duration: 2, ease: 'power2.in' }, 1.5)

    // 海面变亮
    tl.to(seaMat.color, { r: 0.1, g: 0.18, b: 0.25 }, 3, 0)
    tl.to(seaMat.emissive, { r: 0.05, g: 0.1, b: 0.2 }, 3, 0)
    tl.to(ambientLight, { intensity: 2.0 }, 3, 0)

    // --- Render loop ---
    function animate() {
      animRef.current = requestAnimationFrame(animate)

      const elapsed = (Date.now() - startTime) / 1000

      // 海浪波动
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i)
        const z = positions.getZ(i)
        const wave = Math.sin(x * 2 + elapsed * 1.5) * Math.cos(z * 2.5 + elapsed * 1.2) * 0.25
          + Math.sin(x * 0.8 - elapsed * 0.8) * Math.cos(z * 1.2 + elapsed) * 0.15
        positions.setY(i, originalY[i] + wave)
      }
      positions.needsUpdate = true
      seaGeo.computeVertexNormals()

      // 光晕 shader uniform
      glowMat.uniforms.uTime.value = elapsed

      // 粒子浮动
      const posArr = particlesGeo.attributes.position.array
      for (let i = 0; i < particleCount; i++) {
        posArr[i * 3 + 1] += Math.sin(elapsed * 2 + i) * 0.003
      }
      particlesGeo.attributes.position.needsUpdate = true

      renderer.render(scene, camera)
    }
    animate()

    return () => {
      cancelAnimationFrame(animRef.current)
      renderer.dispose()
      scene.clear()
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
      }}
    />
  )
}

import { useRef, useMemo, useCallback, useEffect, Suspense } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Environment, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import gsap from 'gsap'
import { useApp } from '../store/AppContext'

// GLB mesh name → body part mapping patterns
const BODY_PART_PATTERNS = {
  chest: ['chest', 'pectoral', 'pec', 'breast', 'rib', 'sternum'],
  back: ['back', 'lat', 'trapezius', 'rhomboid', 'spine', 'erector', 'scapula'],
  shoulders: ['shoulder', 'deltoid', 'delt', 'clavicle', 'acromion'],
  arms: ['arm', 'bicep', 'tricep', 'forearm', 'upperarm', 'lowerarm', 'elbow', 'brachioradialis', 'humerus', 'radius', 'ulna'],
  legs: ['leg', 'thigh', 'calf', 'shin', 'upperleg', 'lowerleg', 'quad', 'hamstring', 'gastrocnemius', 'tibia', 'fibula', 'glute', 'gluteus', 'femur', 'patella'],
  core: ['abdomen', 'abs', 'core', 'waist', 'torso', 'belly', 'rectus', 'oblique', 'serratus', 'pelvis', 'hip'],
}

function getBodyPartFromMeshName(name) {
  const lower = name.toLowerCase()
  for (const [part, patterns] of Object.entries(BODY_PART_PATTERNS)) {
    for (const pattern of patterns) {
      if (lower.includes(pattern)) return part
    }
  }
  return null
}

function isSkinLikeColor(r, g, b) {
  return r > 80 && g > 40 && g < 210 && b < 160 && r > b
}

// Use MeshStandardMaterial — no clearcoat, reliable emissive
function createMuscleMaterial(baseColor) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(baseColor),
    roughness: 0.28,
    metalness: 0.05,
  })
}

/** Load and process the GLB model */
function GLBModel({ highlightPart, measurements, onPartClick }) {
  const groupRef = useRef()
  const modelSceneRef = useRef(null)
  const meshMapRef = useRef({})
  const allSkinMeshesRef = useRef([])

  const { scene } = useGLTF('/models/human.glb')

  const modelScene = useMemo(() => {
    const cloned = scene.clone(true)
    const tempMap = {}
    const skinMeshes = []

    cloned.traverse((obj) => {
      if (obj.isMesh) {
        const bodyPart = getBodyPartFromMeshName(obj.name)
        if (bodyPart) {
          if (!tempMap[bodyPart]) tempMap[bodyPart] = []
          tempMap[bodyPart].push(obj)
        }

        if (obj.material && obj.material.color) {
          const hex = obj.material.color.getHex()
          const r = (hex >> 16) & 0xff
          const g = (hex >> 8) & 0xff
          const b = hex & 0xff

          if (isSkinLikeColor(r, g, b)) {
            const colorStr = '#' + hex.toString(16).padStart(6, '0')
            obj.material.dispose?.()
            obj.material = createMuscleMaterial(colorStr)
            skinMeshes.push(obj)
          } else if (obj.material.roughness !== undefined) {
            obj.material.roughness = Math.max(0.25, obj.material.roughness * 0.65)
            obj.material.metalness = (obj.material.metalness || 0) * 0.5
          }
        }

        obj.castShadow = true
        obj.receiveShadow = true
        obj.userData.partName = obj.name
      }
    })

    console.log('[Avatar3D] Body part mesh mapping:',
      Object.fromEntries(Object.entries(tempMap).map(([k, v]) => [k, v.map(m => m.name)])))
    console.log('[Avatar3D] Skin meshes:', skinMeshes.map(m => m.name))

    meshMapRef.current = tempMap
    allSkinMeshesRef.current = skinMeshes
    return cloned
  }, [scene])

  // Normalize model position & scale
  useEffect(() => {
    if (!modelScene || !groupRef.current) return
    const box = new THREE.Box3().setFromObject(modelScene)
    const size = box.getSize(new THREE.Vector3())
    const maxDim = Math.max(size.x, size.y, size.z)
    const targetHeight = 2.6
    const s = targetHeight / maxDim
    const center = box.getCenter(new THREE.Vector3())

    modelScene.position.set(-center.x * s, -center.y * s - 0.2, -center.z * s)
    modelScene.scale.setScalar(s)

    if (groupRef.current.children.length === 0) {
      groupRef.current.add(modelScene)
      modelSceneRef.current = modelScene
    }
  }, [modelScene])

  // === RED GLOW OVERLAY SYSTEM ===
  // Create red semi-transparent shell meshes that sit ON TOP of target meshes.
  // Uses MeshBasicMaterial — immune to scene lighting, always visible.
  const glowOverlaysRef = useRef([])
  const redLightRef = useRef(null)

  useEffect(() => {
    const model = modelSceneRef.current

    // Clean up previous overlays and light
    glowOverlaysRef.current.forEach(o => {
      o.geometry?.dispose()
      o.material?.dispose()
      model?.remove(o)
    })
    glowOverlaysRef.current = []

    if (redLightRef.current) {
      groupRef.current?.remove(redLightRef.current)
      redLightRef.current = null
    }

    if (!highlightPart || !model) return

    // Determine target meshes
    const targets = meshMapRef.current[highlightPart]?.length
      ? meshMapRef.current[highlightPart]
      : allSkinMeshesRef.current

    console.log(`[Avatar3D] RED GLOW part="${highlightPart}" → ${targets.length} meshes: ${targets.map(m => m.name).join(', ')}`)

    // Create red glow shell for each target mesh — place inside modelScene so they rotate together
    targets.forEach(sourceMesh => {
      const shellGeo = sourceMesh.geometry.clone()
      const shellMat = new THREE.MeshBasicMaterial({
        color: '#FF0000',
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        side: THREE.FrontSide,
      })

      const shell = new THREE.Mesh(shellGeo, shellMat)
      // Transform into local space of modelScene
      const worldPos = new THREE.Vector3()
      const worldQuat = new THREE.Quaternion()
      const worldScale = new THREE.Vector3()
      sourceMesh.updateWorldMatrix(true, false)
      sourceMesh.matrixWorld.decompose(worldPos, worldQuat, worldScale)

      model.worldToLocal(worldPos)
      shell.position.copy(worldPos)
      shell.quaternion.copy(worldQuat)
      shell.scale.copy(worldScale).multiplyScalar(1.05)

      shell.userData._glowTarget = sourceMesh
      glowOverlaysRef.current.push(shell)
      model.add(shell)
    })

    // Add a strong red point light (as sibling of model so it doesn't rotate away)
    const redLight = new THREE.PointLight('#FF0000', 10, 4)
    redLight.position.set(0.5, 1.2, 1.5)
    groupRef.current?.add(redLight)
    redLightRef.current = redLight
  }, [highlightPart, modelScene])

  // Pulse the red glow shells and light every frame
  // (this useFrame is merged with the auto-rotation one below)
  useFrame(() => {
    const overlays = glowOverlaysRef.current
    if (overlays.length === 0) return

    const time = performance.now() * 0.001
    const opulse = 0.15 + Math.sin(time * 5.5) * 0.18 // 0.0 ~ 0.33
    const lpulse = 5 + Math.sin(time * 5.5) * 5          // 0 ~ 10

    overlays.forEach(shell => {
      shell.material.opacity = opulse
    })

    if (redLightRef.current) {
      redLightRef.current.intensity = lpulse
    }
  })

  // Measurement-driven morphing
  useEffect(() => {
    if (!measurements) return
    const defaults = { chest: 90, arm: 30, waist: 75, thigh: 50 }
    const partKeyMap = { arm: 'arms', thigh: 'legs', chest: 'chest', waist: 'core' }

    Object.entries(measurements).forEach(([key, value]) => {
      const defaultVal = defaults[key]
      if (!defaultVal) return
      const factor = 0.85 + (value / defaultVal - 1) * 0.5
      const clamped = Math.max(0.8, Math.min(1.3, factor))

      const partKey = partKeyMap[key] || key
      const meshes = meshMapRef.current[partKey]
      if (meshes) {
        meshes.forEach(mesh => {
          const isLimb = partKey === 'arms' || partKey === 'legs'
          gsap.to(mesh.scale, {
            x: clamped,
            y: isLimb ? 1 : clamped,
            z: clamped,
            duration: 1.2,
            ease: 'power2.inOut',
          })
        })
      }
    })
  }, [measurements, modelScene])

  // Gentle auto-rotation
  useFrame((_, delta) => {
    if (groupRef.current?.children[0]) {
      groupRef.current.children[0].rotation.y += delta * 0.25
    }
  })

  return <group ref={groupRef} />
}

/** Loading fallback while GLB loads */
function LoadingFallback() {
  const ref = useRef()
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 1.5
  })
  return (
    <group ref={ref}>
      <mesh>
        <torusGeometry args={[0.5, 0.08, 16, 32]} />
        <meshStandardMaterial color="#D4AF37" roughness={0.3} metalness={0.6} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.35, 0.06, 16, 32]} />
        <meshStandardMaterial color="#D4AF37" roughness={0.3} metalness={0.4} opacity={0.6} transparent />
      </mesh>
    </group>
  )
}

/** Click raycasting handler */
function ClickHandler({ onPartClick }) {
  const { camera, gl } = useThree()

  const handleClick = useCallback((e) => {
    const mouse = new THREE.Vector2(
      (e.clientX / window.innerWidth) * 2 - 1,
      -(e.clientY / window.innerHeight) * 2 + 1,
    )
    const raycaster = new THREE.Raycaster()
    raycaster.setFromCamera(mouse, camera)
    const meshes = []
    gl.scene.traverse((obj) => {
      if (obj.isMesh && obj.userData.partName) meshes.push(obj)
    })
    const intersects = raycaster.intersectObjects(meshes, false)
    if (intersects.length > 0) {
      const name = intersects[0].object.userData.partName
      if (name) onPartClick(name)
    }
  }, [camera, gl, onPartClick])

  useEffect(() => {
    const el = gl.domElement
    el.addEventListener('click', handleClick)
    return () => el.removeEventListener('click', handleClick)
  }, [gl, handleClick])

  return null
}

function getBodyPartFromMesh(name) {
  return getBodyPartFromMeshName(name)
}

/** Video background for the 3D scene */
function VideoBackground() {
  const { scene } = useThree()

  useEffect(() => {
    const video = document.createElement('video')
    video.src = '/videos/background.mp4'
    video.muted = true
    video.loop = true
    video.autoplay = true
    video.playsInline = true
    video.crossOrigin = 'anonymous'
    video.style.display = 'none'

    const texture = new THREE.VideoTexture(video)
    texture.minFilter = THREE.LinearFilter
    texture.magFilter = THREE.LinearFilter
    texture.colorSpace = THREE.SRGBColorSpace

    scene.background = texture

    video.play().catch(err => {
      console.warn('[VideoBackground] Autoplay failed:', err)
    })

    return () => {
      video.pause()
      video.removeAttribute('src')
      video.load()
      texture.dispose()
      scene.background = null
    }
  }, [scene])

  return null
}

export default function Avatar3D() {
  const { state, selectPart } = useApp()
  const activePart = state.selectedPart

  const handlePartClick = useCallback((meshName) => {
    const bodyPart = getBodyPartFromMesh(meshName)
    if (bodyPart && state.mode === 'forge') {
      selectPart(bodyPart)
    }
  }, [state.mode, selectPart])

  return (
    <Canvas
      camera={{ position: [0, 1.3, 3.8], fov: 38 }}
      style={{ width: '100%', height: '100%' }}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}
      dpr={[1, 2]}
    >
      {/* Key light */}
      <directionalLight position={[6, 8, 5]} intensity={1.5} castShadow />
      {/* Fill light */}
      <directionalLight position={[-4, 3, -3]} intensity={0.7} />
      {/* Rim light for muscle definition */}
      <directionalLight position={[0, 0.5, -5]} intensity={0.8} color="#aaccff" />
      {/* Top highlight */}
      <pointLight position={[0, 3, 2]} intensity={0.5} color="#D4AF37" />
      {/* Bottom bounce */}
      <pointLight position={[0, -1, 1]} intensity={0.3} color="#8899aa" />
      <ambientLight intensity={0.35} />

      <VideoBackground />

      <Suspense fallback={<LoadingFallback />}>
        <GLBModel
          highlightPart={activePart}
          measurements={state.measurements}
          onPartClick={handlePartClick}
        />
      </Suspense>

      <ClickHandler onPartClick={handlePartClick} />

      <OrbitControls
        enablePan={false}
        enableZoom={true}
        minDistance={2.2}
        maxDistance={7}
        minPolarAngle={0.2}
        maxPolarAngle={2.6}
        autoRotate
        autoRotateSpeed={0.35}
      />
      <Environment preset="studio" />
    </Canvas>
  )
}

import { useApp } from '../store/AppContext'
import SeaMoonVision from './SeaMoonVision'

export default function VisionSystem() {
  const { state, dismissVision } = useApp()

  if (!state.visionActive) return null

  return (
    <div
      onClick={dismissVision}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        cursor: 'pointer',
      }}>
      <SeaMoonVision data={state.lastPR} />
      <div style={{
        position: 'absolute',
        top: 32,
        left: '50%',
        transform: 'translateX(-50%)',
        fontFamily: 'var(--font-serif)',
        fontSize: 18,
        color: 'var(--gold)',
        letterSpacing: '0.2em',
        textShadow: '0 0 20px rgba(212,175,55,0.5)',
        animation: 'fadeInDown 1.5s ease-out',
        pointerEvents: 'none',
      }}>
        天道酬勤 · 肉身破境
      </div>
      <div style={{
        position: 'absolute',
        bottom: 48,
        left: '50%',
        transform: 'translateX(-50%)',
        fontSize: 12,
        color: 'rgba(255,255,255,0.4)',
        letterSpacing: '0.1em',
        animation: 'fadeInUp 2s ease-out',
        pointerEvents: 'none',
      }}>
        点击任意位置继续修行
      </div>
    </div>
  )
}

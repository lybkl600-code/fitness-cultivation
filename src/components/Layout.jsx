import { useApp } from '../store/AppContext'
import Dashboard from './Dashboard'
import ThreeStepEntry from './ThreeStepEntry'
import Avatar3D from './Avatar3D'
import VisionSystem from './VisionSystem'

export default function Layout() {
  const { state, setMode } = useApp()
  const isTranquil = state.mode === 'tranquil'

  return (
    <div style={{
      width: '100%',
      height: '100%',
      display: 'flex',
      position: 'relative',
      overflow: 'hidden',
      transition: 'all 0.8s cubic-bezier(0.4, 0, 0.2, 1)',
    }}>
      {/* 左侧面板 */}
      <div style={{
        width: isTranquil ? '75%' : '25%',
        height: '100%',
        transition: 'all 0.8s cubic-bezier(0.4, 0, 0.2, 1)',
        background: 'var(--panel-bg)',
        borderRight: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        position: 'relative',
      }}>
        {/* 标题栏 */}
        <header style={{
          padding: '16px 24px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
        }}>
          <div>
            <h1 style={{
              fontFamily: 'var(--font-serif)',
              fontSize: isTranquil ? '24px' : '18px',
              fontWeight: 900,
              color: 'var(--gold)',
              letterSpacing: '0.1em',
              transition: 'font-size 0.8s',
            }}>
              健身即修行
            </h1>
            <p style={{
              fontSize: '10px',
              color: 'var(--text-secondary)',
              letterSpacing: '0.2em',
              marginTop: 2,
            }}>
              FITNESS CULTIVATION
            </p>
          </div>
          <button
            onClick={() => setMode(isTranquil ? 'forge' : 'tranquil')}
            style={{
              padding: '8px 20px',
              border: '1px solid var(--gold)',
              background: isTranquil ? 'transparent' : 'var(--gold)',
              color: isTranquil ? 'var(--gold)' : 'var(--bg-black)',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              letterSpacing: '0.1em',
              transition: 'all 0.3s',
              fontFamily: 'var(--font-serif)',
            }}>
            {isTranquil ? '淬 体' : '静 谧'}
          </button>
        </header>

        {/* 左侧内容区 */}
        <div style={{ flex: 1, overflow: 'auto' }}>
          {isTranquil ? <Dashboard /> : <ThreeStepEntry />}
        </div>
      </div>

      {/* 右侧 3D 面板 */}
      <div style={{
        width: isTranquil ? '25%' : '75%',
        height: '100%',
        transition: 'all 0.8s cubic-bezier(0.4, 0, 0.2, 1)',
        position: 'relative',
        background: 'radial-gradient(ellipse at center, rgba(20,20,30,0.6) 0%, var(--bg-black) 70%)',
      }}>
        <Avatar3D />
      </div>

      {/* 异象覆盖层 */}
      <VisionSystem />
    </div>
  )
}

import { useEffect, useMemo, useState, useCallback } from 'react'
import { v4 as uuid } from 'uuid'
import { useApp } from '../store/AppContext'
import { getAllWorkouts, getMeasurements, getAllPRRecords, deleteWorkout, getCheatMeals, setCheatMeals, getBodyWeights, setBodyWeight, addWorkout as dbAddWorkout } from '../store/db'
import { BODY_PARTS } from '../utils/calculator'

/** 周一作为周边界，返回月内第几周 */
function getWeekInfo(d) {
  const year = d.getFullYear()
  const month = d.getMonth() // 0-indexed
  const dayOfMonth = d.getDate()

  // 本月1号是周几 (周一=1, 周日=7)
  const firstDayDow = new Date(year, month, 1).getDay() || 7
  // 以周一为周起始，计算月内周数
  const weekOfMonth = Math.ceil((dayOfMonth + firstDayDow - 1) / 7)

  // 该周对应的周日 (用于分组 anchor)
  const dow = d.getDay()
  const sunOffset = dow === 0 ? 0 : 7 - dow
  const sunday = new Date(d)
  sunday.setDate(d.getDate() + sunOffset)

  return {
    weekKey: `${year}-${String(month + 1).padStart(2, '0')}-W${weekOfMonth}`,
    year,
    month: month + 1, // 1-indexed
    weekOfMonth,
    sunday,
  }
}

function getWeekKeyNow() {
  return getWeekInfo(new Date()).weekKey
}

const MONTHS = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月']

export default function Dashboard() {
  const { state, setWorkouts, setMeasurements, setPRRecords, removeWorkout,
    setTrainingType, setEntryDate, setTodayWeight, setMode, addWorkout } = useApp()
  const [cheatMeals, setCheatMealsState] = useState(0)
  const [bodyWeights, setBodyWeights] = useState({}) // { '2026-05-09': 70, ... }

  // 主页快速录入状态
  const [quickDate, setQuickDate] = useState(new Date().toISOString().slice(0, 10))
  const [quickType, setQuickType] = useState(null)
  const [quickWeight, setQuickWeight] = useState('')
  const [quickSubmitting, setQuickSubmitting] = useState(false)

  const weekKeyNow = useMemo(() => getWeekKeyNow(), [])

  useEffect(() => {
    getAllWorkouts().then(data => setWorkouts(data || []))
    getMeasurements().then(data => setMeasurements(data || null))
    getAllPRRecords().then(data => {
      const map = {}
      data?.forEach(r => { map[r.prKey] = r })
      setPRRecords(map)
    })
    getCheatMeals(weekKeyNow).then(setCheatMealsState)
    getBodyWeights().then(setBodyWeights)
  }, [])

  const adjustCheatMeals = useCallback(async (delta) => {
    const next = Math.max(0, cheatMeals + delta)
    setCheatMealsState(next)
    await setCheatMeals(weekKeyNow, next)
  }, [cheatMeals, weekKeyNow])

  // 修行天数：有训练记录的唯一日期数
  const totalDays = useMemo(() => {
    const days = new Set(state.workouts.map(w => w.date.slice(0, 10)))
    return days.size
  }, [state.workouts])

  // 本周频次（按天去重，一天算一次）
  const weeklyCount = useMemo(() => {
    const wk = getWeekInfo(new Date())
    const days = new Set()
    state.workouts.forEach(w => {
      const wi = getWeekInfo(new Date(w.date))
      if (wi.weekKey === wk.weekKey) days.add(w.date.slice(0, 10))
    })
    return days.size
  }, [state.workouts])

  const isOverworked = weeklyCount >= 6

  const handleDelete = async (id) => {
    await deleteWorkout(id)
    removeWorkout(id)
  }

  // 选择无氧 → 保存体重 + 跳转淬体页
  const handleQuickAnaerobic = useCallback(() => {
    const bw = Number(quickWeight) || 0
    if (bw > 0) {
      setBodyWeight(quickDate, bw).then(() => {
        setBodyWeights(prev => ({ ...prev, [quickDate]: bw }))
      })
    }
    setTrainingType('anaerobic')
    setEntryDate(quickDate)
    setTodayWeight(quickWeight)
    setMode('forge')
  }, [quickDate, quickWeight, setTrainingType, setEntryDate, setTodayWeight, setMode])

  // 选择有氧 → 保存体重 + 直接提交
  const handleQuickCardio = useCallback(async () => {
    setQuickSubmitting(true)
    const bw = Number(quickWeight) || 0
    if (bw > 0) {
      await setBodyWeight(quickDate, bw)
      setBodyWeights(prev => ({ ...prev, [quickDate]: bw }))
    }
    const workout = {
      id: uuid(),
      date: quickDate,
      bodyPart: 'cardio',
      equipment: 'cardio',
      weight: 0,
      sets: 1,
      reps: 1,
      volume: 0,
      trainingType: 'cardio',
      bodyWeight: bw,
    }
    await dbAddWorkout(workout)
    addWorkout(workout)
    setQuickType(null)
    setQuickWeight('')
    setQuickSubmitting(false)
  }, [quickDate, quickWeight, addWorkout])

  // 按部位统计
  const partStats = useMemo(() => {
    const map = {}
    state.workouts.forEach(w => {
      if (!map[w.bodyPart]) map[w.bodyPart] = { count: 0, volume: 0 }
      map[w.bodyPart].count++
      map[w.bodyPart].volume += w.volume
    })
    return map
  }, [state.workouts])
  const weeklyStats = useMemo(() => {
    const map = {}
    state.workouts.forEach(w => {
      const info = getWeekInfo(new Date(w.date))
      if (!map[info.weekKey]) {
        map[info.weekKey] = { year: info.year, month: info.month, weekOfMonth: info.weekOfMonth, sunday: info.sunday, count: 0, parts: new Set() }
      }
      map[info.weekKey].count++
      map[info.weekKey].parts.add(w.bodyPart)
    })
    return Object.values(map)
      .map(v => ({ ...v, parts: [...v.parts] }))
      .sort((a, b) => {
        if (a.year !== b.year) return b.year - a.year
        if (a.month !== b.month) return b.month - a.month
        return b.weekOfMonth - a.weekOfMonth
      })
  }, [state.workouts])

  return (
    <div style={{ padding: '20px 24px' }}>
      {/* 快速录入 */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 1fr',
        gap: 12,
        marginBottom: 20,
      }}>
        {/* 日期 */}
        <div style={quickColStyle}>
          <span style={quickLabelStyle}>日期</span>
          <input type="date" value={quickDate} onChange={(e) => setQuickDate(e.target.value)}
            style={dateInputStyle} />
        </div>

        {/* 训练类型 */}
        <div style={quickColStyle}>
          <span style={quickLabelStyle}>今日训练</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
            <button onClick={handleQuickAnaerobic} style={{
              ...typeBtnStyle,
              background: quickType === 'anaerobic' ? 'rgba(231,76,60,0.12)' : 'rgba(255,255,255,0.03)',
              border: quickType === 'anaerobic' ? '1px solid rgba(231,76,60,0.45)' : '1px solid var(--border-subtle)',
              color: quickType === 'anaerobic' ? '#E74C3C' : 'var(--text-secondary)',
            }}>🏋 无氧</button>
            <button onClick={handleQuickCardio} disabled={quickSubmitting} style={{
              ...typeBtnStyle,
              background: quickType === 'cardio' ? 'rgba(46,204,113,0.12)' : 'rgba(255,255,255,0.03)',
              border: quickType === 'cardio' ? '1px solid rgba(46,204,113,0.45)' : '1px solid var(--border-subtle)',
              color: quickType === 'cardio' ? '#2ECC71' : 'var(--text-secondary)',
            }}>🏃 有氧</button>
          </div>
        </div>

        {/* 体重 */}
        <div style={quickColStyle}>
          <span style={quickLabelStyle}>今日体重</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="number" value={quickWeight} onChange={(e) => setQuickWeight(e.target.value)}
              placeholder="—" min="0" step="0.1" style={{ ...weightInputStyle, width: 60 }} />
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', flexShrink: 0 }}>kg</span>
            <button
              onClick={async () => {
                const bw = Number(quickWeight)
                if (bw <= 0) return
                await setBodyWeight(quickDate, bw)
                setBodyWeights(prev => ({ ...prev, [quickDate]: bw }))
                setQuickWeight('')
              }}
              style={{
                padding: '6px 10px',
                background: 'var(--gold)',
                color: 'var(--bg-black)',
                border: 'none', borderRadius: 4,
                fontSize: 11, fontWeight: 700,
                fontFamily: 'var(--font-serif)',
                cursor: 'pointer', flexShrink: 0,
                letterSpacing: '0.05em',
              }}>
              保存
            </button>
          </div>
        </div>
      </div>

      {/* 大盘概览卡片 */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 12,
        marginBottom: 24,
      }}>
        <StatCard label="修行天数" value={totalDays} unit="天" icon="🗓️" />
        <StatCard
          label="本周频次"
          value={weeklyCount}
          unit="次"
          icon={isOverworked ? '⚠️' : '🔥'}
          warn={isOverworked}
        />
        <StatCard
          label="本周放纵餐"
          value={cheatMeals}
          unit="次"
          icon="🍕"
          editable
          onAdd={() => adjustCheatMeals(1)}
          onSub={() => adjustCheatMeals(-1)}
        />
      </div>

      {/* 疲劳警示 */}
      {isOverworked && (
        <div style={{
          padding: '10px 16px',
          background: 'var(--red-warn)',
          border: '1px solid rgba(231, 76, 60, 0.3)',
          borderRadius: 4,
          marginBottom: 24,
          fontSize: 13,
          color: '#E74C3C',
          fontFamily: 'var(--font-serif)',
        }}>
          修行有度，过犹不及 — 本周训练频次已达 {weeklyCount} 次，建议适当休整。
        </div>
      )}

      {/* 各部位修习 */}
      <div style={{ marginBottom: 24 }}>
        <h3 style={{
          fontFamily: 'var(--font-serif)',
          fontSize: 14,
          color: 'var(--gold)',
          marginBottom: 12,
          letterSpacing: '0.1em',
        }}>
          各部位修习
        </h3>
        <div style={{
          background: 'rgba(255,255,255,0.02)',
          borderRadius: 6,
          border: '1px solid var(--border-subtle)',
          overflow: 'hidden',
        }}>
          {BODY_PARTS.map(part => {
            const stats = partStats[part.key]
            return (
              <div key={part.key} style={{
                display: 'flex',
                alignItems: 'center',
                padding: '10px 16px',
                borderBottom: '1px solid var(--border-subtle)',
                fontSize: 13,
              }}>
                <span style={{
                  width: 8, height: 8, borderRadius: '50%',
                  background: part.color, marginRight: 12, flexShrink: 0,
                }} />
                <span style={{
                  flex: 1,
                  fontFamily: 'var(--font-serif)',
                  letterSpacing: '0.05em',
                }}>
                  {part.label}
                </span>
                <span style={{ color: 'var(--text-secondary)', marginRight: 24 }}>
                  {stats ? `${stats.count} 次` : '—'}
                </span>
                <span style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  color: 'var(--silver)',
                }}>
                  {stats ? `${Math.round(stats.volume).toLocaleString()} kg` : '—'}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {/* 修行周志 */}
      <div style={{ marginBottom: 24 }}>
        <h3 style={{
          fontFamily: 'var(--font-serif)',
          fontSize: 14,
          color: 'var(--gold)',
          marginBottom: 12,
          letterSpacing: '0.1em',
        }}>
          修行周志
        </h3>
        {weeklyStats.length === 0 ? (
          <p style={{
            fontSize: 13, color: 'var(--text-secondary)',
            textAlign: 'center', padding: 24,
            fontFamily: 'var(--font-serif)',
          }}>
            尚无记录
          </p>
        ) : (
          <div style={{
            background: 'rgba(255,255,255,0.02)',
            borderRadius: 6,
            border: '1px solid var(--border-subtle)',
            overflow: 'hidden',
            maxHeight: 360,
            overflowY: 'auto',
          }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th style={thStyle}>年</th>
                  <th style={thStyle}>月</th>
                  <th style={thStyle}>第几周</th>
                  <th style={thStyle}>训练次数</th>
                  <th style={thStyle}>训练部位</th>
                </tr>
              </thead>
              <tbody>
                {weeklyStats.map(row => (
                  <tr key={row.sunday.toISOString()} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={tdStyle}>{row.year}</td>
                    <td style={tdStyle}>{MONTHS[row.month - 1]}</td>
                    <td style={{ ...tdStyle, fontFamily: 'var(--font-mono)', color: 'var(--gold)' }}>
                      第{row.weekOfMonth}周
                    </td>
                    <td style={{ ...tdStyle, fontFamily: 'var(--font-mono)' }}>{row.count} 次</td>
                    <td style={tdStyle}>
                      {row.parts.map(p => BODY_PARTS.find(b => b.key === p)?.label || p).join('、')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 历史记录 */}
      <WorkoutLog workouts={state.workouts} bodyWeights={bodyWeights} onDelete={handleDelete} />

    </div>
  )
}

/** 修行日志：按日期折叠分组 */
function WorkoutLog({ workouts, bodyWeights, onDelete }) {
  const [expandedDates, setExpandedDates] = useState(new Set())

  const grouped = useMemo(() => {
    const map = {}
    workouts.forEach(w => {
      const day = w.date.slice(0, 10)
      if (!map[day]) map[day] = []
      map[day].push(w)
    })
    return Object.entries(map)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 30)
      .map(([date, items]) => {
        const totalVolume = items.reduce((s, w) => s + (w.volume || 0), 0)
        // 优先取 workout 中的体重，其次取独立存储的体重
        const fromWorkout = items.find(w => Number(w.bodyWeight) > 0)
        const bw = fromWorkout?.bodyWeight || bodyWeights[date] || 0
        const types = [...new Set(items.map(w => w.trainingType))]
        const parts = [...new Set(items.filter(w => w.trainingType !== 'cardio').map(w => w.bodyPart))]
        return { date, items, totalVolume, bodyWeight: bw, types, parts }
      })
  }, [workouts, bodyWeights])

  const toggle = (date) => {
    setExpandedDates(prev => {
      const next = new Set(prev)
      next.has(date) ? next.delete(date) : next.add(date)
      return next
    })
  }

  if (workouts.length === 0) {
    return (
      <div>
        <h3 style={sectionTitleStyle}>修行日志</h3>
        <p style={{
          fontSize: 13, color: 'var(--text-secondary)',
          textAlign: 'center', padding: 32,
          fontFamily: 'var(--font-serif)',
        }}>
          尚无记录，点击右上「淬体」开始第一次修行
        </p>
      </div>
    )
  }

  return (
    <div>
      <h3 style={sectionTitleStyle}>修行日志</h3>
      <div style={{
        background: 'rgba(255,255,255,0.02)',
        borderRadius: 6,
        border: '1px solid var(--border-subtle)',
        overflow: 'hidden',
        maxHeight: 420,
        overflowY: 'auto',
      }}>
        {/* Column headers */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          padding: '8px 16px', fontSize: 11,
          color: 'var(--text-secondary)',
          borderBottom: '1px solid var(--border-subtle)',
          fontFamily: 'var(--font-serif)', letterSpacing: '0.05em',
        }}>
          <span style={{ width: 14, flexShrink: 0 }} />
          <span style={{ width: 90, flexShrink: 0 }}>日期</span>
          <span style={{ width: 52, textAlign: 'right', flexShrink: 0 }}>体重</span>
          <span style={{ flexShrink: 0, width: 24 }} />
          <span style={{ flex: 1 }}>训练部位</span>
          <span style={{ flexShrink: 0, width: 36 }} />
          <span style={{ width: 72, textAlign: 'right', flexShrink: 0 }}>容量</span>
        </div>
        {grouped.map(({ date, items, totalVolume, bodyWeight, types, parts }) => {
          const isExpanded = expandedDates.has(date)
          const hasCardio = types.includes('cardio')
          const hasAnaerobic = types.includes('anaerobic')
          return (
            <div key={date} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              {/* Summary row */}
              <div
                onClick={() => toggle(date)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '10px 16px', cursor: 'pointer',
                  fontSize: 12, userSelect: 'none',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                <span style={{ color: 'var(--gold)', width: 14, flexShrink: 0 }}>
                  {isExpanded ? '▼' : '▶'}
                </span>
                <span style={{ color: 'var(--silver)', fontFamily: 'var(--font-mono)', width: 90, flexShrink: 0 }}>
                  {new Date(date).toLocaleDateString('zh-CN')}
                </span>
                <span style={{
                  color: bodyWeight > 0 ? 'var(--gold)' : 'var(--text-secondary)',
                  fontSize: 11, fontFamily: 'var(--font-mono)',
                  width: 52, textAlign: 'right', flexShrink: 0,
                }}>
                  {bodyWeight > 0 ? `${bodyWeight} kg` : '—'}
                </span>
                <span style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                  {hasAnaerobic && <span style={{ color: '#E74C3C' }}>🏋</span>}
                  {hasCardio && <span style={{ color: '#2ECC71' }}>🏃</span>}
                </span>
                <span style={{
                  flex: 1, color: 'var(--text-secondary)',
                  fontFamily: 'var(--font-serif)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>
                  {parts.map(p => BODY_PARTS.find(b => b.key === p)?.label || p).join(' · ')}
                </span>
                <span style={{ color: 'var(--text-secondary)', fontSize: 11, flexShrink: 0 }}>
                  {items.length}组
                </span>
                <span style={{
                  fontFamily: 'var(--font-mono)', fontSize: 11,
                  color: totalVolume > 0 ? 'var(--gold)' : 'var(--text-secondary)',
                  width: 72, textAlign: 'right', flexShrink: 0,
                }}>
                  {totalVolume > 0 ? Math.round(totalVolume).toLocaleString() : '—'}
                </span>
              </div>

              {/* Detail rows */}
              {isExpanded && (
                <div style={{
                  background: 'rgba(0,0,0,0.15)',
                  borderTop: '1px solid var(--border-subtle)',
                }}>
                  {items.map(w => {
                    const isCardio = w.trainingType === 'cardio'
                    return (
                      <div key={w.id} style={{
                        display: 'flex', alignItems: 'center', gap: 8,
                        padding: '7px 16px 7px 42px',
                        fontSize: 11,
                        borderBottom: '1px solid rgba(255,255,255,0.03)',
                      }}>
                        <span style={{ color: isCardio ? '#2ECC71' : '#E74C3C', width: 40, flexShrink: 0 }}>
                          {isCardio ? '🏃 有氧' : '🏋 无氧'}
                        </span>
                        <span style={{ color: 'var(--text-secondary)', width: 36, flexShrink: 0 }}>
                          {isCardio ? '—' : BODY_PARTS.find(p => p.key === w.bodyPart)?.label || w.bodyPart}
                        </span>
                        <span style={{ flex: 1, color: 'var(--silver)', fontFamily: 'var(--font-serif)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {isCardio ? '—' : (w.exercise || (w.equipment === 'free' ? '自由' : '固定'))}
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--silver)', width: 52, textAlign: 'right', flexShrink: 0 }}>
                          {isCardio ? '—' : `${w.weight} kg`}
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', width: 44, textAlign: 'right', flexShrink: 0 }}>
                          {isCardio ? '—' : `${w.sets}×${w.reps}`}
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--gold)', width: 56, textAlign: 'right', flexShrink: 0 }}>
                          {isCardio ? '—' : Math.round(w.volume).toLocaleString()}
                        </span>
                        <button
                          onClick={(e) => { e.stopPropagation(); onDelete(w.id) }}
                          style={{
                            background: 'transparent',
                            border: '1px solid rgba(231,76,60,0.25)',
                            color: '#E74C3C', fontSize: 10,
                            cursor: 'pointer', padding: '1px 6px',
                            borderRadius: 3, flexShrink: 0,
                            fontFamily: 'var(--font-serif)',
                          }}>
                          删
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

const sectionTitleStyle = {
  fontFamily: 'var(--font-serif)',
  fontSize: 14,
  color: 'var(--gold)',
  marginBottom: 12,
  letterSpacing: '0.1em',
}

function StatCard({ label, value, unit, icon, warn, editable, onAdd, onSub }) {
  return (
    <div style={{
      padding: '16px',
      background: warn ? 'var(--red-warn)' : 'rgba(255,255,255,0.03)',
      borderRadius: 6,
      border: warn ? '1px solid rgba(231, 76, 60, 0.3)' : '1px solid var(--border-subtle)',
      transition: 'all 0.3s',
    }}>
      <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 8, letterSpacing: '0.05em' }}>
        {label}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {editable && (
          <button onClick={onSub} style={counterBtnStyle}>−</button>
        )}
        <span style={{ fontSize: 28, fontWeight: 700, fontFamily: 'var(--font-mono)', color: warn ? '#E74C3C' : 'var(--silver)' }}>
          {value}
        </span>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{unit}</span>
        {editable && (
          <button onClick={onAdd} style={counterBtnStyle}>+</button>
        )}
        <span style={{ marginLeft: 'auto', fontSize: 18 }}>{icon}</span>
      </div>
    </div>
  )
}

const counterBtnStyle = {
  width: 24, height: 24,
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  background: 'rgba(212,175,55,0.1)',
  border: '1px solid rgba(212,175,55,0.3)',
  color: 'var(--gold)',
  fontSize: 14, fontWeight: 700,
  cursor: 'pointer', borderRadius: 4,
  fontFamily: 'var(--font-mono)', lineHeight: 1, padding: 0,
}

// Quick entry styles
const quickColStyle = {
  background: 'rgba(255,255,255,0.03)',
  borderRadius: 8,
  border: '1px solid var(--border-subtle)',
  padding: '16px 12px',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 12,
}
const quickLabelStyle = {
  fontSize: 12, fontFamily: 'var(--font-serif)',
  color: 'var(--gold)', letterSpacing: '0.05em',
}
const dateInputStyle = {
  background: 'transparent', border: '1px solid var(--border-subtle)',
  borderRadius: 4, color: 'var(--silver)', fontSize: 13,
  fontFamily: 'var(--font-mono)', padding: '8px 10px',
  textAlign: 'center', outline: 'none', width: '100%',
}
const typeBtnStyle = {
  padding: '10px 12px', borderRadius: 6, fontSize: 13,
  fontFamily: 'var(--font-serif)', cursor: 'pointer',
  transition: 'all 0.2s', width: '100%',
}
const weightInputStyle = {
  width: 70, background: 'transparent',
  border: '1px solid var(--border-subtle)', borderRadius: 4,
  color: 'var(--silver)', fontSize: 26, fontWeight: 700,
  fontFamily: 'var(--font-mono)', textAlign: 'center',
  outline: 'none', padding: '6px 4px',
}

const thStyle = {
  padding: '8px 12px', textAlign: 'left',
  fontWeight: 500, fontSize: 11, letterSpacing: '0.05em',
}

const tdStyle = { padding: '8px 12px', color: 'var(--silver)' }

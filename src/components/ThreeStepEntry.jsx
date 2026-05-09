import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { v4 as uuid } from 'uuid'
import { useApp } from '../store/AppContext'
import { addWorkout as dbAddWorkout, getPRRecord, updatePRRecord, setBodyWeight } from '../store/db'
import {
  BODY_PARTS, EXERCISES,
  EQUIPMENT_COEFFICIENTS, checkPR,
} from '../utils/calculator'

export default function ThreeStepEntry() {
  const { state, selectPart, setEntryStep,
    addWorkout, updatePRRecord: ctxUpdatePR, triggerVision, resetEntry } = useApp()
  const [submitting, setSubmitting] = useState(false)

  // Local state for selected exercise and session tracking
  const [selectedExercise, setSelectedExercise] = useState(null) // { key, label, equipment }
  const [sessionCount, setSessionCount] = useState(0) // how many exercises added this session

  const currentStep = state.entryStep
  const bodyPart = state.selectedPart
  const exercises = bodyPart ? (EXERCISES[bodyPart] || []) : []

  // Submit one exercise (with per-set data) and return to exercise selection
  const handleSubmit = useCallback(async (setCount, setDetails) => {
    if (!setCount || !setDetails.length || !selectedExercise) return

    setSubmitting(true)
    const coefficient = EQUIPMENT_COEFFICIENTS[selectedExercise.equipment] || 1.0

    // Aggregate from per-set data
    let totalVolume = 0
    let totalWeight = 0
    let totalReps = 0
    setDetails.forEach(s => {
      const w = Number(s.weight)
      const r = Number(s.reps)
      totalVolume += w * r * coefficient
      totalWeight += w
      totalReps += r
    })
    const avgWeight = Math.round((totalWeight / setDetails.length) * 10) / 10

    const bw = Number(state.todayWeight) || 0
    const dateKey = (state.entryDate || new Date().toISOString()).slice(0, 10)

    // Persist body weight independently
    if (bw > 0) await setBodyWeight(dateKey, bw)

    const prKey = `${bodyPart}_${selectedExercise.equipment}`

    const workout = {
      id: uuid(),
      date: state.entryDate || new Date().toISOString(),
      bodyPart,
      equipment: selectedExercise.equipment,
      exercise: selectedExercise.label,
      weight: avgWeight,
      sets: setCount,
      reps: totalReps,
      volume: totalVolume,
      trainingType: state.trainingType || 'anaerobic',
      bodyWeight: bw,
      setDetails,
    }

    await dbAddWorkout(workout)
    addWorkout(workout)

    const historyPR = state.prRecords[prKey] || await getPRRecord(prKey)
    const prResult = checkPR(totalVolume, historyPR)

    if (prResult.isNewRecord) {
      await updatePRRecord(prKey, { maxVolume: totalVolume, date: workout.date })
      ctxUpdatePR(prKey, { maxVolume: totalVolume, date: workout.date })
    }

    if (prResult.isPR) {
      triggerVision({ ...prResult, bodyPart, volume: totalVolume, prKey })
    }

    setSessionCount(c => c + 1)
    setSelectedExercise(null)
    setEntryStep(1) // back to exercise selection
    setSubmitting(false)
  }, [state, bodyPart, selectedExercise, addWorkout, ctxUpdatePR, triggerVision, setEntryStep])

  // Finish session
  const handleFinish = useCallback(() => {
    resetEntry()
    setSelectedExercise(null)
    setSessionCount(0)
  }, [resetEntry])

  return (
    <div style={{ padding: '16px 20px', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Step indicator */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 4, marginBottom: 20, flexShrink: 0 }}>
        {['择部位', '选动作', '填数据'].map((label, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <div style={{
              width: 26, height: 26, borderRadius: '50%',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 11, fontWeight: 700, fontFamily: 'var(--font-mono)',
              background: i <= currentStep ? 'var(--gold)' : 'rgba(255,255,255,0.06)',
              color: i <= currentStep ? 'var(--bg-black)' : 'var(--text-secondary)',
              transition: 'all 0.3s',
            }}>{i + 1}</div>
            <span style={{
              fontSize: 11, fontFamily: 'var(--font-serif)',
              color: i <= currentStep ? 'var(--silver)' : 'var(--text-secondary)',
            }}>{label}</span>
            {i < 2 && (
              <div style={{
                width: 20, height: 1,
                background: i < currentStep ? 'var(--gold)' : 'rgba(255,255,255,0.1)',
                margin: '0 2px',
              }} />
            )}
          </div>
        ))}
        {sessionCount > 0 && (
          <span style={{ marginLeft: 12, fontSize: 11, color: 'var(--gold)', fontFamily: 'var(--font-mono)' }}>
            +{sessionCount}
          </span>
        )}
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Step 0: Body part */}
        {currentStep === 0 && (
          <StepBodyPart
            selected={bodyPart}
            onSelect={(part) => { selectPart(part); setEntryStep(1) }}
          />
        )}

        {/* Step 1: Exercise picker (slot machine) */}
        {currentStep === 1 && (
          <StepExercise
            exercises={exercises}
            selected={selectedExercise}
            onSelect={(ex) => setSelectedExercise(ex)}
            onConfirm={() => setEntryStep(2)}
            onBack={() => { selectPart(null); setSelectedExercise(null); setEntryStep(0) }}
            onFinish={handleFinish}
            sessionCount={sessionCount}
          />
        )}

        {/* Step 2: Data entry */}
        {currentStep === 2 && (
          <StepData
            exerciseName={selectedExercise?.label}
            onSubmit={handleSubmit}
            submitting={submitting}
            onBack={() => setEntryStep(1)}
          />
        )}
      </div>
    </div>
  )
}

/** Step 1: Body part selection */
function StepBodyPart({ selected, onSelect }) {
  return (
    <div style={{ flex: 1 }}>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16, textAlign: 'center', fontFamily: 'var(--font-serif)' }}>
        选择目标肌群
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        {BODY_PARTS.map(part => (
          <button key={part.key} onClick={() => onSelect(part.key)}
            style={{
              padding: '16px 8px',
              background: selected === part.key ? `${part.color}20` : 'rgba(255,255,255,0.03)',
              border: selected === part.key ? `1px solid ${part.color}` : '1px solid var(--border-subtle)',
              borderRadius: 8, color: 'var(--silver)', cursor: 'pointer', transition: 'all 0.25s',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
            }}>
            <span style={{ width: 32, height: 32, borderRadius: '50%', background: `${part.color}30`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>●</span>
            <span style={{ fontSize: 13, fontFamily: 'var(--font-serif)', letterSpacing: '0.05em' }}>{part.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** Step 2: Exercise picker with up/down buttons + custom add */
function StepExercise({ exercises, selected, onSelect, onConfirm, onBack, onFinish, sessionCount }) {
  const [customList, setCustomList] = useState([]) // user-added exercises
  const [showAddInput, setShowAddInput] = useState(false)
  const [customName, setCustomName] = useState('')
  const inputRef = useRef(null)

  // Merge preset + custom
  const allExercises = useMemo(
    () => [...exercises, ...customList],
    [exercises, customList]
  )

  // Current index
  const idx = allExercises.findIndex(e => e.key === selected?.key)
  const currentIdx = idx >= 0 ? idx : 0

  // Auto-select first
  useEffect(() => {
    if (allExercises.length > 0 && !selected) {
      onSelect(allExercises[0])
    }
  }, [allExercises.length > 0])

  const moveUp = useCallback(() => {
    const newIdx = Math.max(0, currentIdx - 1)
    if (allExercises[newIdx]) onSelect(allExercises[newIdx])
  }, [currentIdx, allExercises, onSelect])

  const moveDown = useCallback(() => {
    const newIdx = Math.min(allExercises.length - 1, currentIdx + 1)
    if (allExercises[newIdx]) onSelect(allExercises[newIdx])
  }, [currentIdx, allExercises, onSelect])

  const handleAddCustom = useCallback(() => {
    const name = customName.trim()
    if (!name) return
    const newEx = { key: `custom_${Date.now()}`, label: name, equipment: 'free' }
    setCustomList(prev => [...prev, newEx])
    onSelect(newEx)
    setCustomName('')
    setShowAddInput(false)
  }, [customName, onSelect])

  // Keyboard navigation
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'ArrowUp') { e.preventDefault(); moveUp() }
      if (e.key === 'ArrowDown') { e.preventDefault(); moveDown() }
      if (e.key === 'Enter' && !showAddInput) { e.preventDefault(); onConfirm() }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [moveUp, moveDown, onConfirm, showAddInput])

  // Focus input when shown
  useEffect(() => {
    if (showAddInput && inputRef.current) inputRef.current.focus()
  }, [showAddInput])

  // Visible window: show prev, current, next
  const visible = []
  if (currentIdx > 0) visible.push({ ex: allExercises[currentIdx - 1], pos: 'prev' })
  visible.push({ ex: allExercises[currentIdx], pos: 'current' })
  if (currentIdx < allExercises.length - 1) visible.push({ ex: allExercises[currentIdx + 1], pos: 'next' })

  const ITEM_H = 52

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8, textAlign: 'center', fontFamily: 'var(--font-serif)', flexShrink: 0 }}>
        选择训练动作
      </p>

      {/* Picker */}
      <div style={{
        flex: 1, position: 'relative', overflow: 'hidden',
        borderRadius: 10, margin: '0 8px',
        background: 'rgba(0,0,0,0.2)',
        border: '1px solid var(--border-subtle)',
        display: 'flex', flexDirection: 'column',
        justifyContent: 'center', alignItems: 'center',
        gap: 0,
        minHeight: ITEM_H * 3 + 20,
      }}>
        {/* Up button */}
        <button
          onClick={moveUp}
          disabled={currentIdx === 0}
          style={{
            ...arrowBtnStyle,
            opacity: currentIdx === 0 ? 0.2 : 0.7,
            marginBottom: 4,
          }}>
          ▲
        </button>

        {/* Visible items */}
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          gap: 4, width: '100%', padding: '0 16px',
        }}>
          {visible.map(({ ex, pos }) => {
            const isCurrent = pos === 'current'
            return (
              <div
                key={ex.key}
                onClick={() => onSelect(ex)}
                style={{
                  width: '100%',
                  height: ITEM_H,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  borderRadius: 8,
                  cursor: 'pointer',
                  background: isCurrent ? 'rgba(212,175,55,0.1)' : 'transparent',
                  border: isCurrent ? '1px solid rgba(212,175,55,0.35)' : '1px solid transparent',
                  transition: 'all 0.15s',
                }}>
                <span style={{
                  fontSize: isCurrent ? 17 : 13,
                  fontWeight: isCurrent ? 700 : 400,
                  fontFamily: 'var(--font-serif)',
                  color: isCurrent ? 'var(--gold)' : 'var(--text-secondary)',
                  letterSpacing: '0.08em',
                  opacity: isCurrent ? 1 : 0.45,
                  transition: 'all 0.15s',
                }}>
                  {ex.label}
                </span>
              </div>
            )
          })}
        </div>

        {/* Down button */}
        <button
          onClick={moveDown}
          disabled={currentIdx >= allExercises.length - 1}
          style={{
            ...arrowBtnStyle,
            opacity: currentIdx >= allExercises.length - 1 ? 0.2 : 0.7,
            marginTop: 4,
          }}>
          ▼
        </button>
      </div>

      {/* Counter */}
      <p style={{
        textAlign: 'center', fontSize: 11, color: 'var(--text-secondary)',
        marginTop: 4, fontFamily: 'var(--font-mono)',
      }}>
        {currentIdx + 1} / {allExercises.length}
      </p>

      {/* Add custom exercise */}
      {showAddInput && (
        <div style={{ display: 'flex', gap: 8, padding: '8px 16px', flexShrink: 0 }}>
          <input
            ref={inputRef}
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleAddCustom(); if (e.key === 'Escape') setShowAddInput(false) }}
            placeholder="输入动作名称"
            style={{
              flex: 1, background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border-subtle)',
              borderRadius: 4, color: 'var(--silver)', fontSize: 13,
              fontFamily: 'var(--font-serif)', padding: '8px 12px', outline: 'none',
            }}
          />
          <button onClick={handleAddCustom} style={addConfirmStyle}>添加</button>
          <button onClick={() => setShowAddInput(false)} style={{ ...backBtnStyle, padding: '6px 12px' }}>取消</button>
        </div>
      )}

      {/* Footer buttons */}
      <div style={{
        display: 'flex', justifyContent: 'center', gap: 8,
        padding: '4px 0', flexShrink: 0, flexWrap: 'wrap',
      }}>
        <button onClick={onBack} style={backBtnStyle}>← 重选部位</button>
        {!showAddInput && (
          <button onClick={() => setShowAddInput(true)} style={addBtnStyle}>+ 添加动作</button>
        )}
        {sessionCount > 0 && (
          <button onClick={onFinish} style={finishBtnStyle}>✓ 完成 ({sessionCount})</button>
        )}
        <button onClick={onConfirm} disabled={!selected} style={confirmBtnStyle(!selected)}>
          确定 →
        </button>
      </div>
    </div>
  )
}

/** Step 3: Data entry — first pick sets, then per-set weight+reps grid */
function StepData({ exerciseName, onSubmit, submitting, onBack }) {
  const [setCount, setSetCount] = useState('')
  const [setDetails, setSetDetails] = useState([])

  const handleSetCountChange = useCallback((value) => {
    const n = value === '' ? 0 : Math.min(20, Math.max(0, parseInt(value) || 0))
    setSetCount(value === '' ? '' : String(n))
    if (n > 0) {
      setSetDetails(prev => {
        if (prev.length === n) return prev
        const next = Array.from({ length: n }, (_, i) =>
          prev[i] || { weight: '', reps: '' }
        )
        return next
      })
    } else {
      setSetDetails([])
    }
  }, [])

  const updateSet = useCallback((index, field, value) => {
    setSetDetails(prev => {
      const next = [...prev]
      next[index] = { ...next[index], [field]: value }
      return next
    })
  }, [])

  const allFilled = setDetails.length > 0 &&
    setDetails.every(s => Number(s.weight) > 0 && Number(s.reps) > 0)

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <p style={{
        fontSize: 13, color: 'var(--text-secondary)', marginBottom: 4, textAlign: 'center', fontFamily: 'var(--font-serif)',
      }}>
        动作：<span style={{ color: 'var(--gold)', fontWeight: 700 }}>{exerciseName}</span>
      </p>
      <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 16, textAlign: 'center', fontFamily: 'var(--font-serif)' }}>
        填入修炼数据
      </p>

      {/* 组数输入 */}
      <div style={{ maxWidth: 260, margin: '0 auto', width: '100%' }}>
        <InputField label="组数" unit="sets" value={setCount} onChange={handleSetCountChange} />
      </div>

      {/* Per-set grid */}
      {setDetails.length > 0 && (
        <div style={{
          flex: 1, overflowY: 'auto', marginTop: 12,
          maxWidth: 340, margin: '12px auto 0', width: '100%',
          paddingRight: 4,
        }}>
          {setDetails.map((set, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '7px 0',
              borderBottom: '1px solid var(--border-subtle)',
            }}>
              <span style={{
                width: 46, fontSize: 12, color: 'var(--gold)',
                fontFamily: 'var(--font-serif)', flexShrink: 0,
              }}>
                第{i + 1}组
              </span>
              <input
                type="number" value={set.weight}
                onChange={e => updateSet(i, 'weight', e.target.value)}
                placeholder="重量" min="0" step="0.5"
                style={setInputStyle}
              />
              <span style={{ fontSize: 11, color: 'var(--text-secondary)', flexShrink: 0 }}>kg</span>
              <input
                type="number" value={set.reps}
                onChange={e => updateSet(i, 'reps', e.target.value)}
                placeholder="次数" min="0"
                style={{ ...setInputStyle, width: 56 }}
              />
              <span style={{ fontSize: 11, color: 'var(--text-secondary)', flexShrink: 0 }}>次</span>
            </div>
          ))}
        </div>
      )}

      {/* Submit */}
      <div style={{ marginTop: 'auto', display: 'flex', gap: 10, justifyContent: 'center', paddingTop: 12, flexShrink: 0 }}>
        <button onClick={() => { setSetCount(''); setSetDetails([]); onBack() }} style={backBtnStyle}>← 返回</button>
        <button onClick={() => onSubmit(Number(setCount), setDetails)} disabled={!allFilled || submitting}
          style={{
            padding: '12px 28px',
            background: allFilled ? 'var(--gold)' : 'rgba(212,175,55,0.2)',
            color: allFilled ? 'var(--bg-black)' : 'var(--text-secondary)',
            border: 'none', borderRadius: 4, fontSize: 13, fontWeight: 700,
            fontFamily: 'var(--font-serif)', letterSpacing: '0.1em',
            cursor: allFilled ? 'pointer' : 'not-allowed', transition: 'all 0.3s',
          }}>
          {submitting ? '天道判定中...' : '刻入并继续'}
        </button>
      </div>
    </div>
  )
}

function InputField({ label, unit, value, onChange }) {
  return (
    <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: 6, border: '1px solid var(--border-subtle)', padding: '12px 16px', display: 'flex', alignItems: 'center' }}>
      <span style={{ fontSize: 13, color: 'var(--gold)', fontFamily: 'var(--font-serif)', width: 48, letterSpacing: '0.05em' }}>{label}</span>
      <input type="number" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" min="0" step="0.5"
        style={{ flex: 1, background: 'transparent', border: 'none', color: 'var(--silver)', fontSize: 24, fontWeight: 700, fontFamily: 'var(--font-mono)', textAlign: 'center', outline: 'none' }} />
      <span style={{ fontSize: 11, color: 'var(--text-secondary)', width: 40, textAlign: 'right' }}>{unit}</span>
    </div>
  )
}

// Shared styles
const backBtnStyle = {
  padding: '9px 16px', background: 'transparent',
  border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)',
  fontSize: 12, cursor: 'pointer', borderRadius: 4,
  fontFamily: 'var(--font-serif)', letterSpacing: '0.05em',
}
const confirmBtnStyle = (disabled) => ({
  padding: '9px 20px',
  background: disabled ? 'rgba(212,175,55,0.15)' : 'var(--gold)',
  color: disabled ? 'var(--text-secondary)' : 'var(--bg-black)',
  border: 'none', borderRadius: 4, fontSize: 12, fontWeight: 700,
  fontFamily: 'var(--font-serif)', cursor: disabled ? 'not-allowed' : 'pointer',
  letterSpacing: '0.05em', transition: 'all 0.3s',
})
const finishBtnStyle = {
  padding: '9px 16px',
  background: 'rgba(46,204,113,0.1)',
  border: '1px solid rgba(46,204,113,0.4)',
  color: '#2ECC71', borderRadius: 4, fontSize: 12,
  fontFamily: 'var(--font-serif)', cursor: 'pointer',
  letterSpacing: '0.05em',
}
const arrowBtnStyle = {
  background: 'transparent',
  border: 'none',
  color: 'var(--gold)',
  fontSize: 18,
  cursor: 'pointer',
  padding: '8px 20px',
  fontFamily: 'var(--font-mono)',
  transition: 'opacity 0.2s',
}
const addBtnStyle = {
  padding: '9px 14px',
  background: 'transparent',
  border: '1px dashed rgba(212,175,55,0.3)',
  color: 'var(--gold)',
  borderRadius: 4, fontSize: 12,
  fontFamily: 'var(--font-serif)',
  cursor: 'pointer', letterSpacing: '0.05em',
}
const addConfirmStyle = {
  padding: '8px 16px',
  background: 'var(--gold)',
  color: 'var(--bg-black)',
  border: 'none', borderRadius: 4, fontSize: 12, fontWeight: 700,
  fontFamily: 'var(--font-serif)', cursor: 'pointer',
}
const setInputStyle = {
  width: 64,
  background: 'rgba(255,255,255,0.05)',
  border: '1px solid var(--border-subtle)',
  borderRadius: 4,
  color: 'var(--silver)',
  fontSize: 16, fontWeight: 700,
  fontFamily: 'var(--font-mono)',
  textAlign: 'center',
  outline: 'none',
  padding: '5px 4px',
}

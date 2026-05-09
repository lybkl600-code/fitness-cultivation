import { createContext, useContext, useReducer, useCallback } from 'react'

const AppContext = createContext(null)

const initialState = {
  // UI 模式: 'tranquil' (静谧大盘) | 'forge' (淬体录入) | 'vision' (异象)
  mode: 'tranquil',
  // 当前录入步骤: 0=日期/类型/体重, 1=部位, 2=器械, 3=数据
  entryStep: 0,
  trainingType: null, // 'anaerobic' | 'cardio'
  entryDate: new Date().toISOString().slice(0, 10),
  todayWeight: '',
  selectedPart: null,
  selectedEquipment: null,
  // 录入数据 (无氧用)
  entryData: { weight: '', sets: '', reps: '' },
  // 训练记录列表
  workouts: [],
  // 用户围度
  measurements: null,
  // PR 记录 { 'chest_free': {maxVolume, date}, ... }
  prRecords: {},
  // 异象状态
  visionActive: false,
  lastPR: null,
}

function reducer(state, action) {
  switch (action.type) {
    case 'SET_MODE':
      return { ...state, mode: action.payload }

    case 'SET_ENTRY_STEP':
      return { ...state, entryStep: action.payload }

    case 'SELECT_PART':
      return { ...state, selectedPart: action.payload }

    case 'SELECT_EQUIPMENT':
      return { ...state, selectedEquipment: action.payload }

    case 'SET_TRAINING_TYPE':
      return { ...state, trainingType: action.payload }

    case 'SET_ENTRY_DATE':
      return { ...state, entryDate: action.payload }

    case 'SET_TODAY_WEIGHT':
      return { ...state, todayWeight: action.payload }

    case 'SET_ENTRY_DATA':
      return { ...state, entryData: { ...state.entryData, ...action.payload } }

    case 'RESET_ENTRY':
      return {
        ...state,
        entryStep: 0,
        trainingType: null,
        entryDate: new Date().toISOString().slice(0, 10),
        todayWeight: '',
        selectedPart: null,
        selectedEquipment: null,
        entryData: { weight: '', sets: '', reps: '' },
        mode: 'tranquil',
      }

    case 'SET_WORKOUTS':
      return { ...state, workouts: action.payload }

    case 'ADD_WORKOUT':
      return { ...state, workouts: [...state.workouts, action.payload] }

    case 'REMOVE_WORKOUT':
      return { ...state, workouts: state.workouts.filter(w => w.id !== action.payload) }

    case 'SET_MEASUREMENTS':
      return { ...state, measurements: action.payload }

    case 'SET_PR_RECORDS':
      return { ...state, prRecords: action.payload }

    case 'UPDATE_PR_RECORD':
      return {
        ...state,
        prRecords: { ...state.prRecords, [action.payload.prKey]: action.payload.record },
      }

    case 'TRIGGER_VISION':
      return {
        ...state,
        mode: 'vision',
        visionActive: true,
        lastPR: action.payload,
      }

    case 'DISMISS_VISION':
      return { ...state, mode: 'tranquil', visionActive: false, lastPR: null }

    default:
      return state
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState)

  const setMode = useCallback((mode) => dispatch({ type: 'SET_MODE', payload: mode }), [])
  const selectPart = useCallback((part) => dispatch({ type: 'SELECT_PART', payload: part }), [])
  const selectEquipment = useCallback((eq) => dispatch({ type: 'SELECT_EQUIPMENT', payload: eq }), [])
  const setEntryStep = useCallback((step) => dispatch({ type: 'SET_ENTRY_STEP', payload: step }), [])
  const setEntryData = useCallback((data) => dispatch({ type: 'SET_ENTRY_DATA', payload: data }), [])
  const setTrainingType = useCallback((t) => dispatch({ type: 'SET_TRAINING_TYPE', payload: t }), [])
  const setEntryDate = useCallback((d) => dispatch({ type: 'SET_ENTRY_DATE', payload: d }), [])
  const setTodayWeight = useCallback((w) => dispatch({ type: 'SET_TODAY_WEIGHT', payload: w }), [])
  const resetEntry = useCallback(() => dispatch({ type: 'RESET_ENTRY' }), [])
  const setWorkouts = useCallback((data) => dispatch({ type: 'SET_WORKOUTS', payload: data }), [])
  const addWorkout = useCallback((w) => dispatch({ type: 'ADD_WORKOUT', payload: w }), [])
  const removeWorkout = useCallback((id) => dispatch({ type: 'REMOVE_WORKOUT', payload: id }), [])
  const setMeasurements = useCallback((m) => dispatch({ type: 'SET_MEASUREMENTS', payload: m }), [])
  const setPRRecords = useCallback((r) => dispatch({ type: 'SET_PR_RECORDS', payload: r }), [])
  const updatePRRecord = useCallback((prKey, record) =>
    dispatch({ type: 'UPDATE_PR_RECORD', payload: { prKey, record } }), [])
  const triggerVision = useCallback((data) => dispatch({ type: 'TRIGGER_VISION', payload: data }), [])
  const dismissVision = useCallback(() => dispatch({ type: 'DISMISS_VISION' }), [])

  return (
    <AppContext.Provider value={{
      state, dispatch,
      setMode, selectPart, selectEquipment, setEntryStep, setEntryData,
      setTrainingType, setEntryDate, setTodayWeight, resetEntry,
      setWorkouts, addWorkout, removeWorkout, setMeasurements, setPRRecords,
      updatePRRecord, triggerVision, dismissVision,
    }}>
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}

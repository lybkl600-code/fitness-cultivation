import { openDB } from 'idb'

const DB_NAME = 'FitnessCultivation'
const DB_VERSION = 2

let dbPromise = null

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('workouts')) {
          const store = db.createObjectStore('workouts', { keyPath: 'id' })
          store.createIndex('date', 'date')
          store.createIndex('bodyPart', 'bodyPart')
        }
        if (!db.objectStoreNames.contains('measurements')) {
          db.createObjectStore('measurements', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('prRecords')) {
          db.createObjectStore('prRecords', { keyPath: 'prKey' })
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' })
        }
      },
    })
  }
  return dbPromise
}

// --- 训练记录 ---

export async function addWorkout(workout) {
  const db = await getDB()
  await db.add('workouts', workout)
  return workout
}

export async function getAllWorkouts() {
  const db = await getDB()
  return db.getAllFromIndex('workouts', 'date')
}

export async function getWorkoutsByBodyPart(bodyPart) {
  const db = await getDB()
  return db.getAllFromIndex('workouts', 'bodyPart', bodyPart)
}

export async function deleteWorkout(id) {
  const db = await getDB()
  await db.delete('workouts', id)
}

// --- 用户围度 ---

export async function saveMeasurements(measurements) {
  const db = await getDB()
  await db.put('measurements', { id: 'user_measurements', ...measurements })
}

export async function getMeasurements() {
  const db = await getDB()
  return db.get('measurements', 'user_measurements')
}

// --- PR 记录 ---

export async function getPRRecord(prKey) {
  const db = await getDB()
  return db.get('prRecords', prKey)
}

export async function updatePRRecord(prKey, record) {
  const db = await getDB()
  await db.put('prRecords', { prKey, ...record })
}

export async function getAllPRRecords() {
  const db = await getDB()
  return db.getAll('prRecords')
}

// --- 放纵餐计数 ---

export async function getCheatMeals(weekKey) {
  const db = await getDB()
  const entry = await db.get('settings', 'cheatMeals')
  if (!entry) return 0
  if (entry.weekKey !== weekKey) return 0
  return entry.count ?? 0
}

export async function setCheatMeals(weekKey, count) {
  const db = await getDB()
  await db.put('settings', { key: 'cheatMeals', weekKey, count })
}

// --- 每日体重 ---

export async function getBodyWeight(dateKey) {
  const db = await getDB()
  const entry = await db.get('settings', `bodyWeight_${dateKey}`)
  return entry?.weight ?? null
}

export async function setBodyWeight(dateKey, weight) {
  const db = await getDB()
  await db.put('settings', { key: `bodyWeight_${dateKey}`, weight })
}

export async function getBodyWeights() {
  const db = await getDB()
  const all = await db.getAll('settings')
  const result = {}
  all.forEach(s => {
    if (s.key?.startsWith('bodyWeight_')) {
      result[s.key.replace('bodyWeight_', '')] = s.weight
    }
  })
  return result
}

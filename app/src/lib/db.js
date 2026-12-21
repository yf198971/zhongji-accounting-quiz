const DB_NAME = 'zhongji_kuati_db'
const VERSION = 3
export const STORES = ['questions', 'progress', 'records', 'daily', 'settings', 'sources', 'notes', 'sessions']

let dbPromise = null

function openDB() {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          const key = name === 'settings' ? 'key' : name === 'questions' ? 'id' : name === 'progress' ? 'qid' : name === 'daily' ? 'date' : 'id'
          const store = db.createObjectStore(name, { keyPath: key })
          if (name === 'questions') {
            store.createIndex('subject', 'subject', { unique: false })
            store.createIndex('type', 'type', { unique: false })
            store.createIndex('source', 'source', { unique: false })
            store.createIndex('chapterNo', 'chapterNo', { unique: false })
          }
        }
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

function wrap(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function withStore(name, mode, fn) {
  const db = await openDB()
  const tx = db.transaction(name, mode)
  const store = tx.objectStore(name)
  let result
  try { result = fn(store) } catch (e) { tx.abort(); throw e }
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error || new Error('transaction aborted'))
  })
  return result
}

export const getAll = (name) => withStore(name, 'readonly', (s) => wrap(s.getAll()))
export const get = (name, key) => withStore(name, 'readonly', (s) => wrap(s.get(key)))
export const put = (name, value) => withStore(name, 'readwrite', (s) => s.put(value))
export const putMany = (name, values) => withStore(name, 'readwrite', (s) => { for (const v of values) s.put(v) })
export const remove = (name, key) => withStore(name, 'readwrite', (s) => s.delete(key))
export const clearStore = (name) => withStore(name, 'readwrite', (s) => s.clear())
export const countStore = (name) => withStore(name, 'readonly', (s) => wrap(s.count()))

export const DEFAULT_SETTINGS = {
  dailyCount: 20,
  wrongRemoveThreshold: 2,
  multiPartial: true,
  showExplainImmediately: true,
  lastDailyDate: '',
  streak: 0,
  srsEnabled: true,
  reviewRatio: 0.7,
  dailyNewQuota: 4,
}

export async function loadAll() {
  const out = {}
  for (const s of STORES) out[s] = await getAll(s)
  const settings = {}
  for (const row of out.settings) settings[row.key] = row.value
  out.settings = { ...DEFAULT_SETTINGS, ...settings }
  return out
}

export async function importBackup(data) {
  if (!data || typeof data !== 'object') throw new Error('备份文件格式不正确')
  for (const s of STORES) {
    if (!Array.isArray(data[s])) continue
    await clearStore(s)
    if (data[s].length) await putMany(s, data[s])
  }
}

export async function exportBackup() {
  const data = { version: 1, exportedAt: new Date().toISOString(), app: '中级会计刷题助手' }
  for (const s of STORES) data[s] = await getAll(s)
  return data
}

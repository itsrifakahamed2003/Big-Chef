import { openDB } from 'idb'

const DB_NAME    = 'big-chef-offline'
const DB_VERSION = 1
const STORE      = 'order_queue'

let dbPromise = null

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id' })
          store.createIndex('by_timestamp', 'timestamp')
        }
      },
    })
  }
  return dbPromise
}

export async function enqueueOrder(payload) {
  const db = await getDb()
  await db.put(STORE, { ...payload, retries: 0, lastAttempt: null, timestamp: Date.now() })
}

export async function getQueue() {
  const db = await getDb()
  return db.getAllFromIndex(STORE, 'by_timestamp')
}

export async function removeFromQueue(id) {
  const db = await getDb()
  await db.delete(STORE, id)
}

export async function updateRetries(id, retries, lastAttempt) {
  const db = await getDb()
  const item = await db.get(STORE, id)
  if (item) await db.put(STORE, { ...item, retries, lastAttempt })
}

export async function getQueueCount() {
  const db = await getDb()
  return db.count(STORE)
}

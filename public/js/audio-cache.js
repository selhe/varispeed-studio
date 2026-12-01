// Saves audio files in this browser (IndexedDB), keyed by hash. Nothing is uploaded.

const DB_NAME = 'varispeed-audio';
const STORE = 'files';

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Runs one request in a transaction */
async function run(mode, makeRequest) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = makeRequest(transaction.objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => db.close();
  });
}

/** Saves a file; false if the browser refuses */
export async function saveAudio(hash, file) {
  try {
    if (navigator.storage?.persist) navigator.storage.persist();  
    await run('readwrite', (store) => store.put({ name: file.name, type: file.type, blob: file }, hash));
    return true;
  } catch {
    return false;
  }
}

/** Saved file, or null */
export async function loadAudio(hash) {
  try {
    const entry = await run('readonly', (store) => store.get(hash));
    return entry ? new File([entry.blob], entry.name, { type: entry.type }) : null;
  } catch {
    return null;
  }
}

/** Hashes saved in this browser */
export async function savedHashes() {
  try {
    return new Set(await run('readonly', (store) => store.getAllKeys()));
  } catch {
    return new Set();
  }
}

export async function removeAudio(hash) {
  try {
    await run('readwrite', (store) => store.delete(hash));
  } catch {
  }
}

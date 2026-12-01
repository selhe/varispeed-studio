// Keeps the actual audio files in THIS browser (IndexedDB), keyed by their SHA-256,
// so a library track can be played again without choosing the file each time.
// Nothing is uploaded: the server only stores the track's details.
// IndexedDB can be unavailable (e.g. some private windows), so every function
// fails softly and the app still works by opening files manually.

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

/** Runs one request inside a transaction and resolves with its result */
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

/** Saves a file; returns false if the browser refused (no space, private mode, ...) */
export async function saveAudio(hash, file) {
  try {
    if (navigator.storage?.persist) navigator.storage.persist();   // ask the browser not to evict it
    await run('readwrite', (store) => store.put({ name: file.name, type: file.type, blob: file }, hash));
    return true;
  } catch {
    return false;
  }
}

/** The saved file as a File, or null if this browser doesn't have it */
export async function loadAudio(hash) {
  try {
    const entry = await run('readonly', (store) => store.get(hash));
    return entry ? new File([entry.blob], entry.name, { type: entry.type }) : null;
  } catch {
    return null;
  }
}

/** Set of hashes saved in this browser (to show which library tracks can play right away) */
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
    // nothing to clean up
  }
}

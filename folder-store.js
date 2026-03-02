'use strict';

// ---------------------------------------------------------------------------
// IndexedDB helper for persisting a FileSystemDirectoryHandle.
// Shared by options.js (to pick the folder) and popup.js (to write files).
// ---------------------------------------------------------------------------

const _FS_DB_NAME = 'ArxivDownloaderFS';
const _FS_STORE   = 'handles';
const _FS_KEY     = 'customFolder';

function _openFSDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(_FS_DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(_FS_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

async function saveDirectoryHandle(handle) {
  const db = await _openFSDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(_FS_STORE, 'readwrite');
    tx.objectStore(_FS_STORE).put(handle, _FS_KEY);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror    = () => { db.close(); reject(tx.error); };
  });
}

async function loadDirectoryHandle() {
  const db = await _openFSDB();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(_FS_STORE, 'readonly');
    const req = tx.objectStore(_FS_STORE).get(_FS_KEY);
    req.onsuccess = () => { db.close(); resolve(req.result || null); };
    req.onerror   = () => { db.close(); reject(req.error); };
  });
}

async function clearDirectoryHandle() {
  const db = await _openFSDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(_FS_STORE, 'readwrite');
    tx.objectStore(_FS_STORE).delete(_FS_KEY);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror    = () => { db.close(); reject(tx.error); };
  });
}

// Verify we still have readwrite permission (revoked after Chrome restart).
// Must be called inside a user-gesture handler (e.g. button click).
// Returns the handle if granted, null otherwise.
async function getVerifiedHandle() {
  const handle = await loadDirectoryHandle();
  if (!handle) return null;
  try {
    const perm = await handle.queryPermission({ mode: 'readwrite' });
    if (perm === 'granted') return handle;
    const req = await handle.requestPermission({ mode: 'readwrite' });
    return req === 'granted' ? handle : null;
  } catch {
    return null;
  }
}

// Write a file into dirHandle, creating subdirectories as needed.
//   pathParts : ['NLP', 'paper.pdf']  or  ['paper.pdf']
//   data      : Blob | ArrayBuffer | Uint8Array
//   conflictAction : 'uniquify' | 'overwrite' | 'prompt'
async function writeFSFile(dirHandle, pathParts, data, conflictAction) {
  let current = dirHandle;
  for (let i = 0; i < pathParts.length - 1; i++) {
    current = await current.getDirectoryHandle(pathParts[i], { create: true });
  }

  let fileName = pathParts[pathParts.length - 1];

  if (conflictAction === 'uniquify') {
    fileName = await _uniquifyName(current, fileName);
  }
  // 'overwrite' & 'prompt' both just write (no system Save-As dialog available)

  const fileHandle = await current.getFileHandle(fileName, { create: true });
  const writable   = await fileHandle.createWritable();
  await writable.write(data instanceof Blob ? data : new Blob([data], { type: 'application/pdf' }));
  await writable.close();
}

async function _uniquifyName(dirHandle, name) {
  const dotIdx = name.lastIndexOf('.');
  const stem = dotIdx > 0 ? name.substring(0, dotIdx) : name;
  const ext  = dotIdx > 0 ? name.substring(dotIdx) : '';

  let candidate = name;
  let n = 0;
  while (true) {
    try {
      await dirHandle.getFileHandle(candidate, { create: false });
      n++;
      candidate = `${stem} (${n})${ext}`;
    } catch {
      return candidate;
    }
  }
}

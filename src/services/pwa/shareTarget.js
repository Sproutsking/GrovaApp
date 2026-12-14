const DB_NAME = "xeevia-share-target-db";
const DB_VERSION = 1;
const STORE_NAME = "incoming-shares";

function openShareDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = (event) => resolve(event.target.result);
    request.onerror = (event) => reject(event.target.error);
  });
}

export async function consumeIncomingShare(id) {
  if (!id) return null;

  const db = await openShareDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(id);
    let share = null;

    request.onsuccess = () => {
      share = request.result?.share || null;
      if (share) store.delete(id);
    };
    request.onerror = () => transaction.abort();
    transaction.oncomplete = () => {
      db.close();
      resolve(share);
    };
    transaction.onerror = () => {
      db.close();
      reject(transaction.error || new Error("Could not read the shared content"));
    };
    transaction.onabort = () => {
      db.close();
      reject(transaction.error || new Error("Reading the shared content was aborted"));
    };
  });
}

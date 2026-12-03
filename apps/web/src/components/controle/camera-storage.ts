export const RETENTION_HOURS = 78;
export const RETENTION_MS = RETENTION_HOURS * 60 * 60 * 1000;

export interface CameraRecordingMeta {
  id: string;
  cameraId: string;
  cameraName: string;
  brand: string;
  startedAt: number;
  durationSec: number;
  sizeBytes: number;
}

const DB_NAME = 'ffms_controle_dvr';
const STORE_NAME = 'recordings';

function openDvrDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveRecordingClip(meta: CameraRecordingMeta, blob: Blob): Promise<void> {
  const db = await openDvrDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ ...meta, blob });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listRecordingsAndPrune78h(): Promise<CameraRecordingMeta[]> {
  const db = await openDvrDb();
  const now = Date.now();
  const valid: CameraRecordingMeta[] = [];

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const item = cursor.value as CameraRecordingMeta & { blob?: Blob };
      if (now - Number(item.startedAt || 0) >= RETENTION_MS) {
        cursor.delete();
      } else {
        valid.push({
          id: item.id,
          cameraId: item.cameraId,
          cameraName: item.cameraName,
          brand: item.brand,
          startedAt: item.startedAt,
          durationSec: item.durationSec,
          sizeBytes: item.sizeBytes,
        });
      }
      cursor.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return valid.sort((a, b) => b.startedAt - a.startedAt);
}

export async function getRecordingBlobUrl(id: string): Promise<string | null> {
  const db = await openDvrDb();
  const item = await new Promise<(CameraRecordingMeta & { blob?: Blob }) | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  db.close();
  if (!item?.blob) return null;
  return URL.createObjectURL(item.blob);
}

export async function deleteRecordingById(id: string): Promise<void> {
  const db = await openDvrDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export function buildCameraStreamUrl(params: {
  brand: 'intelbras' | 'yoosee' | 'web';
  ip: string;
  port: string;
  username: string;
  password: string;
  channel: string;
  quality: 'hd' | 'sd';
  customUrl?: string;
}): string {
  if (params.customUrl && params.customUrl.trim()) return params.customUrl.trim();
  const user = encodeURIComponent(params.username.trim() || 'admin');
  const pass = encodeURIComponent(params.password.trim());
  const host = params.ip.trim();
  const port = params.port.trim() || '554';
  if (!host) return '';
  if (params.brand === 'intelbras') {
    const ch = params.channel.trim() || '1';
    const sub = params.quality === 'hd' ? '0' : '1';
    return `rtsp://${user}:${pass}@${host}:${port}/cam/realmonitor?channel=${ch}&subtype=${sub}`;
  }
  const path = params.quality === 'hd' ? 'onvif1' : 'onvif2';
  return `rtsp://${user}:${pass}@${host}:${port}/${path}`;
}

import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Koneksi Firestore gagal: klien sedang offline atau konfigurasi belum siap.');
      return false;
    }
    // Permission denied on /test/connection still proves live server reachability
    return true;
  }
}

testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function buildApiUrl(input: string): string {
  if (/^https?:\/\//i.test(input)) return input;
  const base = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') || '';
  if (!base) return input;
  return `${base}${input.startsWith('/') ? input : `/${input}`}`;
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Pengguna harus masuk terlebih dahulu untuk mengakses layanan ini.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  headers.set('Accept', 'application/json');
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(buildApiUrl(input), { ...init, headers });
}

export async function parseJsonResponse<T>(res: Response, endpointLabel = 'server'): Promise<T> {
  const statusInfo = `HTTP ${res.status}${res.statusText ? ` (${res.statusText})` : ''}`;
  const contentType = (res.headers.get('content-type') || '').toLowerCase();

  let rawText = '';
  try {
    rawText = await res.text();
  } catch {
    throw new Error(`Gagal membaca respons dari ${endpointLabel} (${statusInfo}).`);
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    if (!res.ok) {
      if (res.status === 404 || res.status === 405) {
        throw new Error(
          `Endpoint ${endpointLabel} menolak atau tidak menemukan rute permintaan (${statusInfo}, body kosong). Pastikan Cloudflare Worker (/api/*) atau backend API aktif melayani metode POST.`,
        );
      }
      throw new Error(
        `Layanan ${endpointLabel} mengembalikan respons kosong dengan status error (${statusInfo}). Silakan coba lagi atau periksa log server/Worker.`,
      );
    }
    throw new Error(
      `Layanan ${endpointLabel} mengembalikan respons kosong (${statusInfo}) meskipun status berhasil.`,
    );
  }

  const isHtmlContentType = contentType.includes('text/html');
  const looksLikeHtml = isHtmlContentType || trimmed.startsWith('<!') || trimmed.startsWith('<html');
  if (looksLikeHtml) {
    throw new Error(
      `Endpoint ${endpointLabel} mengembalikan halaman HTML (${statusInfo}, Content-Type: ${contentType || 'tidak diketahui'}) bukan JSON. Pastikan rute /api/* diteruskan ke Worker/backend API, bukan fallback SPA/static assets.`,
    );
  }

  const isJsonContentType = contentType.includes('application/json') || contentType.includes('+json');
  const looksLikeJsonText = trimmed.startsWith('{') || trimmed.startsWith('[');
  if (contentType && !isJsonContentType && !looksLikeJsonText) {
    throw new Error(
      `Respons dari ${endpointLabel} bertipe '${contentType}' (${statusInfo}), bukan format JSON yang diharapkan.`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error(
      `Respons dari ${endpointLabel} bukan format JSON yang valid (${statusInfo}, Content-Type: ${contentType || 'kosong'}).`,
    );
  }

  if (!res.ok) {
    const errObj =
      parsed && typeof parsed === 'object' ? (parsed as { error?: unknown; message?: unknown }) : null;
    const backendMessage =
      (typeof errObj?.error === 'string' && errObj.error.trim()) ||
      (typeof errObj?.message === 'string' && errObj.message.trim()) ||
      `Permintaan ke ${endpointLabel} gagal (${statusInfo}).`;
    throw new Error(backendMessage);
  }

  return parsed as T;
}

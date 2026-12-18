export interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  sub: string;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
  auth_time: number;
}

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface CachedJwks {
  keys: JsonWebKeyWithKid[];
  expiresAtMs: number;
}

interface JsonWebKeyWithKid extends JsonWebKey {
  kid?: string;
}

let cachedJwks: CachedJwks | null = null;

function base64UrlToUint8Array(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + padding);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const bytes = base64UrlToUint8Array(segment);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
}

async function fetchFirebaseJwks(forceRefresh = false): Promise<JsonWebKeyWithKid[]> {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && now < cachedJwks.expiresAtMs) {
    return cachedJwks.keys;
  }

  const res = await fetch(FIREBASE_JWKS_URL, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Gagal mengambil kunci publik Firebase JWKS (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as { keys?: JsonWebKeyWithKid[] };
  if (!Array.isArray(data?.keys) || data.keys.length === 0) {
    throw new Error('Respons JWKS Firebase tidak memuat daftar kunci publik.');
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;

  cachedJwks = {
    keys: data.keys,
    expiresAtMs: now + maxAgeMs,
  };
  return data.keys;
}

export async function verifyFirebaseIdToken(
  token: string,
  expectedProjectId: string,
): Promise<VerifiedFirebaseUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Format token Firebase tidak valid.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Header JWT Firebase tidak valid atau algoritma bukan RS256.');
  }

  const payload = decodeBase64UrlJson<Record<string, unknown>>(payloadB64);
  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;

  const sub = typeof payload.sub === 'string' ? payload.sub : '';
  const aud = typeof payload.aud === 'string' ? payload.aud : '';
  const iss = typeof payload.iss === 'string' ? payload.iss : '';
  const exp = typeof payload.exp === 'number' ? payload.exp : 0;
  const iat = typeof payload.iat === 'number' ? payload.iat : 0;
  const authTime = typeof payload.auth_time === 'number' ? payload.auth_time : 0;

  if (!sub || sub.length > 128) {
    throw new Error('Klaim sub pada token Firebase tidak valid.');
  }
  if (aud !== expectedProjectId) {
    throw new Error('Klaim aud token Firebase tidak sesuai dengan proyek aplikasi.');
  }
  if (iss !== expectedIssuer) {
    throw new Error('Klaim iss token Firebase tidak valid.');
  }
  if (exp <= nowSec - 30) {
    throw new Error('Token autentikasi Firebase telah kedaluwarsa.');
  }
  if (iat > nowSec + 300 || authTime > nowSec + 300) {
    throw new Error('Timestamp token Firebase belum berlaku.');
  }

  let keys = await fetchFirebaseJwks(false);
  let matchingKey = keys.find((k) => k.kid === header.kid);
  if (!matchingKey) {
    keys = await fetchFirebaseJwks(true);
    matchingKey = keys.find((k) => k.kid === header.kid);
  }
  if (!matchingKey) {
    throw new Error('Kunci publik untuk memverifikasi tanda tangan token Firebase tidak ditemukan.');
  }

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    matchingKey,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );

  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signatureBytes = base64UrlToUint8Array(signatureB64);

  const isValidSignature = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    signatureBytes.buffer as ArrayBuffer,
    signingInput,
  );

  if (!isValidSignature) {
    throw new Error('Tanda tangan token Firebase tidak valid.');
  }

  return {
    uid: sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    email_verified: typeof payload.email_verified === 'boolean' ? payload.email_verified : undefined,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    picture: typeof payload.picture === 'string' ? payload.picture : undefined,
    sub,
    aud,
    iss,
    exp,
    iat,
    auth_time: authTime,
  };
}

/**
 * Server-side Firebase ID token verification (RS256) using Google's public
 * secure-token certificates. Used by Edge Functions that need to confirm the
 * caller's identity independently of Supabase's built-in JWT verification
 * (defence in depth for privileged operations).
 */

export interface FirebaseIdentity {
  uid: string;
  email?: string;
  phone_number?: string;
  name?: string;
  picture?: string;
  auth_time?: number;
  firebase: { sign_in_provider?: string; identities?: Record<string, unknown> };
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let cache: CertCache | null = null;
const CERT_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

async function loadCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cache && cache.expiresAt > now) return cache.certs;

  const res = await fetch(CERT_URL);
  if (!res.ok) throw new Error('Unable to fetch Firebase signing certificates');
  const cacheControl = res.headers.get('cache-control') ?? '';
  const maxAge = Number(/max-age=(\d+)/.exec(cacheControl)?.[1] ?? 3600);
  const certs = (await res.json()) as Record<string, string>;
  cache = { certs, expiresAt: now + maxAge * 1000 };
  return certs;
}

function decodeSegment(segment: string): Record<string, unknown> {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((segment.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem.replace(/-----[^-]+-----/g, '').replace(/\s/g, '');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export async function verifyFirebaseIdToken(idToken: string, projectId = Deno.env.get('FIREBASE_PROJECT_ID') ?? ''): Promise<FirebaseIdentity> {
  if (!projectId) throw new Error('FIREBASE_PROJECT_ID is not configured');
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('Malformed Firebase ID token');
  const [headerB64, payloadB64, signatureB64] = parts;

  const header = decodeSegment(headerB64) as { alg?: string; kid?: string };
  const payload = decodeSegment(payloadB64) as Record<string, unknown>;
  if (header.alg !== 'RS256' || !header.kid) throw new Error('Unsupported token signature');

  const certs = await loadCerts();
  const pem = certs[header.kid];
  if (!pem) throw new Error('Unknown token signing key');

  const key = await crypto.subtle.importKey('spki', pemToArrayBuffer(pem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const signature = Uint8Array.from(
    atob(signatureB64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((signatureB64.length + 3) % 4)),
    (c) => c.charCodeAt(0),
  );
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signature, new TextEncoder().encode(`${headerB64}.${payloadB64}`));
  if (!valid) throw new Error('Invalid token signature');

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp < now) throw new Error('Token expired');
  if (typeof payload.iat !== 'number' || payload.iat > now + 60) throw new Error('Token issued in the future');
  if (payload.aud !== projectId) throw new Error('Token audience mismatch');
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error('Token issuer mismatch');
  if (typeof payload.sub !== 'string' || payload.sub.length === 0) throw new Error('Token subject missing');

  return payload as unknown as FirebaseIdentity;
}

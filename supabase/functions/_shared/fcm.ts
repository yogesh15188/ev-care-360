/**
 * Firebase Cloud Messaging (HTTP v1) sender.
 * Requires the FIREBASE_SERVICE_ACCOUNT secret (JSON string of a service account key).
 * The service account needs the "Firebase Cloud Messaging API" enabled in Google Cloud.
 */

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s/g, '');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function base64Url(data: Uint8Array | string): string {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function getAccessToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64Url(
    JSON.stringify({
      iss: account.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: account.token_uri ?? 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  );
  const unsigned = `${header}.${claims}`;

  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(account.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const jwt = `${unsigned}.${base64Url(new Uint8Array(signature))}`;

  const res = await fetch(account.token_uri ?? 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  if (!res.ok) throw new Error(`FCM OAuth failed: ${res.status} ${await res.text()}`);
  const payload = (await res.json()) as { access_token: string };
  return payload.access_token;
}

export function fcmConfigured(): boolean {
  return Boolean(Deno.env.get('FIREBASE_SERVICE_ACCOUNT'));
}

export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

export async function sendPushToTokens(tokens: string[], payload: PushPayload): Promise<{ sent: number; failed: number; errors: string[] }> {
  const raw = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
  if (!raw) return { sent: 0, failed: tokens.length, errors: ['FIREBASE_SERVICE_ACCOUNT is not configured'] };
  if (tokens.length === 0) return { sent: 0, failed: 0, errors: [] };

  const account = JSON.parse(raw) as ServiceAccount;
  const accessToken = await getAccessToken(account);
  const endpoint = `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`;

  let sent = 0;
  const errors: string[] = [];

  await Promise.all(
    tokens.map(async (token) => {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: payload.title, body: payload.body },
            data: payload.data ?? {},
            android: {
              priority: 'high',
              notification: { channel_id: 'evcare_updates', sound: 'default', click_action: 'FLUTTER_NOTIFICATION_CLICK' },
            },
            apns: { payload: { aps: { sound: 'default', 'content-available': 1 } } },
          },
        }),
      });
      if (res.ok) {
        sent += 1;
      } else {
        const text = await res.text();
        errors.push(`${res.status}: ${text.slice(0, 200)}`);
      }
    }),
  );

  return { sent, failed: errors.length, errors };
}

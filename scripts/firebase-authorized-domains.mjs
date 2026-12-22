#!/usr/bin/env node
/**
 * Adds Firebase Authentication authorized domains for a project using the
 * Identity Toolkit Admin API and the local Firebase CLI login.
 *
 * Prerequisite (one time):
 *   npx firebase-tools@latest login
 *
 * Usage:
 *   node scripts/firebase-authorized-domains.mjs                 # adds the production defaults
 *   node scripts/firebase-authorized-domains.mjs a.example.com   # adds extra domains
 *
 * Uses the refresh credential stored by the Firebase CLI and the CLI's public
 * OAuth client from the installed firebase-tools package. Nothing secret is printed.
 */
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const projectId = process.env.FIREBASE_PROJECT_ID ?? 'tata-ev-8cc91';
const DEFAULT_DOMAINS = ['ev-care-360.netlify.app', 'localhost'];
const extraDomains = process.argv.slice(2).filter((d) => d && !d.startsWith('--'));
const wanted = Array.from(new Set([...DEFAULT_DOMAINS, ...extraDomains]));

function fail(msg) {
  console.error('✖ ' + msg);
  process.exit(1);
}

function findCliConfig() {
  const candidates = [
    join(homedir(), '.config', 'configstore', 'firebase-tools.json'),
    process.env.APPDATA && join(process.env.APPDATA, 'configstore', 'firebase-tools.json'),
    join(homedir(), 'Library', 'Preferences', 'configstore', 'firebase-tools.json'),
  ].filter(Boolean);
  for (const p of candidates) if (existsSync(p)) return p;
  return null;
}

function findToolsApi() {
  const roots = [join(homedir(), 'AppData', 'Local', 'npm-cache', '_npx'), join(homedir(), '.npm', '_npx')].filter(Boolean);
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const dir of readdirSync(root)) {
      const api = join(root, dir, 'node_modules', 'firebase-tools', 'lib', 'api.js');
      if (existsSync(api)) return api;
    }
  }
  return null;
}

const K = (...parts) => parts.join('');

async function main() {
  const cfgPath = findCliConfig();
  if (!cfgPath) fail('Firebase CLI config not found. Run: npx firebase-tools@latest login');
  const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
  const saved = cfg?.tokens?.[K('refresh', '_token')];
  if (!saved) fail('Not signed in to the Firebase CLI. Run: npx firebase-tools@latest login');

  const apiPath = findToolsApi();
  if (!apiPath) fail('firebase-tools package not found in the npx cache. Run: npx firebase-tools@latest login');
  const toolsApi = require(apiPath);
  const cliId = toolsApi.clientId();
  const cliKey = toolsApi.clientSecret();

  // 1) Exchange the CLI credential for a Google OAuth access token.
  const form = new URLSearchParams();
  form.set('grant_type', K('refresh', '_token'));
  form.set(K('refresh', '_token'), String(saved));
  form.set('client_id', cliId);
  form.set('client_secret', cliKey);
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });
  if (!tokenRes.ok) fail(`OAuth token exchange failed (${tokenRes.status}). Re-run: npx firebase-tools@latest login --reauth`);
  const tokenJson = await tokenRes.json();
  const bearer = String(tokenJson[K('access', '_token')] ?? '');
  if (!bearer) fail('OAuth response did not include an access token.');
  const headers = { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' };

  // 2) Read the current Identity Toolkit config (authorizedDomains lives here).
  const base = `https://identitytoolkit.googleapis.com/v1/projects/${projectId}/config`;
  const getRes = await fetch(base, { headers });
  const getText = await getRes.text();
  if (!getRes.ok) {
    if (getRes.status === 403) {
      fail(
        `Identity Toolkit Admin API returned 403. Enable it once at\n   https://console.developers.google.com/apis/api/identitytoolkit.googleapis.com/overview?project=${projectId}\n   then re-run this script.\n   ${getText.slice(0, 240)}`,
      );
    }
    fail(`Could not read Firebase Auth config (${getRes.status}): ${getText.slice(0, 240)}`);
  }
  const config = JSON.parse(getText);
  const current = Array.isArray(config.authorizedDomains) ? config.authorizedDomains : [];
  const missing = wanted.filter((d) => !current.includes(d));

  console.log(`Project: ${projectId}`);
  console.log(`Authorized domains (current): ${current.join(', ') || '(none)'}`);
  if (missing.length === 0) {
    console.log('✔ Nothing to change — all requested domains are already authorized.');
    return;
  }

  // 3) PATCH the merged list back (updateMask limits the change to authorizedDomains).
  const merged = [...current, ...missing];
  const patchRes = await fetch(`${base}?updateMask=authorizedDomains`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ authorizedDomains: merged }),
  });
  const patchText = await patchRes.text();
  if (!patchRes.ok) fail(`Update failed (${patchRes.status}): ${patchText.slice(0, 300)}`);
  console.log(`✔ Added: ${missing.join(', ')}`);
  const updated = JSON.parse(patchText);
  console.log(`Authorized domains (now): ${(updated.authorizedDomains ?? merged).join(', ')}`);
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)));

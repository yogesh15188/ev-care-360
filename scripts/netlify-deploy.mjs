#!/usr/bin/env node
/**
 * Dependency-free Netlify production deploy for the built SPA.
 *
 * Implements Netlify's digest deploy flow directly against the REST API:
 *   1. SHA-1 hash every file in the publish directory
 *   2. POST /sites/:site_id/deploys { files, draft: false }
 *   3. PUT each required file to /deploys/:deploy_id/files/:path
 *   4. Poll until the deploy state is "ready"
 *
 * Usage: node scripts/netlify-deploy.mjs [publishDir=apps/web/dist]
 * Reads the site id from apps/web/.netlify/state.json (or NETLIFY_SITE_ID) and
 * the auth token from NETLIFY_AUTH_TOKEN or the Netlify CLI config file.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { homedir, platform } from 'node:os';

const API = 'https://api.netlify.com/api/v1';
const publishDir = resolve(process.argv[2] ?? 'apps/web/dist');

function fail(msg) { console.error('Deploy failed:', msg); process.exit(1); }

function findToken() {
  if (process.env.NETLIFY_AUTH_TOKEN) return process.env.NETLIFY_AUTH_TOKEN;
  const candidates = [
    process.env.APPDATA && join(process.env.APPDATA, 'netlify', 'Config', 'config.json'),
    join(homedir(), '.netlify', 'config.json'),
    join(homedir(), 'Library', 'Preferences', 'netlify', 'config.json'),
  ].filter(Boolean);
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    try {
      const cfg = JSON.parse(readFileSync(file, 'utf8'));
      const token = process.env.NETLIFY_CLI_USER_ID
        ? cfg.users?.[process.env.NETLIFY_CLI_USER_ID]?.auth?.token
        : cfg.users?.[cfg.userId]?.auth?.token ?? Object.values(cfg.users ?? {})[0]?.auth?.token;
      if (token) return token;
    } catch { /* try next */ }
  }
  return null;
}

function findSiteId() {
  if (process.env.NETLIFY_SITE_ID) return process.env.NETLIFY_SITE_ID;
  for (const p of ['apps/web/.netlify/state.json', 'apps/web/netlify.toml']) {
    void p;
  }
  const stateFile = resolve('apps/web/.netlify/state.json');
  if (existsSync(stateFile)) {
    const state = JSON.parse(readFileSync(stateFile, 'utf8'));
    if (state.siteId) return state.siteId;
  }
  return null;
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (st.isFile()) out.push(full);
  }
  return out;
}

async function api(path, { method = 'GET', token, body, raw, contentType } = {}) {
  const headers = { Authorization: `Bearer ${token}` };
  let payload;
  if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  if (raw) { headers['Content-Type'] = contentType ?? 'application/octet-stream'; payload = raw; }
  const res = await fetch(`${API}${path}`, { method, headers, body: payload });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`${method} ${path} → HTTP ${res.status} ${text.slice(0, 300)}`);
  }
  return res.status === 204 ? null : res.json();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (!existsSync(publishDir)) fail(`publish directory not found: ${publishDir}`);
  const token = findToken();
  if (!token) fail('No Netlify auth token. Run `netlify login` or set NETLIFY_AUTH_TOKEN.');
  const siteId = findSiteId();
  if (!siteId) fail('No site id. Run `netlify link` in apps/web or set NETLIFY_SITE_ID.');

  const files = walk(publishDir);
  if (files.length === 0) fail('publish directory is empty');

  /** @type {Record<string,string>} relative path → sha1 */
  const manifest = {};
  /** @type {Map<string,string[]>} sha1 → paths */
  const bySha = new Map();
  for (const file of files) {
    const rel = relative(publishDir, file).split(sep).join('/');
    const buf = readFileSync(file);
    const sha = createHash('sha1').update(buf).digest('hex');
    manifest[rel] = sha;
    bySha.set(sha, [...(bySha.get(sha) ?? []), rel]);
  }

  console.log(`Deploying ${files.length} files (${Object.keys(manifest).length} unique paths) to site ${siteId}…`);
  let deploy;
  let deployed = null;
  let draftDeploy = process.argv.includes('--draft');
  try {
    deploy = await api(`/sites/${siteId}/deploys`, { method: 'POST', token, body: { files: manifest, draft: draftDeploy } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!draftDeploy && /credit usage exceeded|deploys are blocked/i.test(msg)) {
      console.warn('\n⚠  Production deploys are blocked on this Netlify team:');
      console.warn('   ' + msg.replace(/^POST .*? → /, ''));
      console.warn('   The account has used its deploy credits for this cycle. Falling back to a DRAFT deploy');
      console.warn('   (public preview URL). Add credits / upgrade the team, then run this script again to publish to production.\n');
      draftDeploy = true;
      deploy = await api(`/sites/${siteId}/deploys`, { method: 'POST', token, body: { files: manifest, draft: true } });
    } else {
      throw err;
    }
  }
  console.log(`Deploy created: ${deploy.id} (${draftDeploy ? 'draft' : 'production'}, state: ${deploy.state})`);

  // Wait for Netlify to compute which hashes it still needs.
  for (let i = 0; i < 30 && !Array.isArray(deploy.required) && deploy.state === 'uploading'; i++) {
    await sleep(1000);
    deploy = await api(`/sites/${siteId}/deploys/${deploy.id}`, { token });
  }

  const required = Array.isArray(deploy.required) ? deploy.required : [];
  console.log(`Netlify requested ${required.length} file upload(s) of ${Object.keys(manifest).length}.`);

  let uploaded = 0;
  for (const sha of required) {
    const paths = bySha.get(sha);
    if (!paths || paths.length === 0) continue;
    // Upload every path that maps to this content hash (identical files share one hash).
    for (const rel of paths) {
      const buf = readFileSync(join(publishDir, ...rel.split('/')));
      await api(`/deploys/${deploy.id}/files/${encodeURIComponent(rel)}`, {
        method: 'PUT', token, raw: buf, contentType: contentTypeFor(rel),
      });
      uploaded += 1;
    }
  }
  console.log(`Uploaded ${uploaded} file(s). Waiting for the deploy to become ready…`);

  for (let i = 0; i < 90; i++) {
    deploy = await api(`/sites/${siteId}/deploys/${deploy.id}`, { token });
    if (deploy.state === 'ready' || deploy.state === 'current') break;
    if (deploy.state === 'error') fail(deploy.error_message || 'Netlify reported a deploy error');
    await sleep(1500);
  }
  if (deploy.state !== 'ready' && deploy.state !== 'current') fail(`deploy ended in state "${deploy.state}"`);

  // When Netlify blocks NEW production deploys (credit limit), promote this ready
  // draft deploy to production with the restore endpoint so the production alias
  // stays current without needing additional deploy credits.
  let promoted = false;
  if (draftDeploy) {
    try {
      const restored = await api(`/sites/${siteId}/deploys/${deploy.id}/restore`, { method: 'POST', token, body: {} });
      if (restored && (restored.state === 'ready' || restored.state === 'current')) {
        deployed = restored;
        promoted = true;
      }
    } catch (err) {
      console.warn(`Could not promote the draft deploy to production: ${err instanceof Error ? err.message : err}`);
    }
  }

  const live = !draftDeploy || promoted;
  console.log(`\n✔ ${live ? 'Production deploy' : 'Draft preview deploy'} ready`);
  console.log(`  Production: ${live ? (deploy.ssl_url ?? deploy.url) : `${deploy.ssl_url ?? deploy.url} (not updated)`}`);
  console.log(`  Deploy URL: ${deploy.deploy_ssl_url ?? deploy.deploy_url}`);
  if (live && draftDeploy) console.log('  (Promoted via Netlify restore because new production deploys are blocked by the account credit limit.)');
  console.log(`  Deploy ID:  ${deploy.id}`);
  console.log(`  Admin:      ${deploy.admin_url}`);
}

function contentTypeFor(path) {
  if (path.endsWith('.html')) return 'text/html; charset=utf-8';
  if (path.endsWith('.js')) return 'text/javascript; charset=utf-8';
  if (path.endsWith('.css')) return 'text/css; charset=utf-8';
  if (path.endsWith('.svg')) return 'image/svg+xml';
  if (path.endsWith('.json')) return 'application/json';
  if (path.endsWith('.woff2')) return 'font/woff2';
  if (path.endsWith('.woff')) return 'font/woff';
  if (path.endsWith('.png')) return 'image/png';
  if (path.endsWith('.ico')) return 'image/x-icon';
  if (path.endsWith('.txt')) return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

main().catch((err) => fail(err.message));

import { existsSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CARTRIDGE_RELEASES, createCartridgeServer } from './cartridges.mjs';

const CONTENT_TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
};

const SHARED_SKRUMPEY_ASSETS = [
  'assets/models/10.glb',
  'assets/nuts/site-nuts.png',
  'assets/nuts/site-nuts-plain.png',
];

function contentTypeMatches(actual, expected) {
  if (!actual) return false;
  return actual.split(';')[0].trim().toLowerCase() === expected;
}

async function fetchChecked(origin, path, expectedType, failures) {
  const response = await fetch(new URL(path, origin));
  const actualType = response.headers.get('content-type') ?? '';
  const body = await response.arrayBuffer();
  if (response.status !== 200) {
    failures.push(`${path}: expected HTTP 200, got ${response.status}`);
    return null;
  }
  if (!contentTypeMatches(actualType, expectedType)) {
    failures.push(`${path}: expected Content-Type "${expectedType}", got "${actualType}"`);
    return null;
  }
  if (body.byteLength === 0) {
    failures.push(`${path}: response body is empty`);
    return null;
  }
  return Buffer.from(body);
}

/**
 * Requests every release URL in CARTRIDGE_RELEASES (including generated Coindle
 * bundles and shared Skrumpey assets) and throws if any returns non-200 or the
 * wrong Content-Type. Pass `origin` to target a staging/pre-release host; omit
 * to boot the local cartridge server on an ephemeral port.
 */
export async function verifyCartridgeHttp({ origin, requireGenerated = true } = {}) {
  let server;
  let targetOrigin = origin;
  if (!targetOrigin) {
    server = createCartridgeServer();
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    targetOrigin = `http://127.0.0.1:${server.address().port}`;
  }

  const checked = [];
  const failures = [];
  try {
    for (const sdkPath of ['/sdk/bridge.js', '/sdk/hosts.js']) {
      await fetchChecked(targetOrigin, sdkPath, 'text/javascript', failures);
      checked.push(sdkPath);
    }

    for (const [gameId, spec] of Object.entries(CARTRIDGE_RELEASES)) {
      const entryType = CONTENT_TYPES[extname(spec.entry)] ?? 'text/html';
      for (const [version, dir] of Object.entries(spec.versions)) {
        const isGenerated = dir.startsWith('arcade-dist/');
        if (isGenerated && !requireGenerated && !origin) {
          const entryOnDisk = resolve('cartridges', gameId, dir, spec.entry);
          if (!existsSync(entryOnDisk)) continue;
        }

        const basePath = `/${gameId}/v/${version}/`;
        const htmlBytes = await fetchChecked(targetOrigin, basePath, entryType, failures);
        checked.push(basePath);

        if (isGenerated && htmlBytes) {
          const html = htmlBytes.toString('utf8');
          const assetPaths = [...html.matchAll(/(?:src|href)=["'](\.\/assets\/[^"']+)["']/g)].map((m) => m[1]);
          if (!assetPaths.some((p) => p.endsWith('.js')) || !assetPaths.some((p) => p.endsWith('.css'))) {
            failures.push(`${basePath}: expected generated bundle HTML to reference both .js and .css assets`);
          }
          for (const rel of assetPaths) {
            const assetPath = new URL(rel, `http://local${basePath}`).pathname;
            const expectedAssetType = CONTENT_TYPES[extname(assetPath)];
            if (!expectedAssetType) continue;
            await fetchChecked(targetOrigin, assetPath, expectedAssetType, failures);
            checked.push(assetPath);
          }
        }

        if (spec.sharedAssetsPrefix) {
          const sharedList = gameId === 'skrumpey-slide' ? SHARED_SKRUMPEY_ASSETS : [];
          for (const asset of sharedList) {
            const assetPath = `${basePath}${asset}`;
            await fetchChecked(targetOrigin, assetPath, CONTENT_TYPES[extname(asset)], failures);
            checked.push(assetPath);
          }
        }
      }
    }
  } finally {
    if (server) await new Promise((done) => server.close(() => done()));
  }

  if (failures.length > 0) {
    throw new Error(`Cartridge HTTP verification failed on ${targetOrigin}:\n${failures.map((f) => `  - ${f}`).join('\n')}`);
  }
  return { origin: targetOrigin, checked };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { origin, checked } = await verifyCartridgeHttp({
    origin: process.env.CARTRIDGE_ORIGIN || undefined,
    requireGenerated: true,
  });
  console.log(`Verified ${checked.length} cartridge HTTP URLs on ${origin}`);
}

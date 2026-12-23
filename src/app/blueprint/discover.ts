import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const PAGE_FILE = /^page\.(tsx|ts|jsx|js)$/;

function appRoot() {
  const srcApp = join(process.cwd(), 'src/app');
  if (existsSync(srcApp)) return srcApp;
  const app = join(process.cwd(), 'app');
  if (existsSync(app)) return app;
  throw new Error('Could not find a Next.js app directory');
}

function isDynamicSegment(name: string) {
  return name.startsWith('[') && name.endsWith(']');
}

function isRouteGroup(name: string) {
  return name.startsWith('(') && name.endsWith(')');
}

function isInternalDirectory(name: string) {
  return name === 'api' || name.startsWith('_') || name.startsWith('@') || name.startsWith('.');
}

export function discoverPublicRoutes() {
  const routes: string[] = [];

  function walk(dir: string, urlParts: string[]) {
    const entries = readdirSync(dir, { withFileTypes: true });
    if (entries.some((entry) => entry.isFile() && PAGE_FILE.test(entry.name))) {
      routes.push(urlParts.length ? '/' + urlParts.join('/') : '/');
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const name = entry.name;
      if (isInternalDirectory(name) || isDynamicSegment(name)) continue;
      walk(join(dir, name), isRouteGroup(name) ? urlParts : [...urlParts, name]);
    }
  }

  walk(appRoot(), []);
  return routes.filter((route) => route !== '/blueprint').sort((a, b) => a.localeCompare(b));
}

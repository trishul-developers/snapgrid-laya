import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve('.');
const readText = (relPath) => fs.readFileSync(path.join(rootDir, relPath), 'utf8');

describe('PWA, Offline Security, Android & Store Metadata', () => {
  it('Service Worker does not call skipWaiting() in install, handles SKIP_WAITING, and provides offline 503 fallback', () => {
    const sw = readText('public/sw.js');

    // Extract install listener block up to activate listener
    const installStart = sw.indexOf("addEventListener('install'");
    const activateStart = sw.indexOf("addEventListener('activate'");
    expect(installStart).toBeGreaterThan(-1);
    expect(activateStart).toBeGreaterThan(installStart);

    const installBlock = sw.slice(installStart, activateStart);
    expect(installBlock).not.toMatch(/skipWaiting\s*\(/);

    // Must retain message-driven SKIP_WAITING activation
    expect(sw).toMatch(/event\.data\.type\s*===\s*['"]SKIP_WAITING['"]/);
    expect(sw).toMatch(/self\.skipWaiting\(\)/);

    // Must provide offline 503 fallback on static asset fetches
    expect(sw).toMatch(/new Response\(\s*['"]Offline['"]\s*,\s*\{[\s\S]*status:\s*503/);
  });

  it('Web App Manifest uses relative ./ paths, separate any/maskable icons, and all icons exist in public/', () => {
    const manifest = JSON.parse(readText('public/manifest.json'));

    expect(manifest.id).toBe('./');
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(Array.isArray(manifest.icons)).toBe(true);

    const purposes = manifest.icons.map((icon) => icon.purpose);
    expect(purposes).toContain('any');
    expect(purposes).toContain('maskable');
    expect(purposes).not.toContain('any maskable');

    for (const icon of manifest.icons) {
      expect(icon.src.startsWith('./')).toBe(true);
      const iconPath = path.join(rootDir, 'public', icon.src.slice(2));
      expect(fs.existsSync(iconPath)).toBe(true);
    }
  });

  it('index.html enforces an offline Content-Security-Policy meta tag', () => {
    const html = readText('index.html');
    expect(html).toMatch(/<meta\s+http-equiv="Content-Security-Policy"/i);
    expect(html).toContain("default-src 'self'");
    expect(html).toContain("object-src 'none'");
    expect(html).toContain("form-action 'none'");
  });

  it('Android configuration targets SDK 36, enables R8 shrinking, and disables cleartext traffic', () => {
    const variablesGradle = readText('android/variables.gradle');
    expect(variablesGradle).toMatch(/targetSdkVersion\s*=\s*36\b/);

    const appBuildGradle = readText('android/app/build.gradle');
    expect(appBuildGradle).toMatch(/minifyEnabled\s+true\b/);
    expect(appBuildGradle).toMatch(/shrinkResources\s+true\b/);
    expect(appBuildGradle).toContain("getDefaultProguardFile('proguard-android-optimize.txt')");

    const manifestXml = readText('android/app/src/main/AndroidManifest.xml');
    expect(manifestXml).toContain('android:usesCleartextTraffic="false"');
    expect(manifestXml).toContain('android:allowBackup="false"');
    expect(manifestXml).not.toContain('FileProvider');
  });

  it('store-assets/STORE_LISTING_METADATA.md contains no leaked file:/// local paths', () => {
    const metadata = readText('store-assets/STORE_LISTING_METADATA.md');
    expect(metadata).not.toContain('file:///');
  });
});

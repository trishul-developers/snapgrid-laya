import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const API_BASE = 'https://developer-api.phonepeappstore.com';
const MAX_TITLE_LENGTH = 30;
const MAX_DESCRIPTION_LENGTH = 4000;
const PACKAGE_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

export const PHONEPE_SUPPORTED_LANGUAGES = [
  'en',
  'gu',
  'mr',
  'hi',
  'te',
  'ta',
  'bn',
  'pa',
  'or',
  'ml',
  'kn',
  'as',
  'ur',
];

const SUPPORTED_LANGUAGE_SET = new Set(PHONEPE_SUPPORTED_LANGUAGES);

/**
 * Pure validator for PhonePe Appstore metadata JSON.
 * Validates packageName, title[], description[], field types, supported
 * PhonePe language codes, character limits, and duplicate (country, language) pairs.
 *
 * @param {unknown} data
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validatePhonePeMetadata(data) {
  const errors = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, errors: ['Metadata payload must be a JSON object.'] };
  }

  if (typeof data.packageName !== 'string' || !PACKAGE_NAME_RE.test(data.packageName.trim())) {
    errors.push('packageName must be a valid Android application ID (e.g. com.laya.snapgrid).');
  }

  validateLocalizedArray(data.title, 'title', MAX_TITLE_LENGTH, errors);
  validateLocalizedArray(data.description, 'description', MAX_DESCRIPTION_LENGTH, errors);

  return { valid: errors.length === 0, errors };
}

function validateLocalizedArray(items, fieldName, maxLen, errors) {
  if (!Array.isArray(items) || items.length === 0) {
    errors.push(`${fieldName} must be a non-empty array.`);
    return;
  }

  const seen = new Set();

  items.forEach((entry, idx) => {
    const prefix = `${fieldName}[${idx}]`;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`${prefix} must be an object with { country, language, value }.`);
      return;
    }

    const { country, language, value } = entry;
    if (typeof country !== 'string' || country.trim().length === 0) {
      errors.push(`${prefix}.country must be a non-empty string.`);
    }
    if (typeof language !== 'string' || language.trim().length === 0) {
      errors.push(`${prefix}.language must be a non-empty string.`);
    } else if (!SUPPORTED_LANGUAGE_SET.has(language.trim())) {
      errors.push(
        `${prefix}.language "${language}" is not supported by PhonePe Appstore (allowed: ${PHONEPE_SUPPORTED_LANGUAGES.join(', ')}).`
      );
    }
    if (typeof value !== 'string' || value.trim().length === 0) {
      errors.push(`${prefix}.value must be a non-empty string.`);
    } else if (value.length > maxLen) {
      errors.push(
        `${prefix}.value (${language || 'unknown'}) exceeds max length of ${maxLen} chars (got ${value.length}).`
      );
    }

    if (typeof country === 'string' && typeof language === 'string') {
      const key = `${country.trim().toUpperCase()}::${language.trim().toLowerCase()}`;
      if (seen.has(key)) {
        errors.push(`Duplicate (country, language) pair "${key}" in ${fieldName}.`);
      } else {
        seen.add(key);
      }
    }
  });
}

function buildAuthHeader(rawToken) {
  const trimmed = rawToken.trim();
  return trimmed.startsWith('O-Bearer ') ? trimmed : `O-Bearer ${trimmed}`;
}

function extractVersionsArray(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.data?.versions)) return payload.data.versions;
  if (Array.isArray(payload?.versions)) return payload.versions;
  return [];
}

function isInReviewStatus(status) {
  if (typeof status !== 'string') return false;
  return status.toLowerCase().replace(/[\s_-]+/g, '') === 'inreview';
}

async function cancelStaleInReview(packageName, authHeader) {
  const versionsUrl = `${API_BASE}/devtools/app/app-versions/${encodeURIComponent(packageName)}`;
  const res = await fetch(versionsUrl, {
    method: 'GET',
    headers: { Authorization: authHeader },
  });

  const bodyText = await res.text();
  if (!res.ok) {
    throw new Error(`GET ${versionsUrl} failed with HTTP ${res.status}: ${bodyText}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    throw new Error(`Failed to parse app-versions JSON response (HTTP ${res.status}): ${bodyText}`);
  }

  const versions = extractVersionsArray(parsed);
  const inReview = versions.filter((v) =>
    isInReviewStatus(v?.status ?? v?.reviewStatus ?? v?.state)
  );

  if (inReview.length === 0) {
    console.log('No stale In Review version found; skipping review cancellation.');
    return;
  }

  for (const ver of inReview) {
    const versionId = ver?.id ?? ver?.versionId ?? ver?.appVersionId;
    if (!versionId) {
      console.warn('Found In Review entry without an id field; skipping:', JSON.stringify(ver));
      continue;
    }

    const cancelUrl = `${API_BASE}/devtools/review/cancel/${encodeURIComponent(packageName)}`;
    console.log(`Cancelling stale In Review submission id=${versionId}...`);
    const cancelRes = await fetch(cancelUrl, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ id: String(versionId) }),
    });

    const cancelText = await cancelRes.text();
    if (!cancelRes.ok) {
      throw new Error(
        `POST ${cancelUrl} (id=${versionId}) failed with HTTP ${cancelRes.status}: ${cancelText}`
      );
    }
    console.log(`Cancelled stale In Review submission id=${versionId} (HTTP ${cancelRes.status}): ${cancelText}`);
  }
}

async function syncMetadata(data, authHeader) {
  const url = `${API_BASE}/devtools/app/metadata/${encodeURIComponent(data.packageName)}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: data.title,
      description: data.description,
    }),
  });

  const bodyText = await res.text();
  if (!res.ok) {
    throw new Error(`PUT ${url} failed with HTTP ${res.status}: ${bodyText}`);
  }

  console.log(
    `Successfully synced PhonePe Appstore metadata for ${data.packageName} (HTTP ${res.status}): ${bodyText}`
  );
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run');
  const cancelInReview = args.has('--cancel-in-review');

  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const metadataPath = path.resolve(scriptDir, '..', 'store-assets', 'phonepe-metadata.json');
  const data = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));

  const validation = validatePhonePeMetadata(data);
  if (!validation.valid) {
    console.error('PhonePe metadata validation failed:');
    for (const err of validation.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  if (dryRun) {
    const titleLangs = data.title.map((t) => `${t.language}(${t.value.length})`).join(', ');
    const descLangs = data.description.map((d) => `${d.language}(${d.value.length})`).join(', ');
    console.log(`[dry-run] Validated PhonePe metadata for ${data.packageName}`);
    console.log(`  titles (${data.title.length}): ${titleLangs}`);
    console.log(`  descriptions (${data.description.length}): ${descLangs}`);
    console.log(`  cancel-in-review flag: ${cancelInReview}`);
    return;
  }

  const rawToken = (process.env.INDUS_APP_STORE_API_TOKEN || '').trim();
  if (!rawToken) {
    console.error('Error: INDUS_APP_STORE_API_TOKEN environment variable is required.');
    process.exit(1);
  }

  const authHeader = buildAuthHeader(rawToken);

  if (cancelInReview) {
    await cancelStaleInReview(data.packageName, authHeader);
  }

  await syncMetadata(data, authHeader);
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);

if (isDirectRun) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}

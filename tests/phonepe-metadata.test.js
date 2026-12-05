import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  PHONEPE_SUPPORTED_LANGUAGES,
  validatePhonePeMetadata,
} from '../scripts/sync-phonepe-metadata.mjs';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const metadataPath = path.resolve(testDir, '..', 'store-assets', 'phonepe-metadata.json');
const EXPECTED_LANGUAGES = ['en', 'hi', 'ta', 'te', 'kn', 'ml', 'bn', 'mr', 'gu', 'pa'];

describe('PhonePe Appstore metadata validation', () => {
  it('validates store-assets/phonepe-metadata.json with all 10 PhonePe-supported languages and limits', () => {
    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
    const result = validatePhonePeMetadata(metadata);

    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(metadata.packageName).toBe('com.laya.snapgrid');

    const titleLangs = metadata.title.map((item) => item.language);
    const descLangs = metadata.description.map((item) => item.language);

    expect(titleLangs).toHaveLength(10);
    expect(descLangs).toHaveLength(10);
    expect(new Set(titleLangs)).toEqual(new Set(EXPECTED_LANGUAGES));
    expect(new Set(descLangs)).toEqual(new Set(EXPECTED_LANGUAGES));

    for (const item of metadata.title) {
      expect(PHONEPE_SUPPORTED_LANGUAGES).toContain(item.language);
      expect(item.value.length).toBeLessThanOrEqual(30);
    }
    for (const item of metadata.description) {
      expect(PHONEPE_SUPPORTED_LANGUAGES).toContain(item.language);
      expect(item.value.length).toBeLessThanOrEqual(4000);
    }
  });

  it('rejects titles exceeding 30 characters', () => {
    const result = validatePhonePeMetadata({
      packageName: 'com.laya.snapgrid',
      title: [{ country: 'IN', language: 'en', value: 'A'.repeat(31) }],
      description: [{ country: 'IN', language: 'en', value: 'Valid description' }],
    });

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('exceeds max length of 30'))).toBe(true);
  });

  it('rejects unsupported PhonePe language codes such as sa', () => {
    const result = validatePhonePeMetadata({
      packageName: 'com.laya.snapgrid',
      title: [{ country: 'IN', language: 'sa', value: 'लयः - खण्डप्रहेलिका' }],
      description: [{ country: 'IN', language: 'sa', value: 'अन्तर्जालरहिता खण्डप्रहेलिका' }],
    });

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('title[0].language "sa" is not supported'))).toBe(true);
    expect(
      result.errors.some((e) => e.includes('description[0].language "sa" is not supported'))
    ).toBe(true);
  });

  it('rejects missing required fields and duplicate (country, language) pairs', () => {
    const missingResult = validatePhonePeMetadata({
      packageName: '',
      title: [{ country: 'IN', language: '', value: 'Laya' }],
      description: [],
    });

    expect(missingResult.valid).toBe(false);
    expect(missingResult.errors.length).toBeGreaterThanOrEqual(3);

    const dupResult = validatePhonePeMetadata({
      packageName: 'com.laya.snapgrid',
      title: [
        { country: 'IN', language: 'en', value: 'Laya' },
        { country: 'IN', language: 'en', value: 'Laya Duplicate' },
      ],
      description: [{ country: 'IN', language: 'en', value: 'Valid description' }],
    });

    expect(dupResult.valid).toBe(false);
    expect(dupResult.errors.some((e) => e.includes('Duplicate (country, language)'))).toBe(true);
  });
});

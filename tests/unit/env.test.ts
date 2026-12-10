import { describe, expect, it } from 'vitest';

import { ConfigError, loadConfig } from '../../src/core/config/env.js';

describe('loadConfig', () => {
  it('applies defaults for a minimal environment', () => {
    const config = loadConfig({});
    expect(config.environment).toBe('development');
    expect(config.host).toBe('127.0.0.1');
    expect(config.port).toBe(3000);
    expect(config.logLevel).toBe('info');
    expect(config.database.dialect).toBe('sqlite');
    expect(config.database.sqlitePath).toBe('./data/app.sqlite');
    expect(config.corsOrigins).toEqual([]);
  });

  it('parses ports and CORS origins', () => {
    const config = loadConfig({
      PORT: '8080',
      CORS_ORIGINS: 'https://app.example.com, https://admin.example.com,',
    });
    expect(config.port).toBe(8080);
    expect(config.corsOrigins).toEqual(['https://app.example.com', 'https://admin.example.com']);
  });

  it('rejects invalid ports', () => {
    expect(() => loadConfig({ PORT: 'not-a-number' })).toThrowError(ConfigError);
    expect(() => loadConfig({ PORT: '70000' })).toThrowError(ConfigError);
  });

  it('requires DATABASE_URL for non-sqlite dialects', () => {
    expect(() => loadConfig({ DATABASE_DIALECT: 'postgres' })).toThrowError(/DATABASE_URL/);

    const config = loadConfig({
      DATABASE_DIALECT: 'postgres',
      DATABASE_URL: 'postgres://user:pass@127.0.0.1:5432/app',
    });
    expect(config.database.dialect).toBe('postgres');
    expect(config.database.url).toBe('postgres://user:pass@127.0.0.1:5432/app');
  });
});

import { describe, expect, it, vi } from 'vitest';
import type { Logger } from 'pino';

import { anonymousPrincipal, createAllowAllAuth } from '../../src/core/auth.js';
import type { HttpRequest } from '../../src/core/ports/http.js';

function fakeLogger(): Logger {
  return {
    warn: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  } as unknown as Logger;
}

const request = {} as HttpRequest;

describe('allow-all auth adapter', () => {
  it('authenticates every request as the anonymous principal', async () => {
    const auth = createAllowAllAuth({ logger: fakeLogger(), environment: 'development' });
    await expect(auth.authenticate(request)).resolves.toBe(anonymousPrincipal);
    expect(auth.authorize(anonymousPrincipal, 'users:read')).toBe(true);
    expect(auth.authorize(null)).toBe(true);
  });

  it('warns exactly once in production', async () => {
    const logger = fakeLogger();
    const auth = createAllowAllAuth({ logger, environment: 'production' });

    await auth.authenticate(request);
    await auth.authenticate(request);

    expect(vi.mocked(logger.warn)).toHaveBeenCalledTimes(1);
  });

  it('stays quiet outside production', async () => {
    const logger = fakeLogger();
    const auth = createAllowAllAuth({ logger, environment: 'test' });
    await auth.authenticate(request);
    expect(vi.mocked(logger.warn)).not.toHaveBeenCalled();
  });
});

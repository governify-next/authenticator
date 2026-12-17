import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
});

describe('Bootstrap overwrite configuration', () => {
    it.each([
        { value: undefined, overwrite: false },
        { value: 'false', overwrite: false },
        { value: 'true', overwrite: true },
    ])('uses overwrite=$overwrite for $value', async ({ value, overwrite }) => {
        vi.resetModules();
        vi.stubEnv('BOOTSTRAP_OVERWRITE_EXISTING', value);

        const { bootEnv } = await import('../src/config/bootConfig.js');

        expect(bootEnv.BOOTSTRAP_OVERWRITE_EXISTING).toBe(overwrite);
    });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bootEnv } from '../src/config/bootConfig.js';
import User from '../src/models/user.model.js';
import ServiceClient from '../src/models/serviceClient.model.js';
import { SystemRole } from '../src/types/systemRole.js';
import { UserStatus } from '../src/types/userStatus.js';
import {
    createDefaultServiceClients,
    createDefaultSuperAdminUser,
} from '../src/services/bootstrap.service.js';

vi.mock('../src/config/bootConfig.js', () => ({
    bootEnv: {
        BOOTSTRAP_OVERWRITE_EXISTING: false,
        DEFAULT_SUPERADMIN_USERNAME: 'bootstrap-admin',
        DEFAULT_SUPERADMIN_PASSWORD: 'bootstrap-password',
        SCOPE_MANAGER_CLIENT_SECRET: 'scope-secret',
        REGISTRY_CLIENT_SECRET: 'registry-secret',
        COMPUTER_CLIENT_SECRET: 'computer-secret',
        FETCHER_CLIENT_SECRET: 'fetcher-secret',
        REPORTER_CLIENT_SECRET: 'reporter-secret',
        DIRECTOR_CLIENT_SECRET: 'director-secret',
        JOIN_BACKEND_CLIENT_SECRET: 'join-secret',
    },
}));
vi.mock('../src/utils/logger.js', () => ({
    getLogger: () => ({ setTag: () => ({ info: vi.fn() }) }),
}));

beforeEach(async () => {
    bootEnv.BOOTSTRAP_OVERWRITE_EXISTING = false;
    await Promise.all([User.deleteMany({}), ServiceClient.deleteMany({})]);
    await Promise.all([User.init(), ServiceClient.init()]);
});

describe('Bootstrap records', () => {
    it.each([false, true])(
        'creates a missing administrator with overwrite=%s',
        async (overwrite) => {
            bootEnv.BOOTSTRAP_OVERWRITE_EXISTING = overwrite;

            await createDefaultSuperAdminUser();

            const user = await User.findOne({ username: bootEnv.DEFAULT_SUPERADMIN_USERNAME })
                .select('+password')
                .orFail();
            expect(await user.validatePassword(bootEnv.DEFAULT_SUPERADMIN_PASSWORD)).toBe(true);
            expect(user.password).not.toBe(bootEnv.DEFAULT_SUPERADMIN_PASSWORD);
            expect(user.systemRole).toBe(SystemRole.SUPERADMIN);
            expect(user.status).toBe(UserStatus.ACTIVE);
            expect(user.createdBy?.equals(user._id)).toBe(true);
            expect(user.toObject()).toMatchObject({
                createdAt: expect.any(Date),
                updatedAt: expect.any(Date),
            });
        },
    );

    it('preserves every field of an existing administrator by default', async () => {
        const user = await User.create({
            username: bootEnv.DEFAULT_SUPERADMIN_USERNAME,
            password: 'api-password',
            email: 'edited@example.test',
            name: 'Edited',
            surname: 'Profile',
            systemRole: SystemRole.USER,
            status: UserStatus.DISABLED,
        });
        const before = await User.findById(user._id).select('+password +refreshTokens').lean();

        await createDefaultSuperAdminUser();

        const after = await User.findById(user._id).select('+password +refreshTokens').lean();
        expect(after).toEqual(before);
    });

    it('applies administrator defaults to an existing record only when enabled', async () => {
        await User.create({
            username: bootEnv.DEFAULT_SUPERADMIN_USERNAME,
            password: 'api-password',
            email: 'edited@example.test',
            name: 'Edited',
            surname: 'Profile',
            systemRole: SystemRole.USER,
            status: UserStatus.DISABLED,
        });
        bootEnv.BOOTSTRAP_OVERWRITE_EXISTING = true;

        await createDefaultSuperAdminUser();

        const user = await User.findOne({ username: bootEnv.DEFAULT_SUPERADMIN_USERNAME })
            .select('+password')
            .orFail();
        expect(await user.validatePassword(bootEnv.DEFAULT_SUPERADMIN_PASSWORD)).toBe(true);
        expect(await user.validatePassword('api-password')).toBe(false);
        expect(user).toMatchObject({
            email: `${bootEnv.DEFAULT_SUPERADMIN_USERNAME}@authenticator.local`,
            name: 'Default',
            surname: 'SuperAdmin',
            systemRole: SystemRole.SUPERADMIN,
            status: UserStatus.ACTIVE,
        });
    });

    it.each([false, true])(
        'creates missing service clients with overwrite=%s',
        async (overwrite) => {
            bootEnv.BOOTSTRAP_OVERWRITE_EXISTING = overwrite;

            await createDefaultServiceClients();

            expect(await ServiceClient.countDocuments()).toBe(7);
            const client = await ServiceClient.findOne({ clientId: 'registry' })
                .select('+clientSecret')
                .orFail();
            expect(await client.validateSecret(bootEnv.REGISTRY_CLIENT_SECRET)).toBe(true);
            expect(client.clientSecret).not.toBe(bootEnv.REGISTRY_CLIENT_SECRET);
            expect(client.toObject()).toMatchObject({
                createdAt: expect.any(Date),
                updatedAt: expect.any(Date),
            });
        },
    );

    it('preserves an existing client secret, last use and timestamps by default', async () => {
        const client = await ServiceClient.create({
            clientId: 'registry',
            clientSecret: 'api-secret',
            lastUsedAt: new Date('2026-01-01T00:00:00Z'),
        });
        const before = await ServiceClient.findById(client._id).select('+clientSecret').lean();

        await createDefaultServiceClients();

        const after = await ServiceClient.findById(client._id).select('+clientSecret').lean();
        expect(after).toEqual(before);
        expect(await ServiceClient.countDocuments()).toBe(7);
    });

    it('replaces configured client secrets only when enabled and preserves unrelated clients', async () => {
        await ServiceClient.create({ clientId: 'registry', clientSecret: 'api-secret' });
        const unrelated = await ServiceClient.create({
            clientId: 'custom-client',
            clientSecret: 'custom-secret',
        });
        const before = await ServiceClient.findById(unrelated._id).select('+clientSecret').lean();
        bootEnv.BOOTSTRAP_OVERWRITE_EXISTING = true;

        await createDefaultServiceClients();

        const client = await ServiceClient.findOne({ clientId: 'registry' })
            .select('+clientSecret')
            .orFail();
        expect(await client.validateSecret(bootEnv.REGISTRY_CLIENT_SECRET)).toBe(true);
        expect(await client.validateSecret('api-secret')).toBe(false);
        expect(await ServiceClient.findById(unrelated._id).select('+clientSecret').lean()).toEqual(
            before,
        );
    });

    it('preserves stored hashes on repeated bootstrap runs', async () => {
        await createDefaultSuperAdminUser();
        await createDefaultServiceClients();
        const users = await User.find().select('+password').lean();
        const clients = await ServiceClient.find().select('+clientSecret').lean();

        await createDefaultSuperAdminUser();
        await createDefaultServiceClients();

        expect(await User.find().select('+password').lean()).toEqual(users);
        expect(await ServiceClient.find().select('+clientSecret').lean()).toEqual(clients);
    });
});

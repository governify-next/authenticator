import { bootEnv } from '../config/bootConfig.js';
import { getLogger } from '../utils/logger.js';
import * as userRepository from '../repositories/user.repository.js';
import * as serviceClientRepository from '../repositories/serviceClient.repository.js';

const logger = getLogger().setTag('bootstrap.service.ts');

const defaultServiceClients = [
    { clientId: 'authenticator', clientSecret: bootEnv.AUTHENTICATOR_CLIENT_SECRET },
    { clientId: 'scope-manager', clientSecret: bootEnv.SCOPE_MANAGER_CLIENT_SECRET },
    { clientId: 'registry', clientSecret: bootEnv.REGISTRY_CLIENT_SECRET },
    { clientId: 'computer', clientSecret: bootEnv.COMPUTER_CLIENT_SECRET },
    { clientId: 'fetcher', clientSecret: bootEnv.FETCHER_CLIENT_SECRET },
    { clientId: 'reporter', clientSecret: bootEnv.REPORTER_CLIENT_SECRET },
    { clientId: 'director', clientSecret: bootEnv.DIRECTOR_CLIENT_SECRET },
    { clientId: 'join-backend', clientSecret: bootEnv.JOIN_BACKEND_CLIENT_SECRET },
];

export const createDefaultSuperAdminUser = async () => {
    const username = bootEnv.DEFAULT_SUPERADMIN_USERNAME;
    const password = bootEnv.DEFAULT_SUPERADMIN_PASSWORD;

    if (!username || !password) {
        logger.info('Default superadmin user not configured');
        return;
    }

    if (
        bootEnv.BOOTSTRAP_OVERWRITE_EXISTING ||
        !(await userRepository.getUserByUsername(username))
    ) {
        await userRepository.upsertDefaultSuperAdminUser(username, password);
    }

    logger.info(`Default superadmin user '${username}' ready`);
};

export const createDefaultServiceClients = async () => {
    for (const serviceClient of defaultServiceClients) {
        if (!serviceClient.clientSecret) {
            logger.info(`Default service client '${serviceClient.clientId}' not configured`);
            continue;
        }

        if (
            bootEnv.BOOTSTRAP_OVERWRITE_EXISTING ||
            !(await serviceClientRepository.getServiceClientByClientId(serviceClient.clientId))
        ) {
            await serviceClientRepository.upsertDefaultServiceClient(
                serviceClient.clientId,
                serviceClient.clientSecret,
            );
        }

        logger.info(`Default service client '${serviceClient.clientId}' ready`);
    }
};

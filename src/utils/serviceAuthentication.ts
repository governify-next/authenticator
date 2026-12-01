import { bootEnv } from '../config/bootConfig.js';
import { createServiceToken } from '../services/serviceClient.service.js';

let serviceToken: string | null = null;

export const fetchServiceToken = async () => {
    if (!bootEnv.AUTHENTICATOR_CLIENT_SECRET) return;

    const { token } = await createServiceToken(
        'authenticator',
        bootEnv.AUTHENTICATOR_CLIENT_SECRET,
    );
    serviceToken = token;
    return token;
};

export const getServiceHeaders = () => {
    if (!serviceToken) throw new Error('Notifier service token is unavailable');

    return {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${serviceToken}`,
    };
};

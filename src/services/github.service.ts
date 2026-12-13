import { bootEnv } from '../config/bootConfig.js';
import { NotFoundError, StdError, UnauthorizedError } from '../utils/customErrors.js';

const githubRequest = async (
    url: string,
    options: { method?: 'POST'; body?: URLSearchParams; headers?: Record<string, string> } = {},
) => {
    try {
        return await fetch(url, {
            ...options,
            headers: {
                Accept: 'application/json',
                'User-Agent': 'governify-authenticator',
                ...options.headers,
            },
            redirect: 'error',
            signal: AbortSignal.timeout(8000),
        });
    } catch {
        throw new StdError({
            message: 'GitHub is temporarily unavailable',
            httpStatus: 502,
            appCode: 'GITHUB_UNAVAILABLE',
        });
    }
};

export const createGitHubAuthorizationUrl = (state: string, codeChallenge: string) => {
    if (!bootEnv.GITHUB_OAUTH_CLIENT_ID || !bootEnv.GITHUB_OAUTH_CLIENT_SECRET) {
        throw new NotFoundError('GitHub sign-in is not configured');
    }

    const url = new URL('https://github.com/login/oauth/authorize');
    url.searchParams.set('client_id', bootEnv.GITHUB_OAUTH_CLIENT_ID);
    url.searchParams.set('redirect_uri', bootEnv.GITHUB_OAUTH_REDIRECT_URI);
    url.searchParams.set('scope', 'user:email');
    url.searchParams.set('state', state);
    url.searchParams.set('code_challenge', codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    return url.toString();
};

export const getGitHubIdentity = async (code: string, verifier: string) => {
    if (!bootEnv.GITHUB_OAUTH_CLIENT_ID || !bootEnv.GITHUB_OAUTH_CLIENT_SECRET) {
        throw new NotFoundError('GitHub sign-in is not configured');
    }

    const rejected = new UnauthorizedError('GitHub sign-in could not be completed');
    const tokenResponse = await githubRequest('https://github.com/login/oauth/access_token', {
        method: 'POST',
        body: new URLSearchParams({
            client_id: bootEnv.GITHUB_OAUTH_CLIENT_ID,
            client_secret: bootEnv.GITHUB_OAUTH_CLIENT_SECRET,
            redirect_uri: bootEnv.GITHUB_OAUTH_REDIRECT_URI,
            code,
            code_verifier: verifier,
        }),
    });
    const { access_token: token } = (await tokenResponse.json().catch(() => null)) ?? {};
    if (!tokenResponse.ok || typeof token !== 'string' || !token) throw rejected;

    const headers = { Authorization: `Bearer ${token}` };
    const profileResponse = await githubRequest('https://api.github.com/user', { headers });
    const { id, login } = (await profileResponse.json().catch(() => null)) ?? {};
    if (
        !profileResponse.ok ||
        !Number.isSafeInteger(id) ||
        id < 1 ||
        typeof login !== 'string' ||
        !login
    ) {
        throw rejected;
    }

    return {
        id: String(id),
        login,
        loadVerifiedEmails: async () => {
            const emails = new Set<string>();
            let registrationEmail: string | undefined;
            let page = 1;

            for (;;) {
                const response = await githubRequest(
                    `https://api.github.com/user/emails?per_page=100&page=${page}`,
                    { headers },
                );
                const body: unknown = await response.json().catch(() => null);
                if (!response.ok || !Array.isArray(body)) {
                    throw new StdError({
                        message: 'GitHub email addresses could not be loaded',
                        httpStatus: 502,
                        appCode: 'GITHUB_EMAILS_UNAVAILABLE',
                    });
                }

                for (const entry of body) {
                    if (entry?.verified !== true || typeof entry.email !== 'string') continue;
                    const email = entry.email.trim().toLowerCase();
                    if (
                        email.length > 254 ||
                        !/^[^\s@]+@[^\s@]+$/.test(email) ||
                        email.endsWith('@authenticator.local')
                    ) {
                        continue;
                    }
                    emails.add(email);
                    if (entry.primary === true) registrationEmail = email;
                }
                if (!response.headers.get('link')?.includes('rel="next"')) break;
                page += 1;
            }

            registrationEmail ??= emails.values().next().value;
            if (!registrationEmail) {
                throw new StdError({
                    message: 'Verify an email address on GitHub, then try again',
                    httpStatus: 422,
                    appCode: 'GITHUB_VERIFIED_EMAIL_REQUIRED',
                });
            }
            return { emails: [...emails], registrationEmail };
        },
    };
};

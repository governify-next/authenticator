import * as userRepository from '../repositories/user.repository.js';
import jwt from 'jsonwebtoken';
import { Request } from 'express';
import { URL } from 'node:url';
import {
    randomBytes,
    randomInt,
    randomUUID,
    createHash,
    createHmac,
    timingSafeEqual,
} from 'node:crypto';
import { Types } from 'mongoose';
import { IUser } from '../models/user.model.js';
import { UserStatus } from '../types/userStatus.js';
import * as oidc from 'openid-client';
import { NotFoundError, UnauthorizedError, ValidationError } from '../utils/customErrors.js';
import { bootEnv } from '../config/bootConfig.js';
import { getLogger } from '../utils/logger.js';
import { createPagination } from '../utils/pagination.js';
import { type UserSearchFilters } from '../types/user.js';
import { SystemRole } from '../types/systemRole.js';
import { getServiceHeaders } from '../utils/serviceAuthentication.js';
import { createGitHubAuthorizationUrl, getGitHubIdentity } from './github.service.js';

const logger = getLogger().setTag('user.service.ts');

let oidcConfig: oidc.Configuration | null = null;
if (bootEnv.OIDC_ENABLED) {
    oidcConfig = await oidc.discovery(
        bootEnv.OIDC_ISSUER_URL,
        bootEnv.OIDC_CLIENT_ID,
        bootEnv.OIDC_CLIENT_SECRET,
    );
}

const hashRefreshToken = (refreshToken: string) =>
    createHash('sha256').update(refreshToken).digest('hex');

const hashPasswordResetCode = (userId: string, resetId: string, code: string) =>
    createHmac('sha256', bootEnv.JWT_SECRET)
        .update(`password-reset:${userId}:${resetId}:${code}`)
        .digest();

const getUserId = (user: IUser) => String(user._id);

const ensureUserCanLogin = (user: IUser) => {
    if (user.status && user.status !== UserStatus.ACTIVE) {
        throw new UnauthorizedError('User is not active');
    }
};

const createAccessToken = (user: IUser) => {
    const options: jwt.SignOptions = {
        expiresIn: bootEnv.JWT_USER_EXPIRES_IN as jwt.SignOptions['expiresIn'],
        issuer: bootEnv.JWT_ISSUER,
        audience: bootEnv.JWT_AUDIENCE,
        subject: getUserId(user),
        jwtid: randomUUID(),
    };

    return jwt.sign(
        {
            type: 'user',
            userId: getUserId(user),
            username: user.username,
            systemRole: user.systemRole,
        },
        bootEnv.JWT_SECRET,
        options,
    );
};

const createRefreshTokenValue = () => randomBytes(48).toString('base64url');

const createRefreshTokenExpiresAt = () =>
    new Date(Date.now() + bootEnv.JWT_USER_REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000);

const createRefreshToken = async (user: IUser) => {
    const refreshToken = createRefreshTokenValue();
    const refreshTokenExpiresAt = createRefreshTokenExpiresAt();

    await userRepository.addRefreshToken(
        getUserId(user),
        hashRefreshToken(refreshToken),
        refreshTokenExpiresAt,
    );

    const storedToken = await userRepository.getRefreshTokenByHash(hashRefreshToken(refreshToken));
    if (!storedToken) throw new UnauthorizedError('Failed to create session');

    return { refreshToken, sessionId: String(storedToken._id) };
};

const createSession = async (user: IUser) => {
    ensureUserCanLogin(user);
    const { refreshToken, sessionId } = await createRefreshToken(user);

    await userRepository.updateLastLoginAt(getUserId(user));

    return {
        token: createAccessToken(user),
        refreshToken,
        sessionId,
    };
};

const getActiveSessions = (user: IUser) =>
    (user.refreshTokens || [])
        .filter((session) => session.expiresAt > new Date())
        .map((session) => ({
            _id: String(session._id),
            createdAt: session.createdAt,
            lastUsedAt: session.lastUsedAt,
            expiresAt: session.expiresAt,
        }));

export const createUser = async (data: Partial<IUser>, createdBy?: string) => {
    return await userRepository.createUser({
        ...data,
        integrations: undefined,
        createdBy: new Types.ObjectId(createdBy),
    });
};

const getCreatedByScope = (requesterId?: string, requesterRole?: SystemRole) =>
    requesterId && requesterRole && requesterRole !== SystemRole.SUPERADMIN
        ? requesterId
        : undefined;

export const getUsers = async (
    page: number,
    limit: number,
    requesterId: string,
    requesterRole: SystemRole,
) => {
    const { users, totalItems } = await userRepository.getUsers(
        page,
        limit,
        getCreatedByScope(requesterId, requesterRole),
    );

    return {
        users,
        pagination: createPagination(page, limit, totalItems),
    };
};

export const searchUsers = async (
    page: number,
    limit: number,
    filters: UserSearchFilters,
    requesterId: string,
    requesterRole: SystemRole,
) => {
    const { users, totalItems } = await userRepository.searchUsers(
        page,
        limit,
        filters,
        getCreatedByScope(requesterId, requesterRole),
    );

    return {
        users,
        pagination: createPagination(page, limit, totalItems),
    };
};

export const getUserById = async (id: string, requesterId?: string, requesterRole?: SystemRole) => {
    const user = await userRepository.getUserById(
        id,
        getCreatedByScope(requesterId, requesterRole),
    );
    if (!user) throw new NotFoundError('User not found');

    return user;
};

export const getUserByUsername = async (
    username: string,
    requesterId?: string,
    requesterRole?: SystemRole,
) => {
    const user = await userRepository.getUserByUsername(
        username,
        getCreatedByScope(requesterId, requesterRole),
    );
    if (!user) throw new NotFoundError('User not found');

    return user;
};

const pickUserUpdateData = (data: Partial<IUser>) => {
    const updateData: Partial<IUser> = {};

    if (data.email !== undefined) updateData.email = data.email;
    if (data.password !== undefined) updateData.password = data.password;
    if (data.name !== undefined) updateData.name = data.name;
    if (data.surname !== undefined) updateData.surname = data.surname;
    if (data.systemRole !== undefined) updateData.systemRole = data.systemRole;
    if (data.status !== undefined) updateData.status = data.status;

    return updateData;
};

export const updateUserById = async (
    id: string,
    data: Partial<IUser>,
    requesterId?: string,
    requesterRole?: SystemRole,
) => {
    const user = await userRepository.updateUserById(
        id,
        pickUserUpdateData(data),
        getCreatedByScope(requesterId, requesterRole),
    );
    if (!user) throw new NotFoundError('User not found');

    return user;
};

export const updateUserByUsername = async (
    username: string,
    data: Partial<IUser>,
    requesterId?: string,
    requesterRole?: SystemRole,
) => {
    const user = await userRepository.updateUserByUsername(
        username,
        pickUserUpdateData(data),
        getCreatedByScope(requesterId, requesterRole),
    );
    if (!user) throw new NotFoundError('User not found');

    return user;
};

export const deleteUserById = async (
    id: string,
    requesterId?: string,
    requesterRole?: SystemRole,
) => {
    const user = await userRepository.deleteUserById(
        id,
        getCreatedByScope(requesterId, requesterRole),
    );
    if (!user) throw new NotFoundError('User not found');

    return user;
};

export const deleteUserByUsername = async (
    username: string,
    requesterId?: string,
    requesterRole?: SystemRole,
) => {
    const user = await userRepository.deleteUserByUsername(
        username,
        getCreatedByScope(requesterId, requesterRole),
    );
    if (!user) throw new NotFoundError('User not found');

    return user;
};

export const deleteUserSessionsById = async (id: string) => {
    const deletedSessions = await userRepository.removeAllRefreshTokens(id);
    if (deletedSessions === null) throw new NotFoundError('User not found');

    return { deletedSessions };
};

export const login = async (login: string, password: string) => {
    const user = await userRepository.findUserByLoginHandle(login);
    if (!user) throw new UnauthorizedError('Invalid login identifier');

    const isMatch = await user.validatePassword(password);
    if (!isMatch) throw new UnauthorizedError('Invalid password');

    return await createSession(user);
};

export const createGitHubLoginUrl = (state: string, codeChallenge: string) =>
    createGitHubAuthorizationUrl(state, codeChallenge);

const githubAccountConflict = new UnauthorizedError(
    'GitHub sign-in could not link the Governify account',
);

const isDuplicateKey = (error: unknown) =>
    error instanceof Error && 'code' in error && error.code === 11000;

const findOrLinkGitHubAccount = async (githubId: string, emails: string[]) => {
    const linked = await userRepository.getUserByGitHubId(githubId);
    if (linked) return linked;

    const matches = await userRepository.getUsersByVerifiedEmails(emails);
    if (matches.length > 1) throw githubAccountConflict;

    const [match] = matches;
    if (!match) return null;

    ensureUserCanLogin(match);
    const linkedId = match.integrations?.get('github')?.id;
    if (linkedId) {
        if (linkedId === githubId) return match;
        throw githubAccountConflict;
    }
    try {
        const user = await userRepository.linkGitHubIntegration(match, githubId);
        return user ?? (await userRepository.getUserByGitHubId(githubId));
    } catch (error) {
        if (!isDuplicateKey(error)) throw error;
        return (await userRepository.getUserByGitHubId(githubId)) ?? null;
    }
};

export const loginWithGitHub = async (code: string, verifier: string) => {
    const identity = await getGitHubIdentity(code, verifier);
    const linked = await userRepository.getUserByGitHubId(identity.id);
    if (linked) return createSession(linked);

    const { emails, registrationEmail } = await identity.loadVerifiedEmails();
    const account = await findOrLinkGitHubAccount(identity.id, emails);
    if (account) return createSession(account);

    const fallbackUsername = `github-${identity.id}`;
    const usernames = [
        /^[A-Za-z0-9][A-Za-z0-9-]{2,49}$/.test(identity.login) ? identity.login : fallbackUsername,
        fallbackUsername,
        `${fallbackUsername}-${randomBytes(4).toString('hex')}`,
    ];

    for (const username of usernames) {
        try {
            const user = await userRepository.createGitHubUser({
                githubId: identity.id,
                email: registrationEmail,
                username,
            });
            return createSession(user);
        } catch (error) {
            if (!isDuplicateKey(error)) throw error;
            const racedAccount = await findOrLinkGitHubAccount(identity.id, emails);
            if (racedAccount) return createSession(racedAccount);
            continue;
        }
    }
    throw githubAccountConflict;
};

export const refresh = async (refreshToken: string) => {
    const currentRefreshTokenHash = hashRefreshToken(refreshToken);
    const user = await userRepository.getUserByRefreshTokenHash(currentRefreshTokenHash);
    if (!user) throw new UnauthorizedError('Invalid or expired refresh token');
    ensureUserCanLogin(user);

    const currentSession = user.refreshTokens?.find(
        (storedToken) =>
            storedToken.tokenHash === currentRefreshTokenHash && storedToken.expiresAt > new Date(),
    );
    if (!currentSession) throw new UnauthorizedError('Invalid or expired refresh token');

    const nextRefreshToken = createRefreshTokenValue();
    const updatedUser = await userRepository.rotateRefreshToken(
        currentRefreshTokenHash,
        hashRefreshToken(nextRefreshToken),
        createRefreshTokenExpiresAt(),
    );

    if (!updatedUser) throw new UnauthorizedError('Invalid or expired refresh token');

    await userRepository.updateLastLoginAt(getUserId(user));

    return {
        token: createAccessToken(user),
        refreshToken: nextRefreshToken,
        sessionId: String(currentSession._id),
    };
};

export const logout = async (refreshToken: string) => {
    const user = await userRepository.removeRefreshTokenByHash(hashRefreshToken(refreshToken));
    if (!user) throw new UnauthorizedError('Invalid refresh token');
    return { loggedOut: true };
};

export const getCurrentUser = async (userId: string) => {
    const user = await userRepository.getUserById(userId);
    if (!user) throw new NotFoundError('User not found');
    ensureUserCanLogin(user);
    return user;
};

export const getCurrentUserSessions = async (userId: string) => {
    await userRepository.cleanupExpiredRefreshTokens(userId);

    const user = await userRepository.getUserWithRefreshTokens(userId);
    if (!user) throw new NotFoundError('User not found');

    return getActiveSessions(user);
};

export const getUserSessionsById = async (userId: string) => {
    await userRepository.cleanupExpiredRefreshTokens(userId);

    const user = await userRepository.getUserWithRefreshTokens(userId);
    if (!user) throw new NotFoundError('User not found');

    return getActiveSessions(user);
};

export const deleteCurrentUserSession = async (userId: string, refreshTokenId: string) => {
    const user = await userRepository.removeRefreshTokenById(userId, refreshTokenId);
    if (!user) throw new NotFoundError('Session not found');

    return { deletedSessions: 1 };
};

export const deleteCurrentUserSessions = async (userId: string) => {
    const deletedSessions = await userRepository.removeAllRefreshTokens(userId);
    if (deletedSessions === null) throw new NotFoundError('User not found');

    return { deletedSessions };
};

export const changeCurrentUserPassword = async (
    userId: string,
    currentPassword: string,
    newPassword: string,
) => {
    const user = await userRepository.getUserByIdWithPassword(userId);
    if (!user) throw new NotFoundError('User not found');
    ensureUserCanLogin(user);

    const isCurrentPasswordValid = await user.validatePassword(currentPassword);
    if (!isCurrentPasswordValid) throw new UnauthorizedError('Invalid current password');

    const updatedUser = await updateUserById(userId, { password: newPassword });
    await userRepository.removeAllRefreshTokens(userId);

    return updatedUser;
};

export const requestPasswordReset = async (login: string) => {
    const user = await userRepository.findUserByLoginHandle(login);
    if (!user || user.email.toLowerCase().endsWith('@authenticator.local')) return;

    const headers = getServiceHeaders();
    const notifierUrl = new URL('/api/v1/emails', bootEnv.NOTIFIER_SERVICE_URL);

    const userId = getUserId(user);
    const previousCode = user.passwordResetCode;
    let code: string;
    do {
        code = String(randomInt(100_000_000)).padStart(8, '0');
    } while (
        previousCode &&
        hashPasswordResetCode(userId, previousCode.id, code).toString('hex') === previousCode.digest
    );

    const id = randomUUID();
    const expiresAt = new Date(Date.now() + bootEnv.PASSWORD_RESET_CODE_LIFETIME_MS);
    const result = await userRepository.storePasswordResetCode(user, {
        id,
        digest: hashPasswordResetCode(userId, id, code).toString('hex'),
        expiresAt,
        failedAttempts: 0,
    });
    if (result.modifiedCount !== 1) return;

    const response = await fetch(notifierUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            to: [user.email],
            subject: 'Governify password reset code',
            text: `Your Governify password reset code is ${code}. It expires at ${expiresAt.toUTCString()}. If you did not request a reset, you can ignore this email.`,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
    });
    await response.body?.cancel();
    if (response.status !== 202)
        throw new Error('Notifier did not accept the password reset email');
};

export const confirmPasswordReset = async (login: string, value: string, newPassword: string) => {
    const invalidCode = new ValidationError('Invalid or expired password reset code');
    const user = await userRepository.findUserByLoginHandle(login);
    const code = user?.passwordResetCode;
    if (
        !user ||
        !code ||
        code.expiresAt.getTime() <= Date.now() ||
        code.failedAttempts >= bootEnv.MAX_PASSWORD_RESET_ATTEMPTS
    ) {
        throw invalidCode;
    }

    const submittedDigest = hashPasswordResetCode(getUserId(user), code.id, value);
    const password = timingSafeEqual(submittedDigest, Buffer.from(code.digest, 'hex'))
        ? newPassword
        : null;
    const attempted = await userRepository.recordPasswordResetAttempt(user, code.id, password);
    if (password === null || !attempted) throw invalidCode;
};

export const oidcLogin = async () => {
    const loginUrl = oidc.buildAuthorizationUrl(oidcConfig!, {
        redirect_uri: bootEnv.OIDC_REDIRECT_URI,
        scope: bootEnv.OIDC_SCOPE,
    });

    return loginUrl;
};

export const oidcCallback = async (req: Request) => {
    const host = req.get('host');
    if (!host) {
        throw new UnauthorizedError('Missing host header');
    }

    const callbackUrl = new URL(req.originalUrl, `https://${host}`);

    let tokens;

    try {
        tokens = await oidc.authorizationCodeGrant(oidcConfig!, callbackUrl);
    } catch (error) {
        logger.debug('OIDC callback failed', error);
        throw new UnauthorizedError('Failed to process OIDC callback');
    }

    const { email } = tokens!.claims()!;

    const user = await userRepository.getUserByEmail(email as string);

    if (!user) {
        throw new UnauthorizedError('No local user is associated with that email address');
    }

    return await createSession(user);
};

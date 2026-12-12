import User, { IUser, type PasswordResetCode } from '../models/user.model.js';
import { Types } from 'mongoose';
import { SystemRole } from '../types/systemRole.js';
import { UserStatus } from '../types/userStatus.js';
import { DuplicateKeyError } from '../utils/customErrors.js';
import { type UserSearchFilters } from '../types/user.js';
import { bootEnv } from '../config/bootConfig.js';

const resetAccountFilter = (user: IUser) => ({
    _id: user._id,
    email: user.email,
});

export const createUser = async (data: Partial<IUser>) => {
    try {
        const user = new User({ ...data, passwordResetCode: undefined });
        const savedUser = await user.save();

        // exclude password from the returned user object (edge case, as select: false)
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { password, ...userWithoutPassword } = savedUser.toObject();
        return userWithoutPassword;
    } catch (err) {
        const e = err as {
            code?: number;
            keyPattern?: { email?: number; username?: number };
            keyValue?: unknown;
            message?: string;
        };

        if (e.code === 11000) {
            if (e.keyPattern?.email) {
                throw new DuplicateKeyError(
                    'A user with that email already exists',
                    e.keyValue || e.message,
                );
            } else if (e.keyPattern?.username) {
                throw new DuplicateKeyError(
                    'A user with that username already exists',
                    e.keyValue || e.message,
                );
            }
        }
        throw err;
    }
};

export const upsertDefaultSuperAdminUser = async (username: string, password: string) => {
    const defaultSuperAdminUser = await User.findOneAndUpdate(
        { username },
        {
            username,
            password,
            email: `${username}@authenticator.local`,
            name: 'Default',
            surname: 'SuperAdmin',
            systemRole: SystemRole.SUPERADMIN,
            status: UserStatus.ACTIVE,
        },
        { new: true, upsert: true, setDefaultsOnInsert: true },
    );

    if (!defaultSuperAdminUser.createdBy) {
        return await User.findByIdAndUpdate(
            defaultSuperAdminUser._id,
            { createdBy: defaultSuperAdminUser._id },
            { new: true },
        );
    }

    return defaultSuperAdminUser;
};

export const getUsers = async (page: number, limit: number, createdBy?: string) => {
    const skip = (page - 1) * limit;
    const query = createdBy ? { createdBy } : {};

    const [users, totalItems] = await Promise.all([
        User.find(query).skip(skip).limit(limit).populate('createdBy', 'username'),
        User.countDocuments(query),
    ]);

    return { users, totalItems };
};

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const searchUsers = async (
    page: number,
    limit: number,
    filters: UserSearchFilters,
    createdBy?: string,
) => {
    const skip = (page - 1) * limit;
    const query: Record<string, unknown> = {};
    if (filters.usernameOrEmail) {
        const usernameOrEmailRegex = new RegExp(escapeRegex(filters.usernameOrEmail), 'i');
        query.$or = [{ username: usernameOrEmailRegex }, { email: usernameOrEmailRegex }];
    }
    if (filters.username) {
        query.username = new RegExp(escapeRegex(filters.username), 'i');
    }
    if (filters.email) {
        query.email = new RegExp(escapeRegex(filters.email), 'i');
    }
    if (filters.systemRole) {
        query.systemRole = filters.systemRole;
    }
    if (filters.status) {
        query.status = filters.status;
    }
    if (createdBy) {
        query.createdBy = createdBy;
    }
    const [users, totalItems] = await Promise.all([
        User.find(query).skip(skip).limit(limit).populate('createdBy', 'username'),
        User.countDocuments(query),
    ]);

    return { users, totalItems };
};

export const getUserById = async (id: string, createdBy?: string) => {
    return await User.findOne({ _id: id, ...(createdBy ? { createdBy } : {}) });
};

export const getUserByIdWithPassword = async (id: string) => {
    return await User.findById(id).select('+password');
};

export const getUserByUsername = async (username: string, createdBy?: string) => {
    return await User.findOne({ username, ...(createdBy ? { createdBy } : {}) });
};

export const getUserByEmail = async (email: string) => {
    return await User.findOne({ email });
};

export const getUserByGitHubId = (id: string) => User.findOne({ 'integrations.github.id': id });

export const getUsersByVerifiedEmails = (emails: string[]) =>
    User.find({ email: { $in: emails.map((email) => new RegExp(`^${escapeRegex(email)}$`, 'i')) } })
        .select('+integrations')
        .limit(2);

export const linkGitHubIntegration = (user: IUser, id: string) =>
    User.findOneAndUpdate(
        {
            _id: user._id,
            email: user.email,
            status: { $in: [UserStatus.ACTIVE, null] },
            'integrations.github.id': null,
        },
        { $set: { 'integrations.github.id': id } },
        { new: true },
    );

export const createGitHubUser = ({
    githubId,
    ...data
}: {
    githubId: string;
    email: string;
    username: string;
}) =>
    User.create({
        ...data,
        integrations: { github: { id: githubId } },
        systemRole: SystemRole.USER,
        status: UserStatus.ACTIVE,
    });

export const getUserByRefreshTokenHash = async (refreshTokenHash: string) => {
    return await User.findOne({
        refreshTokens: {
            $elemMatch: {
                tokenHash: refreshTokenHash,
                expiresAt: { $gt: new Date() },
            },
        },
    }).select('+refreshTokens');
};

export const getUserWithRefreshTokens = async (id: string) => {
    return await User.findById(id).select('+refreshTokens');
};

export const updateUserById = async (id: string, data: Partial<IUser>, createdBy?: string) => {
    try {
        return await User.findOneAndUpdate({ _id: id, ...(createdBy ? { createdBy } : {}) }, data, {
            new: true,
        });
    } catch (err) {
        const e = err as {
            code?: number;
            keyPattern?: { email?: number; username?: number };
            keyValue?: unknown;
            message?: string;
        };
        if (e.code === 11000) {
            if (e.keyPattern?.email) {
                throw new DuplicateKeyError(
                    'A user with that email already exists',
                    e.keyValue || e.message,
                );
            } else if (e.keyPattern?.username) {
                throw new DuplicateKeyError(
                    'A user with that username already exists',
                    e.keyValue || e.message,
                );
            }
        }
        throw err;
    }
};

export const updateUserByUsername = async (
    username: string,
    data: Partial<IUser>,
    createdBy?: string,
) => {
    try {
        return await User.findOneAndUpdate(
            { username, ...(createdBy ? { createdBy } : {}) },
            data,
            { new: true },
        );
    } catch (err) {
        const e = err as {
            code?: number;
            keyPattern?: { email?: number; username?: number };
            keyValue?: unknown;
            message?: string;
        };
        if (e.code === 11000) {
            if (e.keyPattern?.email) {
                throw new DuplicateKeyError(
                    'A user with that email already exists',
                    e.keyValue || e.message,
                );
            } else if (e.keyPattern?.username) {
                throw new DuplicateKeyError(
                    'A user with that username already exists',
                    e.keyValue || e.message,
                );
            }
        }
        throw err;
    }
};

export const deleteUserById = async (id: string, createdBy?: string) => {
    return await User.findOneAndDelete({ _id: id, ...(createdBy ? { createdBy } : {}) });
};

export const deleteUserByUsername = async (username: string, createdBy?: string) => {
    return await User.findOneAndDelete({ username, ...(createdBy ? { createdBy } : {}) });
};

export const addRefreshToken = async (
    id: string,
    refreshTokenHash: string,
    refreshTokenExpiresAt: Date,
) => {
    await User.findByIdAndUpdate(id, {
        $pull: {
            refreshTokens: {
                expiresAt: { $lte: new Date() },
            },
        },
    });

    return await User.findByIdAndUpdate(
        id,
        {
            $push: {
                refreshTokens: {
                    tokenHash: refreshTokenHash,
                    expiresAt: refreshTokenExpiresAt,
                    createdAt: new Date(),
                    lastUsedAt: new Date(),
                },
            },
        },
        { new: true },
    );
};

export const getRefreshTokenByHash = async (refreshTokenHash: string) => {
    const user = await getUserByRefreshTokenHash(refreshTokenHash);
    return user?.refreshTokens?.find(
        (storedToken) =>
            storedToken.tokenHash === refreshTokenHash && storedToken.expiresAt > new Date(),
    );
};

export const rotateRefreshToken = async (
    currentRefreshTokenHash: string,
    nextRefreshTokenHash: string,
    nextRefreshTokenExpiresAt: Date,
) => {
    return await User.findOneAndUpdate(
        {
            'refreshTokens.tokenHash': currentRefreshTokenHash,
            'refreshTokens.expiresAt': { $gt: new Date() },
        },
        {
            $set: {
                'refreshTokens.$.tokenHash': nextRefreshTokenHash,
                'refreshTokens.$.expiresAt': nextRefreshTokenExpiresAt,
                'refreshTokens.$.lastUsedAt': new Date(),
            },
        },
        { new: true },
    );
};

export const removeRefreshTokenByHash = async (refreshTokenHash: string) => {
    return await User.findOneAndUpdate(
        { 'refreshTokens.tokenHash': refreshTokenHash },
        { $pull: { refreshTokens: { tokenHash: refreshTokenHash } } },
        { new: true },
    );
};

export const removeRefreshTokenById = async (userId: string, refreshTokenId: string) => {
    if (!Types.ObjectId.isValid(refreshTokenId)) return null;

    return await User.findOneAndUpdate(
        { _id: userId, 'refreshTokens._id': refreshTokenId },
        { $pull: { refreshTokens: { _id: new Types.ObjectId(refreshTokenId) } } },
        { new: true },
    );
};

export const removeAllRefreshTokens = async (userId: string) => {
    const user = await User.findByIdAndUpdate(
        userId,
        { $set: { refreshTokens: [] } },
        { new: false },
    ).select('+refreshTokens');

    if (!user) return null;

    return user.refreshTokens?.length ?? 0;
};

export const cleanupExpiredRefreshTokens = async (userId: string) => {
    return await User.findByIdAndUpdate(
        userId,
        {
            $pull: {
                refreshTokens: {
                    expiresAt: { $lte: new Date() },
                },
            },
        },
        { new: true },
    );
};

export const updateLastLoginAt = async (id: string) => {
    return await User.findByIdAndUpdate(id, { lastLoginAt: new Date() }, { new: true });
};

export const findUserByLoginHandle = async (loginHandle: string) => {
    return User.findOne({
        $or: [{ username: loginHandle }, { email: loginHandle }],
    }).select('+password +passwordResetCode');
};

export const storePasswordResetCode = (user: IUser, code: PasswordResetCode) =>
    User.updateOne(resetAccountFilter(user), { $set: { passwordResetCode: code } });

export const recordPasswordResetAttempt = (user: IUser, codeId: string, password: string | null) =>
    User.findOneAndUpdate(
        {
            ...resetAccountFilter(user),
            'passwordResetCode.id': codeId,
            'passwordResetCode.expiresAt': { $gt: new Date() },
            'passwordResetCode.failedAttempts': { $lt: bootEnv.MAX_PASSWORD_RESET_ATTEMPTS },
        },
        password === null
            ? { $inc: { 'passwordResetCode.failedAttempts': 1 } }
            : { $set: { password, refreshTokens: [] } },
    ).select('_id');

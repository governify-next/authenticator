import mongoose, { Schema, Document, Types, type InferSchemaType } from 'mongoose';
import bcrypt from 'bcrypt';
import { SystemRole } from '../types/systemRole.js';
import { UserStatus } from '../types/userStatus.js';

export interface IUserRefreshToken {
    _id: Types.ObjectId;
    tokenHash: string;
    expiresAt: Date;
    createdAt: Date;
    lastUsedAt: Date;
}

const passwordResetCodeSchema = new Schema(
    {
        id: { type: String, required: true },
        digest: { type: String, required: true },
        expiresAt: { type: Date, required: true },
        failedAttempts: { type: Number, required: true },
    },
    { _id: false, id: false },
);

export type PasswordResetCode = InferSchemaType<typeof passwordResetCodeSchema>;

const integrationSchema = new Schema(
    { id: { type: String, required: true } },
    { _id: false, id: false },
);

type UserIntegration = InferSchemaType<typeof integrationSchema>;

export interface IUser extends Document {
    username: string;
    email: string;
    password?: string;
    integrations?: Map<string, UserIntegration>;
    createdBy?: Types.ObjectId;
    name: string;
    surname: string;
    systemRole: SystemRole;
    status: UserStatus;
    lastLoginAt?: Date;
    refreshTokens?: IUserRefreshToken[];
    passwordResetCode?: PasswordResetCode;
    validatePassword(password: string): Promise<boolean>;
}

const userSchema = new Schema<IUser>(
    {
        username: { type: String, required: true, unique: true },
        email: { type: String, required: true, unique: true },
        password: { type: String, required: requiredForPasswordAccount, select: false },
        integrations: { type: Map, of: integrationSchema, select: false },
        createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
        name: { type: String, default: '', required: requiredForPasswordAccount },
        surname: { type: String, default: '', required: requiredForPasswordAccount },
        systemRole: { type: String, required: true, enum: Object.values(SystemRole) },
        status: {
            type: String,
            required: true,
            enum: Object.values(UserStatus),
            default: UserStatus.ACTIVE,
        },
        lastLoginAt: { type: Date },
        refreshTokens: {
            type: [
                {
                    tokenHash: { type: String, required: true },
                    expiresAt: { type: Date, required: true },
                    createdAt: { type: Date, required: true, default: Date.now },
                    lastUsedAt: { type: Date, required: true, default: Date.now },
                },
            ],
            default: [],
            select: false,
        },
        passwordResetCode: { type: passwordResetCodeSchema, select: false },
    },
    { timestamps: true },
);

function requiredForPasswordAccount(this: IUser) {
    return !this.integrations?.size;
}

userSchema.index(
    { 'integrations.github.id': 1 },
    { unique: true, partialFilterExpression: { 'integrations.github.id': { $type: 'string' } } },
);

userSchema.pre('save', async function () {
    if (!this.isModified('password') || !this.password) {
        return;
    }

    this.password = await bcrypt.hash(this.password, 10 /* SALT_ROUNDS */);
    this.passwordResetCode = undefined;
});

userSchema.pre('findOneAndUpdate', async function () {
    const update = this.getUpdate();
    if (!update || Array.isArray(update)) return;

    const resetFields = ['password', 'email'];
    if (
        resetFields.some(
            (field) => update[field] !== undefined || update.$set?.[field] !== undefined,
        )
    ) {
        update.$unset = { ...update.$unset, passwordResetCode: 1 };
    }

    if (update.password) {
        update.password = await bcrypt.hash(update.password, 10 /* SALT_ROUNDS */);
    } else if (update.$set?.password) {
        update.$set.password = await bcrypt.hash(update.$set.password, 10 /* SALT_ROUNDS */);
    }
});

userSchema.methods.validatePassword = async function (this: IUser, password: string) {
    return this.password ? bcrypt.compare(password, this.password) : false;
};

const User = mongoose.model<IUser>('User', userSchema);
export default User;

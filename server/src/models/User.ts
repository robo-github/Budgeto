import mongoose, { Document, Model, Schema } from 'mongoose';

export type AuthProvider = 'email' | 'google' | 'both';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash?: string;
  googleId?: string;
  avatarUrl?: string;
  authProvider: AuthProvider;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: false, select: false },
    googleId: { type: String, required: false, sparse: true, index: true },
    avatarUrl: { type: String, required: false },
    authProvider: {
      type: String,
      enum: ['email', 'google', 'both'],
      default: 'email',
    },
  },
  { timestamps: true }
);

export const UserModel: Model<IUser> =
  (mongoose.models.User as Model<IUser> | undefined) ??
  mongoose.model<IUser>('User', userSchema);

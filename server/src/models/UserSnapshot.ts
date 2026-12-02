import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export interface IUserSnapshot extends Document {
  userId: Types.ObjectId;
  version: number;
  snapshot: Record<string, unknown>;
  clientExportedAt: string;
  createdAt: Date;
  updatedAt: Date;
}

const userSnapshotSchema = new Schema<IUserSnapshot>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    version: { type: Number, required: true, default: 2 },
    snapshot: { type: Schema.Types.Mixed, required: true },
    clientExportedAt: { type: String, required: true },
  },
  { timestamps: true }
);

export const UserSnapshotModel: Model<IUserSnapshot> =
  (mongoose.models.UserSnapshot as Model<IUserSnapshot> | undefined) ??
  mongoose.model<IUserSnapshot>('UserSnapshot', userSnapshotSchema);

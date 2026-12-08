import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export interface INotionDataSourceRef {
  id: string;
  name: string;
}

export interface IUserNotionConfig extends Document {
  userId: Types.ObjectId;
  encryptedToken?: string;
  databaseId: string;
  databaseTitle: string;
  dataSourceId?: string;
  dataSourceName?: string;
  dataSources: INotionDataSourceRef[];
  detectedColumns: string[];
  autoSync: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const dataSourceRefSchema = new Schema<INotionDataSourceRef>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
  },
  { _id: false }
);

const userNotionConfigSchema = new Schema<IUserNotionConfig>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    encryptedToken: { type: String, required: false, select: false },
    databaseId: { type: String, required: true },
    databaseTitle: { type: String, required: true, default: 'Trade Journal' },
    dataSourceId: { type: String, required: false },
    dataSourceName: { type: String, required: false },
    dataSources: { type: [dataSourceRefSchema], default: [] },
    detectedColumns: { type: [String], default: [] },
    autoSync: { type: Boolean, required: true, default: true },
  },
  { timestamps: true }
);

export const UserNotionConfigModel: Model<IUserNotionConfig> =
  (mongoose.models.UserNotionConfig as Model<IUserNotionConfig> | undefined) ??
  mongoose.model<IUserNotionConfig>('UserNotionConfig', userNotionConfigSchema);

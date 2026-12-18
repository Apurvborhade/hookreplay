import mongoose, { type HydratedDocument, type InferSchemaType } from 'mongoose';

const endpointSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    token: { type: String, required: true, unique: true },
    isActive: { type: Boolean, required: true, default: true },
    autoForward: { type: Boolean, required: true, default: false },
    forwardUrl: { type: String, default: null },
  },
  { timestamps: true },
);

export type EndpointFields = InferSchemaType<typeof endpointSchema>;
export type EndpointDocument = HydratedDocument<EndpointFields>;

export const Endpoint = mongoose.model('Endpoint', endpointSchema);

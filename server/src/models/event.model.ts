import mongoose, { type HydratedDocument, type InferSchemaType } from 'mongoose';

// Mongoose treats an empty string or empty Buffer as missing, so fields that may
// legitimately be empty (query, header value, body) are not marked required.
const headerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    value: { type: String, default: '' },
  },
  { _id: false },
);

const eventSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  endpointId: { type: mongoose.Schema.Types.ObjectId, ref: 'Endpoint', required: true },
  method: { type: String, required: true },
  query: { type: String, default: '' },
  headers: { type: [headerSchema], required: true },
  contentType: { type: String, default: null },
  body: { type: Buffer },
  size: { type: Number, required: true },
  receivedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
});

// Newest first for one endpoint; _id breaks ties between events in the same millisecond.
eventSchema.index({ endpointId: 1, receivedAt: -1, _id: -1 });
// TTL: MongoDB deletes each event once its expiresAt has passed.
eventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type EventFields = InferSchemaType<typeof eventSchema>;
export type EventDocument = HydratedDocument<EventFields>;

export const Event = mongoose.model('Event', eventSchema);

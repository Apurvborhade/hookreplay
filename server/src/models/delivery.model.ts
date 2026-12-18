import mongoose, { type HydratedDocument, type InferSchemaType } from 'mongoose';

export const DELIVERY_TRIGGERS = ['manual', 'auto'] as const;
export const DELIVERY_STATUSES = ['pending', 'processing', 'succeeded', 'failed'] as const;

const attemptSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true },
    startedAt: { type: Date, required: true },
    durationMs: { type: Number, required: true },
    // Either a status code from the target or an error, never both.
    statusCode: { type: Number, default: null },
    error: { type: String, default: null },
    responsePreview: { type: String, default: null },
  },
  { _id: false },
);

const ref = (model: string) => ({
  type: mongoose.Schema.Types.ObjectId,
  ref: model,
  required: true,
});

const deliverySchema = new mongoose.Schema(
  {
    userId: ref('User'),
    endpointId: ref('Endpoint'),
    eventId: ref('Event'),
    targetUrl: { type: String, required: true },
    trigger: { type: String, enum: DELIVERY_TRIGGERS, required: true },
    status: { type: String, enum: DELIVERY_STATUSES, default: 'pending', required: true },
    attemptCount: { type: Number, default: 0, required: true },
    /** When it is due; null once it is finished. */
    nextAttemptAt: { type: Date, default: null },
    /** Set by the worker that claimed it, so a worker that lost its lock cannot save a result. */
    lockId: { type: String, default: null },
    lockedUntil: { type: Date, default: null },
    attempts: { type: [attemptSchema], default: [] },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

deliverySchema.index({ status: 1, nextAttemptAt: 1 }); // find due jobs
deliverySchema.index({ status: 1, lockedUntil: 1 }); // find jobs whose worker crashed
deliverySchema.index({ eventId: 1 });
deliverySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type DeliveryFields = InferSchemaType<typeof deliverySchema>;
export type DeliveryDocument = HydratedDocument<DeliveryFields>;

export const Delivery = mongoose.model('Delivery', deliverySchema);

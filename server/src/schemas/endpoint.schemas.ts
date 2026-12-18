import { z } from 'zod';
import { ENDPOINT_NAME_MAX_LENGTH } from '../config/constants.js';
import { targetUrlSchema } from './common.schemas.js';

const name = z
  .string()
  .trim()
  .min(1, 'is required')
  .max(ENDPOINT_NAME_MAX_LENGTH, `must be at most ${ENDPOINT_NAME_MAX_LENGTH} characters`);

// null clears it.
const forwardUrl = targetUrlSchema.nullable();

// Strict: any other field (userId, token, _id, ...) is rejected, never silently applied.
export const createEndpointSchema = z.strictObject({
  name,
  autoForward: z.boolean().optional(),
  forwardUrl: forwardUrl.optional(),
});

export const updateEndpointSchema = z
  .strictObject({
    name: name.optional(),
    isActive: z.boolean().optional(),
    autoForward: z.boolean().optional(),
    forwardUrl: forwardUrl.optional(),
  })
  .refine((changes) => Object.keys(changes).length > 0, 'must change at least one field');

export type CreateEndpointInput = z.infer<typeof createEndpointSchema>;
export type UpdateEndpointInput = z.infer<typeof updateEndpointSchema>;

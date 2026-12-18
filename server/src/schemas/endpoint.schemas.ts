import { z } from 'zod';
import { ENDPOINT_NAME_MAX_LENGTH } from '../config/constants.js';
import { isAllowedTargetUrl } from '../utils/targetUrl.js';

const name = z
  .string()
  .trim()
  .min(1, 'is required')
  .max(ENDPOINT_NAME_MAX_LENGTH, `must be at most ${ENDPOINT_NAME_MAX_LENGTH} characters`);

// null clears it.
const forwardUrl = z
  .string()
  .trim()
  .refine(isAllowedTargetUrl, 'must be an http or https URL without a username or password')
  .nullable();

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

export const endpointIdParamsSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/i, 'must be a valid id'),
});

export type CreateEndpointInput = z.infer<typeof createEndpointSchema>;
export type UpdateEndpointInput = z.infer<typeof updateEndpointSchema>;

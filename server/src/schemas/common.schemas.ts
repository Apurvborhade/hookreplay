import { z } from 'zod';
import { isAllowedTargetUrl } from '../utils/targetUrl.js';

export const idParamsSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/i, 'must be a valid id'),
});

export const targetUrlSchema = z
  .string()
  .trim()
  .refine(isAllowedTargetUrl, 'must be an http or https URL without a username or password');

import { z } from 'zod';

export const idParamsSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/i, 'must be a valid id'),
});

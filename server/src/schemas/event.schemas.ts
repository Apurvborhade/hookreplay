import { z } from 'zod';
import { EVENT_PAGE_SIZE_DEFAULT, EVENT_PAGE_SIZE_MAX } from '../config/constants.js';
import { decodeCursor } from '../utils/cursor.js';

const dateTime = z.iso
  .datetime({ offset: true, error: 'must be an ISO date and time' })
  .transform((value) => new Date(value));

export const eventListQuerySchema = z
  .object({
    limit: z.coerce
      .number('must be a number')
      .int('must be a whole number')
      .min(1, 'must be at least 1')
      .max(EVENT_PAGE_SIZE_MAX, `must be at most ${EVENT_PAGE_SIZE_MAX}`)
      .default(EVENT_PAGE_SIZE_DEFAULT),
    cursor: z
      .string()
      .transform((value, ctx) => {
        const position = decodeCursor(value);
        if (position) return position;
        ctx.addIssue({ code: 'custom', message: 'is not valid' });
        return z.NEVER;
      })
      .optional(),
    method: z
      .string()
      .regex(/^[A-Za-z-]{1,20}$/, 'must be an HTTP method')
      .toUpperCase()
      .optional(),
    from: dateTime.optional(),
    to: dateTime.optional(),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ['from'],
    message: 'must not be after to',
  });

export type EventListQuery = z.infer<typeof eventListQuerySchema>;

import { z } from 'zod';
import { targetUrlSchema } from './common.schemas.js';

export const replaySchema = z.strictObject({ targetUrl: targetUrlSchema });

export type ReplayInput = z.infer<typeof replaySchema>;

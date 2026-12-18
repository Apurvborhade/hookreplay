import type { Request, Response } from 'express';
import { currentUserId } from '../middleware/requireAuth.js';
import { parseQuery } from '../middleware/validate.js';
import { eventListQuerySchema } from '../schemas/event.schemas.js';
import * as eventService from '../services/event.service.js';

type IdParams = { id: string };

export async function listForEndpoint(req: Request<IdParams>, res: Response): Promise<void> {
  const query = parseQuery(eventListQuerySchema, req.query);
  res.json(await eventService.listEvents(currentUserId(req), req.params.id, query));
}

export async function get(req: Request<IdParams>, res: Response): Promise<void> {
  res.json({ event: await eventService.getEventDetails(currentUserId(req), req.params.id) });
}

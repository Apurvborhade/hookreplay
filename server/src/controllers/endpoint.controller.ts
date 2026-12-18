import type { Request, Response } from 'express';
import type { AppConfig } from '../config/appConfig.js';
import { unauthenticated } from '../middleware/requireAuth.js';
import type { CreateEndpointInput, UpdateEndpointInput } from '../schemas/endpoint.schemas.js';
import * as endpointService from '../services/endpoint.service.js';

type IdParams = { id: string };

function currentUserId(req: { userId?: string }): string {
  if (!req.userId) throw unauthenticated();
  return req.userId;
}

export function createEndpointController(config: AppConfig) {
  const present = (endpoint: Parameters<typeof endpointService.toPublicEndpoint>[0]) =>
    endpointService.toPublicEndpoint(endpoint, config.publicUrl);

  return {
    async list(req: Request, res: Response): Promise<void> {
      const endpoints = await endpointService.listEndpoints(currentUserId(req));
      res.json({ items: endpoints.map(present) });
    },

    async create(req: Request, res: Response): Promise<void> {
      const input = req.body as CreateEndpointInput;
      const endpoint = await endpointService.createEndpoint(currentUserId(req), input);
      res.status(201).json({ endpoint: present(endpoint) });
    },

    async get(req: Request<IdParams>, res: Response): Promise<void> {
      const endpoint = await endpointService.getEndpoint(currentUserId(req), req.params.id);
      res.json({ endpoint: present(endpoint) });
    },

    async update(req: Request<IdParams>, res: Response): Promise<void> {
      const changes = req.body as UpdateEndpointInput;
      const endpoint = await endpointService.updateEndpoint(
        currentUserId(req),
        req.params.id,
        changes,
      );
      res.json({ endpoint: present(endpoint) });
    },

    async remove(req: Request<IdParams>, res: Response): Promise<void> {
      await endpointService.deleteEndpoint(currentUserId(req), req.params.id);
      res.status(204).end();
    },
  };
}

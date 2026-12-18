import { Delivery } from '../models/delivery.model.js';
import { Endpoint, type EndpointDocument } from '../models/endpoint.model.js';
import { Event } from '../models/event.model.js';
import type { CreateEndpointInput, UpdateEndpointInput } from '../schemas/endpoint.schemas.js';
import { AppError } from '../utils/AppError.js';
import { isDuplicateKeyError } from '../utils/mongoErrors.js';
import { generateEndpointToken } from '../utils/token.js';

export type PublicEndpoint = {
  id: string;
  name: string;
  token: string;
  url: string;
  isActive: boolean;
  autoForward: boolean;
  forwardUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const TOKEN_ATTEMPTS = 3;

// Built field by field, so userId never reaches a response.
export function toPublicEndpoint(endpoint: EndpointDocument, publicUrl: string): PublicEndpoint {
  return {
    id: endpoint.id,
    name: endpoint.name,
    token: endpoint.token,
    url: `${publicUrl}/hooks/${endpoint.token}`,
    isActive: endpoint.isActive,
    autoForward: endpoint.autoForward,
    forwardUrl: endpoint.forwardUrl ?? null,
    createdAt: endpoint.createdAt,
    updatedAt: endpoint.updatedAt,
  };
}

// Another user's endpoint gets the same answer as a missing one.
function endpointNotFound(): AppError {
  return new AppError(404, 'NOT_FOUND', 'Endpoint not found');
}

function assertForwardingSettings(autoForward: boolean, forwardUrl: string | null): void {
  if (autoForward && !forwardUrl) {
    throw new AppError(400, 'VALIDATION_ERROR', 'forwardUrl: is required when autoForward is on');
  }
}

export async function listEndpoints(userId: string): Promise<EndpointDocument[]> {
  return Endpoint.find({ userId }).sort({ createdAt: -1, _id: -1 });
}

export async function createEndpoint(
  userId: string,
  input: CreateEndpointInput,
): Promise<EndpointDocument> {
  const autoForward = input.autoForward ?? false;
  const forwardUrl = input.forwardUrl ?? null;
  assertForwardingSettings(autoForward, forwardUrl);

  for (let attempt = 1; ; attempt++) {
    try {
      return await Endpoint.create({
        userId,
        name: input.name,
        token: generateEndpointToken(),
        autoForward,
        forwardUrl,
      });
    } catch (err) {
      // A token collision is astronomically unlikely, but the unique index makes it safe to retry.
      if (!isDuplicateKeyError(err, 'token') || attempt >= TOKEN_ATTEMPTS) throw err;
    }
  }
}

export async function getEndpoint(userId: string, id: string): Promise<EndpointDocument> {
  const endpoint = await Endpoint.findOne({ _id: id, userId });
  if (!endpoint) throw endpointNotFound();
  return endpoint;
}

export async function updateEndpoint(
  userId: string,
  id: string,
  changes: UpdateEndpointInput,
): Promise<EndpointDocument> {
  const endpoint = await getEndpoint(userId, id);

  const autoForward = changes.autoForward ?? endpoint.autoForward;
  const forwardUrl =
    changes.forwardUrl !== undefined ? changes.forwardUrl : (endpoint.forwardUrl ?? null);
  assertForwardingSettings(autoForward, forwardUrl);

  // Only these fields can change; userId and token are never read from the request.
  if (changes.name !== undefined) endpoint.name = changes.name;
  if (changes.isActive !== undefined) endpoint.isActive = changes.isActive;
  endpoint.autoForward = autoForward;
  endpoint.forwardUrl = forwardUrl;

  return endpoint.save();
}

export async function deleteEndpoint(userId: string, id: string): Promise<void> {
  // Children first: if this fails halfway, the endpoint still exists and the user can retry.
  // A webhook arriving in between leaves hidden data, which the TTL indexes remove.
  await Delivery.deleteMany({ endpointId: id, userId });
  await Event.deleteMany({ endpointId: id, userId });
  const { deletedCount } = await Endpoint.deleteOne({ _id: id, userId });
  if (deletedCount === 0) throw endpointNotFound();
}

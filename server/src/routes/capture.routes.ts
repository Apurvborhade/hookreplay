import express, { Router } from 'express';
import { CAPTURE_BODY_LIMIT_BYTES } from '../config/constants.js';
import { capture } from '../controllers/capture.controller.js';
import { createCaptureLimiter } from '../middleware/rateLimits.js';

/** Public: senders such as Razorpay cannot log in, so the secret token identifies the owner. */
export function createCaptureRouter(): Router {
  const router = Router();

  // Every content type is read as raw bytes. inflate: false answers compressed bodies with
  // 415, which also prevents a small request from expanding into a huge one.
  const rawBody = express.raw({
    type: () => true,
    limit: CAPTURE_BODY_LIMIT_BYTES,
    inflate: false,
  });

  router.all('/:token', createCaptureLimiter(), rawBody, capture);

  return router;
}

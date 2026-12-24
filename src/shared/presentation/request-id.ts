import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';

export const REQUEST_ID_HEADER = 'X-Request-Id';

export const requestIdOptions = { genReqId: () => randomUUID() };

/** Sends the id of each request back, to find its lines in the log. */
export function addRequestId(app: NestFastifyApplication): void {
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', (request, reply, done) => {
      void reply.header(REQUEST_ID_HEADER, request.id);
      done();
    });
}

import { Controller, Get, Param } from '@nestjs/common';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { QueryFailedError } from 'typeorm';
import { addRequestId, requestIdOptions } from '../../request-id';
import { AppLogger } from '../../../infrastructure/logging/app-logger';
import { ExceptionsFilter } from '../exception.filter';

const EMAIL = 'marked.person@example.com';

@Controller('people')
class PersonController {
  @Get(':id')
  find(@Param('id') id: string): void {
    throw new QueryFailedError(
      'SELECT $1',
      [id, EMAIL, 'Marked Name'],
      Object.assign(new Error(`bad value "${EMAIL}" of Marked Name`), {
        code: '22P02',
        severity: 'ERROR',
        detail: EMAIL,
      }),
    );
  }
}

describe('ExceptionsFilter', () => {
  let app: NestFastifyApplication;
  const written: string[] = [];

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PersonController],
    }).compile();
    app = module.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(requestIdOptions),
      { logger: new AppLogger({ colors: false, logLevels: ['error'] }) },
    );
    addRequestId(app);
    app.useGlobalFilters(new ExceptionsFilter());
    await app.init();
  });

  beforeEach(() => {
    written.length = 0;
    for (const stream of [process.stderr, process.stdout]) {
      jest.spyOn(stream, 'write').mockImplementation((text) => {
        written.push(String(text));
        return true;
      });
    }
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(() => app?.close());

  it('should log what is needed to find the fault, without personal data', async () => {
    const response = await app.inject('/people/secret-id?name=Marked');

    const log = written.join('');
    const requestId = String(response.headers['x-request-id']);
    expect(response.statusCode).toBe(500);
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(log).toContain(`GET /people/:id failed (request ${requestId})`);
    expect(log).toContain('QueryFailedError code=22P02');
    expect(log).toContain('exception.filter.spec.ts');
    expect(log).not.toMatch(/marked|secret-id|SELECT/i);
    expect(response.body).not.toMatch(/marked|QueryFailed/i);
  });

  it('should give every request its own id and ignore the one of the caller', async () => {
    const send = () =>
      app.inject({ url: '/missing', headers: { 'x-request-id': 'mine' } });

    const ids = [await send(), await send()].map(
      ({ headers }) => headers['x-request-id'],
    );

    expect(new Set(ids).size).toBe(2);
    expect(ids).not.toContain('mine');
    expect(written).toEqual([]);
  });
});

import { randomInt } from 'crypto';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import RedisMock from 'ioredis-mock';
import { DataSource } from 'typeorm';
import { parseQueryString } from '../../src/shared/presentation/query-string';
import { requestIdOptions } from '../../src/shared/presentation/request-id';
import { createTestDatabase } from '../integration/support/test-database';

type EmailPayload = { to: string; data: { code: string } };

export interface TestApp {
  app: NestFastifyApplication;
  dataSource: DataSource;
  /** Delivers the next emails, or refuses them. */
  emails: { accept: boolean; codes: Map<string, string> };
  /** Signs in with an emailed code, from an address of its own. */
  signIn(email: string): Promise<SignedInUser>;
  close(): Promise<void>;
}

export interface SignedInUser {
  id: string;
  accessToken: string;
  refreshToken: string;
  headers: { authorization: string };
}

const testEnv = (databaseUrl: string): Record<string, string> => ({
  NODE_ENV: 'test',
  COOKIE_SECRET: 'e2e-cookie-secret',
  FRONTEND_URL: 'http://localhost:3000',
  JWT_SECRET: 'e2e-secret-with-at-least-32-characters',
  JWT_REFRESH_SECRET: 'e2e-secret-with-at-least-32-characters',
  DATABASE_URL: databaseUrl,
  GOOGLE_CLIENT_ID: 'lumen-e2e.apps.googleusercontent.com',
  UPSTASH_REDIS_URL: 'redis://127.0.0.1:1',
  RESEND_API_KEY: 'unused-in-tests',
  EMAIL_FROM: 'noreply@example.com',
  R2_ACCESS_KEY: 'unused',
  R2_SECRET_KEY: 'unused',
  R2_BUCKET_NAME: 'unused',
  R2_ENDPOINT: 'http://127.0.0.1:1',
  R2_PUBLIC_URL: 'http://127.0.0.1:1',
});

export async function createTestApp(): Promise<TestApp> {
  const database = await createTestDatabase();
  try {
    return await startApp(database.url, () => database.drop());
  } catch (error) {
    await database.drop();
    throw error;
  }
}

async function startApp(
  databaseUrl: string,
  dropDatabase: () => Promise<void>,
): Promise<TestApp> {
  Object.assign(process.env, testEnv(databaseUrl));
  // The configuration is read while these modules load.
  const { AppModule } = jest.requireActual<
    typeof import('../../src/app.module')
  >('../../src/app.module');
  const { configureHttpApp } =
    jest.requireActual<typeof import('../../src/http-app')>(
      '../../src/http-app',
    );
  const { RedisService } = jest.requireActual<
    typeof import('../../src/shared/infrastructure/redis/redis.service')
  >('../../src/shared/infrastructure/redis/redis.service');
  const { EmailService } = jest.requireActual<
    typeof import('../../src/shared/infrastructure/mail/email.service')
  >('../../src/shared/infrastructure/mail/email.service');

  const { KeepAliveService } = jest.requireActual<
    typeof import('../../src/shared/infrastructure/keep-alive/keep-alive.service')
  >('../../src/shared/infrastructure/keep-alive/keep-alive.service');

  const redis = new RedisMock();
  const emails: TestApp['emails'] = { accept: true, codes: new Map() };
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(RedisService)
    .useValue({ getClient: () => redis })
    .overrideProvider(KeepAliveService)
    .useValue({})
    .overrideProvider(EmailService)
    .useValue({
      send: ({ to, data }: EmailPayload) => {
        if (emails.accept) emails.codes.set(to, data.code);
        return Promise.resolve({ success: emails.accept });
      },
    })
    .compile();
  const app = module.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter({
      ...requestIdOptions,
      querystringParser: parseQueryString,
      trustProxy: true,
    }),
  );
  await configureHttpApp(app);
  await app.init();

  const signIn = async (email: string): Promise<SignedInUser> => {
    const headers = { 'x-forwarded-for': randomAddress() };
    await app.inject({
      method: 'POST',
      url: '/api/iam/email-otp/send',
      headers,
      payload: { email },
    });
    const response = await app.inject({
      method: 'POST',
      url: '/api/iam/login',
      headers,
      payload: { email, otp: emails.codes.get(email) },
    });
    if (response.statusCode !== 201) {
      throw new Error(`Sign-in failed: ${response.body}`);
    }
    const { data } = response.json<{
      data: { accessToken: string; refreshToken: string; user: { id: string } };
    }>();
    return {
      id: data.user.id,
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      headers: { authorization: `Bearer ${data.accessToken}` },
    };
  };

  return {
    app,
    dataSource: module.get(DataSource),
    emails,
    signIn,
    close: async () => {
      await app.close();
      await redis.quit();
      await dropDatabase();
    },
  };
}

/** The rate limit counts per address, so each test client gets its own. */
export function randomAddress(): string {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
}

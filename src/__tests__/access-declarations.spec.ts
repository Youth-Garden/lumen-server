import { RequestMethod, Type } from '@nestjs/common';
import {
  METHOD_METADATA,
  MODULE_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import { IS_PUBLIC_KEY } from '../shared/presentation/decorators/public.decorator';
import {
  REQUIRED_ANY_PERMISSIONS_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from '../shared/presentation/decorators/require-permissions.decorator';
import { IS_SIGNED_IN_KEY } from '../shared/presentation/decorators/signed-in.decorator';

const PUBLIC = 'Public';
const SIGNED_IN = 'SignedIn';
const WORDS = '/vocabulary/words';
const STUDY = '/vocabulary/study';

/** Access table of docs/plans/lumen-complete/spec-rbac.md. */
const EXPECTED_ACCESS: Record<string, string> = {
  'GET /': PUBLIC,
  'POST /iam/email-otp/send': PUBLIC,
  'POST /iam/login': PUBLIC,
  'POST /iam/google-login': PUBLIC,
  'POST /iam/refresh': PUBLIC,
  'POST /iam/logout': PUBLIC,
  'GET /iam/me': SIGNED_IN,
  'GET /iam/me/access': SIGNED_IN,
  'GET /iam/me/export': SIGNED_IN,
  'POST /iam/me/deletion-code': SIGNED_IN,
  'POST /iam/me/deletion': SIGNED_IN,
  'GET /iam/sessions': SIGNED_IN,
  'DELETE /iam/sessions': SIGNED_IN,
  'DELETE /iam/sessions/:id': SIGNED_IN,
  'PUT /iam/profile': SIGNED_IN,
  'PUT /iam/time-zone': SIGNED_IN,
  'PUT /iam/language': SIGNED_IN,
  'GET /admin/audit-logs': 'audit.read',
  'GET /admin/permissions': 'role.read',
  'GET /admin/media': 'media.read',
  'GET /admin/media/:id': 'media.read',
  'POST /admin/media': 'media.upload',
  'DELETE /admin/media/:id': 'media.delete',
  'GET /admin/materials': 'material.read',
  'GET /admin/materials/:id': 'material.read',
  'PUT /admin/materials/:id': 'material.update',
  'GET /admin/analytics/learners': 'analytics.read',
  'GET /admin/settings': 'setting.read',
  'PUT /admin/settings/:key': 'setting.update',
  'GET /settings/public': PUBLIC,
  'GET /admin/marketing/audiences':
    'campaign.read | banner.read | notification.read',
  'GET /admin/marketing/campaigns': 'campaign.read',
  'GET /admin/marketing/campaigns/:id': 'campaign.read',
  'POST /admin/marketing/campaigns': 'campaign.create',
  'PUT /admin/marketing/campaigns/:id': 'campaign.update',
  'PUT /admin/marketing/campaigns/:id/status': 'campaign.publish',
  'DELETE /admin/marketing/campaigns/:id': 'campaign.delete',
  'GET /admin/marketing/banners': 'banner.read',
  'GET /admin/marketing/banners/:id': 'banner.read',
  'POST /admin/marketing/banners': 'banner.create',
  'PUT /admin/marketing/banners/:id': 'banner.update',
  'PUT /admin/marketing/banners/:id/status': 'banner.publish',
  'DELETE /admin/marketing/banners/:id': 'banner.delete',
  'GET /admin/marketing/broadcasts': 'notification.read',
  'GET /admin/marketing/broadcasts/:id': 'notification.read',
  'POST /admin/marketing/broadcasts': 'notification.create',
  'PUT /admin/marketing/broadcasts/:id': 'notification.update',
  'DELETE /admin/marketing/broadcasts/:id': 'notification.delete',
  'POST /admin/marketing/broadcasts/:id/send': 'notification.send',
  'DELETE /admin/marketing/broadcasts/:id/schedule': 'notification.send',
  'GET /banners/active': SIGNED_IN,
  'POST /banners/:id/events': SIGNED_IN,
  'GET /admin/roles': 'role.read',
  'POST /admin/roles': 'role.create',
  'PUT /admin/roles/:id': 'role.update',
  'DELETE /admin/roles/:id': 'role.delete',
  'GET /admin/role-assignments': 'role.read',
  'POST /admin/role-assignments': 'role.assign',
  'DELETE /admin/role-assignments/:userId/:roleId': 'role.assign',
  'GET /admin/users': 'user.read',
  'GET /admin/users/:id': 'user.read',
  'GET /admin/users/:id/progress': 'user.read-progress',
  'POST /admin/users/:id/contact-views': 'user.read-contact',
  'PUT /admin/users/:id': 'user.update',
  'POST /admin/users/:id/lock': 'user.lock',
  'DELETE /admin/users/:id/lock': 'user.lock',
  'POST /admin/users/:id/session-revocations': 'user.revoke-sessions',
  [`GET ${WORDS}`]: PUBLIC,
  [`GET ${WORDS}/:id`]: PUBLIC,
  'GET /admin/vocabulary/words': 'vocabulary.read',
  'GET /admin/vocabulary/words/export': 'vocabulary.export',
  'GET /admin/vocabulary/words/:id': 'vocabulary.read',
  'GET /admin/vocabulary/words/:id/impact': 'vocabulary.delete',
  'POST /admin/vocabulary/words': 'vocabulary.create',
  'PUT /admin/vocabulary/words/:id': 'vocabulary.update',
  'POST /admin/vocabulary/words/bulk-level': 'vocabulary.update',
  'POST /admin/vocabulary/words/bulk-impact': 'vocabulary.delete',
  'POST /admin/vocabulary/words/bulk-delete': 'vocabulary.delete',
  'POST /admin/vocabulary/imports/preview': 'vocabulary.import',
  'POST /admin/vocabulary/imports': 'vocabulary.import',
  'GET /admin/vocabulary/reports': 'vocabulary.review',
  'POST /admin/vocabulary/reports/close': 'vocabulary.review',
  'POST /vocabulary/reports': SIGNED_IN,
  'GET /admin/vocabulary/reviews': 'vocabulary.review',
  'POST /admin/vocabulary/reviews': 'vocabulary.review',
  'GET /admin/vocabulary/summary': 'vocabulary.read',
  'GET /admin/vocabulary/folders': 'folder.read',
  'GET /admin/vocabulary/folders/:id': 'folder.read',
  'POST /admin/vocabulary/folders': 'folder.create',
  'PUT /admin/vocabulary/folders/:id': 'folder.update',
  'GET /admin/vocabulary/folders/:id/impact': 'folder.delete',
  'DELETE /admin/vocabulary/folders/:id': 'folder.delete',
  'POST /admin/vocabulary/folders/:id/words': 'folder.update',
  'POST /admin/vocabulary/folders/:id/words/bulk-remove': 'folder.update',
  'POST /admin/vocabulary/folders/:id/words/bulk-move': 'topic.update',
  'POST /admin/vocabulary/folders/:id/topics': 'topic.create',
  'PUT /admin/vocabulary/folders/:id/topic-order': 'topic.update',
  'PUT /admin/vocabulary/topics/:id': 'topic.update',
  'DELETE /admin/vocabulary/topics/:id': 'topic.delete',
  [`GET ${WORDS}/folders`]: SIGNED_IN,
  [`GET ${WORDS}/folders/:id`]: SIGNED_IN,
  [`GET ${WORDS}/folders/:id/topics`]: SIGNED_IN,
  [`GET ${WORDS}/folders/:id/words`]: SIGNED_IN,
  [`GET ${WORDS}/topics`]: SIGNED_IN,
  [`POST ${WORDS}/folders`]: SIGNED_IN,
  [`PUT ${WORDS}/folders/:id`]: SIGNED_IN,
  [`DELETE ${WORDS}/folders/:id`]: SIGNED_IN,
  [`POST ${WORDS}/flashcards`]: SIGNED_IN,
  [`DELETE ${WORDS}/flashcards/:id`]: SIGNED_IN,
  [`GET ${WORDS}/overview`]: SIGNED_IN,
  [`GET ${STUDY}/queue`]: SIGNED_IN,
  [`GET ${STUDY}/forecast`]: SIGNED_IN,
  [`POST ${STUDY}/reviews`]: SIGNED_IN,
  [`POST ${STUDY}/reviews/:id/undo`]: SIGNED_IN,
  [`POST ${STUDY}/words/:wordId/reset`]: SIGNED_IN,
  [`GET ${STUDY}/settings`]: SIGNED_IN,
  [`PUT ${STUDY}/settings`]: SIGNED_IN,
  [`GET ${STUDY}/preferences`]: SIGNED_IN,
  [`PUT ${STUDY}/preferences`]: SIGNED_IN,
  [`GET ${STUDY}/suggestions`]: SIGNED_IN,
  [`POST ${STUDY}/onboarding`]: SIGNED_IN,
  'GET /progress/dashboard': SIGNED_IN,
  'GET /progress/leaderboard': SIGNED_IN,
  'GET /progress/badges': SIGNED_IN,
  'GET /progress/heatmap': SIGNED_IN,
  'GET /progress/activities': SIGNED_IN,
  'PUT /progress/settings': SIGNED_IN,
  'POST /progress/streak-freeze': SIGNED_IN,
  'GET /materials': SIGNED_IN,
  'GET /materials/:id': SIGNED_IN,
  'POST /materials/dictation': SIGNED_IN,
  'GET /notifications': SIGNED_IN,
  'PATCH /notifications/:id/read': SIGNED_IN,
  'PATCH /notifications/read-all': SIGNED_IN,
  'POST /notifications/debug': 'notification.send',
  'GET /reminders/settings': SIGNED_IN,
  'PUT /reminders/settings': SIGNED_IN,
  'POST /reminders/unsubscribe': PUBLIC,
};

const REQUIRED_ENV = {
  NODE_ENV: 'test',
  COOKIE_SECRET: 'x',
  FRONTEND_URL: 'http://localhost:3000',
  JWT_SECRET: 'x'.repeat(32),
  JWT_REFRESH_SECRET: 'y'.repeat(32),
  DATABASE_URL: 'postgresql://localhost/none',
  GOOGLE_CLIENT_ID: 'x',
  UPSTASH_REDIS_URL: 'redis://localhost',
  RESEND_API_KEY: 'x',
  EMAIL_FROM: 'noreply@example.com',
  R2_ACCESS_KEY: 'x',
  R2_SECRET_KEY: 'x',
  R2_BUCKET_NAME: 'x',
  R2_ENDPOINT: 'http://localhost',
  R2_PUBLIC_URL: 'http://localhost',
};

type ModuleRef = Type | { module: Type; imports?: ModuleRef[] };

async function findControllers(
  ref: ModuleRef | Promise<ModuleRef>,
  seen: Set<unknown>,
): Promise<Type[]> {
  const resolved = await ref;
  if (seen.has(resolved)) return [];
  seen.add(resolved);

  const module = 'module' in resolved ? resolved.module : resolved;
  const read = <T>(key: string) =>
    (Reflect.getMetadata(key, module) as T[] | undefined) ?? [];
  const imports = [
    ...read<ModuleRef>(MODULE_METADATA.IMPORTS),
    ...('module' in resolved ? (resolved.imports ?? []) : []),
  ];
  const nested = await Promise.all(
    imports.map((item) => findControllers(item, seen)),
  );
  return [...read<Type>(MODULE_METADATA.CONTROLLERS), ...nested.flat()];
}

function readRoutes(controller: Type): [string, string][] {
  const prefix = Reflect.getMetadata(PATH_METADATA, controller) as string;
  const prototype = controller.prototype as Record<string, unknown>;

  return Object.getOwnPropertyNames(prototype)
    .map((name) => prototype[name] as object)
    .filter((handler) => Reflect.hasMetadata(METHOD_METADATA, handler))
    .map((handler) => {
      const read = <T>(key: string) => Reflect.getMetadata(key, handler) as T;
      const path = [prefix, read<string>(PATH_METADATA)]
        .map((part) => part.replace(/^\/|\/$/g, ''))
        .filter(Boolean)
        .join('/');
      const declarations = [
        read(IS_PUBLIC_KEY) ? PUBLIC : null,
        read(IS_SIGNED_IN_KEY) ? SIGNED_IN : null,
        read<string[] | undefined>(REQUIRED_PERMISSIONS_KEY)?.join(', '),
        read<string[] | undefined>(REQUIRED_ANY_PERMISSIONS_KEY)?.join(' | '),
      ].filter(Boolean);
      const method = RequestMethod[read<RequestMethod>(METHOD_METADATA)];
      return [`${method} /${path}`, declarations.join(' + ') || 'NONE'];
    });
}

describe('Access declarations', () => {
  const originalEnv = { ...process.env };

  afterAll(() => {
    process.env = originalEnv;
  });

  it('should give every endpoint exactly the access in the spec', async () => {
    Object.assign(process.env, REQUIRED_ENV);
    const { AppModule } =
      jest.requireActual<typeof import('../app.module')>('../app.module');

    const controllers = await findControllers(AppModule, new Set());
    const routes = [...new Set(controllers)].flatMap(readRoutes);

    expect(Object.fromEntries(routes)).toEqual(EXPECTED_ACCESS);
    expect(routes).toHaveLength(Object.keys(EXPECTED_ACCESS).length);
  });
});

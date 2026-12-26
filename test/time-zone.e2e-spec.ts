import { randomUUID } from 'crypto';
import { createTestApp, SignedInUser, TestApp } from './support/test-app';

describe('Time zone of the learner (e2e)', () => {
  let test: TestApp;
  let user: SignedInUser;

  beforeAll(async () => {
    test = await createTestApp();
    user = await test.signIn(`${randomUUID()}@example.com`);
  });

  afterAll(() => test?.close());

  const save = (payload: object) =>
    test.app.inject({
      method: 'PUT',
      url: '/api/iam/time-zone',
      headers: user.headers,
      payload,
    });
  const me = async () => {
    const response = await test.app.inject({
      method: 'GET',
      url: '/api/iam/me',
      headers: user.headers,
    });
    return response.json<{ data: { timeZone: string; timeZoneMode: string } }>()
      .data;
  };

  it('should start in automatic mode, then return the saved values at once', async () => {
    expect(await me()).toMatchObject({
      timeZone: 'Asia/Ho_Chi_Minh',
      timeZoneMode: 'AUTO',
    });

    const response = await save({ timeZone: 'Europe/Paris', mode: 'MANUAL' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      data: { timeZone: 'Europe/Paris', mode: 'MANUAL' },
    });
    expect(await me()).toMatchObject({
      timeZone: 'Europe/Paris',
      timeZoneMode: 'MANUAL',
    });
  });

  it.each([
    [{ timeZone: '+07:00', mode: 'AUTO' }],
    [{ timeZone: 'Mars/Olympus', mode: 'AUTO' }],
    [{ timeZone: 'A'.repeat(65), mode: 'AUTO' }],
    [{ timeZone: '', mode: 'AUTO' }],
    [{ mode: 'AUTO' }],
    [{ timeZone: 'Asia/Tokyo', mode: 'auto' }],
    [{ timeZone: 'Asia/Tokyo' }],
  ])('should refuse %j and save nothing (AC-176)', async (payload) => {
    const before = await me();

    const response = await save(payload);

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(await me()).toEqual(before);
  });
});

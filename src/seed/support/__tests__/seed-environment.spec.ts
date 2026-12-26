import {
  RESET_CONFIRMATION_FLAG,
  resolveSeedTarget,
  SeedScope,
} from '../seed-environment';

const LOCAL_URL = 'postgres://user:secret@127.0.0.1:55432/lumen_data';

describe('resolveSeedTarget', () => {
  it.each(Object.values(SeedScope))(
    'should reject %s seeding when NODE_ENV is production',
    (scope) => {
      expect(() =>
        resolveSeedTarget(
          scope,
          { NODE_ENV: 'production', DATABASE_URL: LOCAL_URL },
          [`${RESET_CONFIRMATION_FLAG}=lumen_data`],
        ),
      ).toThrow('production');
    },
  );

  it.each([
    'postgres://user:secret@db.example.com:5432/lumen',
    'postgres://user:secret@localhost.example.com/lumen',
    'postgres://user:secret@localhost/lumen?host=db.example.com',
  ])('should reject a database that is not local', (url) => {
    expect(() =>
      resolveSeedTarget(
        SeedScope.CONTENT,
        { NODE_ENV: 'development', DATABASE_URL: url },
        [],
      ),
    ).toThrow('local database');
  });

  it('should return the connection target when the database is local', () => {
    expect(
      resolveSeedTarget(
        SeedScope.CONTENT,
        { NODE_ENV: 'development', DATABASE_URL: LOCAL_URL },
        [],
      ),
    ).toEqual({
      url: LOCAL_URL,
      host: '127.0.0.1',
      port: '55432',
      database: 'lumen_data',
    });
  });

  it('should reject demo and reset seeding when NODE_ENV is not development', () => {
    for (const scope of [SeedScope.DEMO, SeedScope.RESET]) {
      expect(() =>
        resolveSeedTarget(
          scope,
          { NODE_ENV: 'staging', DATABASE_URL: LOCAL_URL },
          [`${RESET_CONFIRMATION_FLAG}=lumen_data`],
        ),
      ).toThrow('NODE_ENV=development');
    }
  });

  it.each([
    [[]],
    [[RESET_CONFIRMATION_FLAG]],
    [[`${RESET_CONFIRMATION_FLAG}=other`]],
  ])(
    'should reject a reset when the flag does not name the database',
    (args) => {
      expect(() =>
        resolveSeedTarget(
          SeedScope.RESET,
          { NODE_ENV: 'development', DATABASE_URL: LOCAL_URL },
          args,
        ),
      ).toThrow(RESET_CONFIRMATION_FLAG);
    },
  );
});

import { Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { Permission, PERMISSION_CATALOG } from '../../../constants/enums';
import { Public } from '../../decorators/public.decorator';
import { RequirePermissions } from '../../decorators/require-permissions.decorator';
import { SignedIn } from '../../decorators/signed-in.decorator';
import { PermissionsGuard } from '../permissions.guard';

class ProbeController {
  undeclared(this: void): void {}

  @Public()
  open(this: void): void {}

  @SignedIn()
  signedIn(this: void): void {}

  @RequirePermissions(Permission.TOPIC_CREATE, Permission.MEDIA_READ)
  restricted(this: void): void {}
}

describe('PermissionsGuard', () => {
  const guard = new PermissionsGuard(new Reflector());
  const probe = new ProbeController();
  let warn: jest.SpyInstance;
  let error: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  const call = (handler: () => void, permissions: Permission[] = []) =>
    guard.canActivate(
      new ExecutionContextHost(
        [
          {
            user: {
              userId: 'user-1',
              sessionId: 'session-1',
              isAdmin: false,
              permissions,
            },
          },
        ],
        ProbeController,
        handler,
      ),
    );

  it.each([
    ['Public', probe.open],
    ['SignedIn', probe.signedIn],
  ])(
    'should allow a person without permissions on a %s route',
    (_l, handler) => {
      expect(call(handler)).toBe(true);
    },
  );

  it('should refuse everyone and log an error when a route has no declaration', () => {
    expect(() => call(probe.undeclared, PERMISSION_CATALOG)).toThrow(
      expect.objectContaining({ code: 'FORBIDDEN', httpStatus: 403 }) as Error,
    );
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('ProbeController.undeclared'),
    );
  });

  it('should need every listed permission', () => {
    expect(() => call(probe.restricted, [Permission.TOPIC_CREATE])).toThrow(
      expect.objectContaining({ code: 'FORBIDDEN' }) as Error,
    );
    expect(warn).toHaveBeenCalledWith(
      'User user-1 was refused at ProbeController.restricted: missing media.read',
    );
    expect(
      call(probe.restricted, [Permission.MEDIA_READ, Permission.TOPIC_CREATE]),
    ).toBe(true);
  });
});

import {
  Permission,
  PERMISSION_CATALOG,
} from '../../../../shared/constants/enums';
import { includesAdmin, resolvePermissions } from '../role-permissions';

describe('resolvePermissions', () => {
  it('should give an admin the whole catalog when the stored list is empty', () => {
    const roles = [{ code: 'ADMIN', permissions: [] }];

    expect(resolvePermissions(roles)).toEqual(PERMISSION_CATALOG);
    expect(includesAdmin(roles)).toBe(true);
  });

  it('should join the permissions of two roles in catalog order', () => {
    const roles = [
      { code: null, permissions: ['media.read', 'user.read'] },
      { code: 'CONTENT', permissions: ['vocabulary.read', 'media.read'] },
    ];

    expect(resolvePermissions(roles)).toEqual([
      Permission.VOCABULARY_READ,
      Permission.MEDIA_READ,
      Permission.USER_READ,
    ]);
    expect(includesAdmin(roles)).toBe(false);
  });

  it('should ignore a stored code that left the catalog', () => {
    const roles = [{ code: null, permissions: ['quiz.read', 'topic.create'] }];

    expect(resolvePermissions(roles)).toEqual([Permission.TOPIC_CREATE]);
  });

  it('should give nothing without a role', () => {
    expect(resolvePermissions([])).toEqual([]);
  });

  it('should hold 49 permissions', () => {
    expect(new Set(PERMISSION_CATALOG).size).toBe(49);
  });
});

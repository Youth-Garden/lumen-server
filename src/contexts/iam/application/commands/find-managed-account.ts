import { AppException } from '../../../../shared/domain/exceptions';
import {
  assertCanManage,
  type ManagedAccount,
} from '../../domain/access-rules';
import { AuthEx } from '../../domain/exceptions/auth.exception';
import type { AccessChange } from '../ports/access-change.repository';

export async function findManagedAccount(
  access: AccessChange,
  userId: string,
): Promise<ManagedAccount> {
  const account = await access.findAccountById(userId);
  if (!account) throw new AppException(AuthEx.UserNotFound);
  assertCanManage(access.caller, account);
  return account;
}

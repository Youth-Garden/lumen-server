import type { AccountFilter } from '../ports/account.repository';

export class ListAccountsQuery {
  constructor(public readonly filter: AccountFilter) {}
}

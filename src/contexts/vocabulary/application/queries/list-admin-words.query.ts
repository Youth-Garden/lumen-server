import type { AdminWordPage } from '../ports/admin-word.repository';

export class ListAdminWordsQuery {
  constructor(public readonly page: AdminWordPage) {}
}

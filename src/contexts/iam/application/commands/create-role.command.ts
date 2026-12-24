import type { RoleContent } from '../../domain/access-rules';

export class CreateRoleCommand {
  constructor(
    public readonly callerId: string,
    public readonly content: RoleContent,
  ) {}
}

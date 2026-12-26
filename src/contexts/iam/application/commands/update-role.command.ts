import type { RoleContent } from '../../domain/access-rules';

export class UpdateRoleCommand {
  constructor(
    public readonly callerId: string,
    public readonly roleId: string,
    public readonly version: number,
    public readonly content: RoleContent,
  ) {}
}

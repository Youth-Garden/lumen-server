export class DeleteRoleCommand {
  constructor(
    public readonly callerId: string,
    public readonly roleId: string,
  ) {}
}

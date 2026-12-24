export class UnassignRoleCommand {
  constructor(
    public readonly callerId: string,
    public readonly userId: string,
    public readonly roleId: string,
  ) {}
}

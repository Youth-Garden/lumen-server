export class AssignRoleCommand {
  constructor(
    public readonly callerId: string,
    public readonly email: string,
    public readonly roleId: string,
  ) {}
}

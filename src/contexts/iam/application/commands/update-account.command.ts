export class UpdateAccountCommand {
  constructor(
    public readonly callerId: string,
    public readonly userId: string,
    public readonly fullName?: string,
    public readonly removeAvatar = false,
  ) {}
}

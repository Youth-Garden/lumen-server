export class UpdateProfileCommand {
  constructor(
    public readonly userId: string,
    public readonly fullName?: string,
    public readonly avatarUrl?: string | null,
    public readonly phone?: string | null,
  ) {}
}

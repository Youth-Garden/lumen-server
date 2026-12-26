export class GetMaterialQuery {
  constructor(
    public readonly userId: string,
    public readonly materialId: string,
  ) {}
}

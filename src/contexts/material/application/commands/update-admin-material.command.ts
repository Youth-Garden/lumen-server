import type { UpdateAdminMaterialInput } from '../ports/admin-material.repository';

export class UpdateAdminMaterialCommand {
  constructor(public readonly input: UpdateAdminMaterialInput) {}
}

import type { StaffFilter } from '../ports/role-query.repository';

export class ListStaffQuery {
  constructor(public readonly filter: StaffFilter) {}
}

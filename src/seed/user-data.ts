import { SystemRole } from '../contexts/iam/domain/enums/system-role.enum';

interface DemoUser {
  email: string;
  fullName: string;
  roleCode?: SystemRole;
}

export const userData: DemoUser[] = [
  {
    email: 'admin@lumen.com',
    fullName: 'Lumen Admin',
    roleCode: SystemRole.ADMIN,
  },
  {
    email: 'cs@lumen.test',
    fullName: 'Lumen Support',
    roleCode: SystemRole.CS,
  },
  {
    email: 'content@lumen.test',
    fullName: 'Lumen Content',
    roleCode: SystemRole.CONTENT,
  },
  {
    email: 'marketing@lumen.test',
    fullName: 'Lumen Marketing',
    roleCode: SystemRole.MARKETING,
  },
  {
    email: 'student@lumen.com',
    fullName: 'Student Test',
  },
  {
    email: 'teacher@lumen.com',
    fullName: 'Teacher Test',
  },
  {
    email: 'user@lumen.com',
    fullName: 'John Doe',
  },
  {
    email: 'alice.smith@lumen.com',
    fullName: 'Alice Smith',
  },
  {
    email: 'bob.jones@lumen.com',
    fullName: 'Bob Jones',
  },
  {
    email: 'charlie.brown@lumen.com',
    fullName: 'Charlie Brown',
  },
  {
    email: 'diana.prince@lumen.com',
    fullName: 'Diana Prince',
  },
  {
    email: 'evan.wright@lumen.com',
    fullName: 'Evan Wright',
  },
  {
    email: 'fiona.gallagher@lumen.com',
    fullName: 'Fiona Gallagher',
  },
];

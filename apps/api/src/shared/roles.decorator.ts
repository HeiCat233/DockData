import { SetMetadata } from '@nestjs/common';
import type { Role } from '@dock/contracts';

export const ROLES_KEY = 'roles';
export const Roles = (role: Role) => SetMetadata(ROLES_KEY, role);

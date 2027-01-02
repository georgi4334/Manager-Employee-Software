import { Injectable } from '@nestjs/common';
import { SystemPrismaService } from '../../infrastructure/prisma/system-prisma.service.js';

export interface FoundLink {
  id: string;
  tenantId: string;
  userId: string;
}

/**
 * Whose address it is, across workspaces: nobody is signed in, so there is no tenant yet. This is the only thing the
 * calendar link may use the system connection for (docs/adr/0054-calendar-link.md); everything after it runs through TenantDb.
 */
@Injectable()
export class LinkLookupService {
  constructor(private readonly system: SystemPrismaService) {}

  byHash(tokenHash: string): Promise<FoundLink | null> {
    return this.system.calendarLink.findUnique({
      where: { tokenHash },
      select: { id: true, tenantId: true, userId: true },
    });
  }
}

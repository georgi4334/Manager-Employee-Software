import { Injectable, type OnModuleInit } from '@nestjs/common';
import { todayIn, weekStartOf } from '@intime/contracts';
import { dateIn } from '../../infrastructure/prisma/db-values.js';
import { SweepRegistry } from '../notifications/sweep.js';

/** Deletes the changed days of past weeks: nobody can look back, so nothing is kept (ADR 0056). */
@Injectable()
export class TeamWeekSweep implements OnModuleInit {
  constructor(private readonly sweep: SweepRegistry) {}

  onModuleInit(): void {
    this.sweep.register({
      name: 'plannedDays',
      run: async (tx, workspace) => {
        const monday = weekStartOf(todayIn(await workspace.zone(), workspace.now));
        const { count } = await tx.plannedDay.deleteMany({
          where: { day: { lt: dateIn(monday) } },
        });
        return count;
      },
    });
  }
}

import { Injectable, type OnModuleInit } from '@nestjs/common';
import { SweepRegistry } from '../notifications/sweep.js';
import { deleteEndedSignIns } from './sign-in-cleanup.js';

/** Authentication's part of the hourly sweep: ended sign-ins and one-time links are deleted (ADR 0002). */
@Injectable()
export class AuthSweep implements OnModuleInit {
  constructor(private readonly sweep: SweepRegistry) {}

  onModuleInit(): void {
    this.sweep.register({
      name: 'signIns',
      run: (tx, workspace) => deleteEndedSignIns(tx, workspace.now),
    });
  }
}

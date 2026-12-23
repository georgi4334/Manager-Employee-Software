import { Module } from '@nestjs/common';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance.service.js';
import { AutoCheckoutSweep } from './auto-checkout.sweep.js';

@Module({ controllers: [AttendanceController], providers: [AttendanceService, AutoCheckoutSweep] })
export class AttendanceModule {}

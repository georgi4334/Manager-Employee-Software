import { Module } from '@nestjs/common';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance.service.js';
import { AttendanceSweep } from './attendance.sweep.js';

@Module({ controllers: [AttendanceController], providers: [AttendanceService, AttendanceSweep] })
export class AttendanceModule {}

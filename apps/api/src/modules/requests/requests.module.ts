import { Module } from '@nestjs/common';
import { RequestKindsService } from './request-kinds.service.js';
import { RequestsController } from './requests.controller.js';
import { RequestsLifecycle } from './requests.lifecycle.js';
import { RequestsService } from './requests.service.js';
import { RequestsSweep } from './requests.sweep.js';

@Module({
  controllers: [RequestsController],
  providers: [RequestsService, RequestKindsService, RequestsLifecycle, RequestsSweep],
  exports: [RequestKindsService],
})
export class RequestsModule {}

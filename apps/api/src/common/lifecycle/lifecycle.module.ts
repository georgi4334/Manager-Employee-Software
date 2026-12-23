import { Global, Module } from '@nestjs/common';
import { EmployeeLifecycle } from './employee-lifecycle.js';

@Global()
@Module({ providers: [EmployeeLifecycle], exports: [EmployeeLifecycle] })
export class LifecycleModule {}

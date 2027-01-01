import { Global, Module } from '@nestjs/common';
import { EmployeeLifecycle } from './employee-lifecycle.js';
import { WorkspaceLifecycle } from './workspace-lifecycle.js';

@Global()
@Module({
  providers: [EmployeeLifecycle, WorkspaceLifecycle],
  exports: [EmployeeLifecycle, WorkspaceLifecycle],
})
export class LifecycleModule {}

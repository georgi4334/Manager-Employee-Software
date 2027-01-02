import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  commentRequestSchema,
  taskActivityQuerySchema,
  type CommentRequest,
  type TaskActivityList,
  type TaskActivityQuery,
  type TaskComment,
  type TaskPeople,
} from '@intime/contracts';
import { z } from 'zod';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import { CurrentAuth, RequirePermission } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { TaskActivityService } from './task-activity.service.js';

const id = new ZodValidationPipe(z.uuid());

/** Comments and moves of a task (docs/adr/0053-comments-on-tasks.md): whoever sees the task reads and writes them. */
@ApiTags('tasks')
@Controller('tasks/:id')
@RequirePermission('task.view')
export class TaskActivityController {
  constructor(private readonly activity: TaskActivityService) {}

  @Get('activity')
  @ApiOperation({ summary: 'Comments and status changes of a task, newest first' })
  list(
    @CurrentAuth() actor: RequestAuth,
    @Param('id', id) taskId: string,
    @Query(new ZodValidationPipe(taskActivityQuerySchema)) query: TaskActivityQuery,
  ): Promise<TaskActivityList> {
    return this.activity.list(actor, taskId, query);
  }

  @Get('people')
  @ApiOperation({ summary: 'Who can be mentioned in a comment on this task' })
  people(@CurrentAuth() actor: RequestAuth, @Param('id', id) taskId: string): Promise<TaskPeople> {
    return this.activity.people(actor, taskId);
  }

  @Post('comments')
  @ApiOperation({ summary: 'Comment on a task; needs an employee record' })
  create(
    @CurrentAuth() actor: RequestAuth,
    @Param('id', id) taskId: string,
    @Body(new ZodValidationPipe(commentRequestSchema)) body: CommentRequest,
  ): Promise<TaskComment> {
    return this.activity.create(actor, taskId, body);
  }

  @Patch('comments/:commentId')
  @ApiOperation({ summary: 'Change your own comment' })
  update(
    @CurrentAuth() actor: RequestAuth,
    @Param('id', id) taskId: string,
    @Param('commentId', id) commentId: string,
    @Body(new ZodValidationPipe(commentRequestSchema)) body: CommentRequest,
  ): Promise<TaskComment> {
    return this.activity.update(actor, taskId, commentId, body);
  }

  @Delete('comments/:commentId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete your own comment; the project lead, HR and Admin any' })
  remove(
    @CurrentAuth() actor: RequestAuth,
    @Param('id', id) taskId: string,
    @Param('commentId', id) commentId: string,
  ): Promise<void> {
    return this.activity.remove(actor, taskId, commentId);
  }
}

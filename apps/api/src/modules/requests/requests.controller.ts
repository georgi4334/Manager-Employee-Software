import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createRequestKindSchema,
  createRequestSchema,
  decideRequestSchema,
  requestQuerySchema,
  updateRequestKindSchema,
  type CreateRequest,
  type CreateRequestKindBody,
  type DecideRequestBody,
  type RequestItem,
  type RequestKind,
  type RequestKindList,
  type RequestList,
  type RequestOptionList,
  type RequestQuery,
  type UpdateRequestKindBody,
} from '@intime/contracts';
import { z } from 'zod';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import { Authenticated, CurrentAuth, RequirePermission } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { RequestKindsService } from './request-kinds.service.js';
import { RequestsService } from './requests.service.js';

const id = new ZodValidationPipe(z.uuid());

// Whoever a request was sent to takes care of it without a permission (ADR 0055), so the service decides there.
@ApiTags('requests')
@Controller('requests')
export class RequestsController {
  constructor(
    private readonly requests: RequestsService,
    private readonly kinds: RequestKindsService,
  ) {}

  @Get()
  @Authenticated()
  @ApiOperation({ summary: 'Requests you sent, or that you take care of' })
  list(
    @CurrentAuth() actor: RequestAuth,
    @Query(new ZodValidationPipe(requestQuerySchema)) query: RequestQuery,
  ): Promise<RequestList> {
    return this.requests.list(actor, query);
  }

  @Get('options')
  @RequirePermission('request.create')
  @ApiOperation({ summary: 'What you can ask for, and who takes care of it' })
  options(@CurrentAuth() actor: RequestAuth): Promise<RequestOptionList> {
    return this.requests.options(actor);
  }

  @Get('kinds')
  @RequirePermission('request.manage_kinds')
  @ApiOperation({ summary: 'All kinds of requests, also those that are off' })
  listKinds(): Promise<RequestKindList> {
    return this.kinds.list();
  }

  @Post('kinds')
  @RequirePermission('request.manage_kinds')
  @ApiOperation({ summary: 'Add a kind' })
  createKind(
    @CurrentAuth() actor: RequestAuth,
    @Body(new ZodValidationPipe(createRequestKindSchema)) body: CreateRequestKindBody,
  ): Promise<RequestKind> {
    return this.kinds.create(actor, body);
  }

  @Put('kinds/:id')
  @RequirePermission('request.manage_kinds')
  @ApiOperation({ summary: 'Rename a kind, switch it on or off, or change who takes care of it' })
  updateKind(
    @CurrentAuth() actor: RequestAuth,
    @Param('id', id) kindId: string,
    @Body(new ZodValidationPipe(updateRequestKindSchema)) body: UpdateRequestKindBody,
  ): Promise<RequestKind> {
    return this.kinds.update(actor, kindId, body);
  }

  @Post()
  @RequirePermission('request.create')
  @ApiOperation({ summary: 'Send a request' })
  create(
    @CurrentAuth() actor: RequestAuth,
    @Body(new ZodValidationPipe(createRequestSchema)) body: CreateRequest,
  ): Promise<RequestItem> {
    return this.requests.create(actor, body);
  }

  @Post(':id/withdraw')
  @Authenticated()
  @HttpCode(200)
  @ApiOperation({ summary: 'Take your request back before it is decided' })
  withdraw(
    @CurrentAuth() actor: RequestAuth,
    @Param('id', id) requestId: string,
  ): Promise<RequestItem> {
    return this.requests.withdraw(actor, requestId);
  }

  @Post(':id/decide')
  @Authenticated()
  @HttpCode(200)
  @ApiOperation({ summary: 'Approve or decline a request you take care of' })
  decide(
    @CurrentAuth() actor: RequestAuth,
    @Param('id', id) requestId: string,
    @Body(new ZodValidationPipe(decideRequestSchema)) body: DecideRequestBody,
  ): Promise<RequestItem> {
    return this.requests.decide(actor, requestId, body);
  }

  @Post(':id/done')
  @Authenticated()
  @HttpCode(200)
  @ApiOperation({ summary: 'Mark an approved request you take care of as done' })
  finish(
    @CurrentAuth() actor: RequestAuth,
    @Param('id', id) requestId: string,
  ): Promise<RequestItem> {
    return this.requests.finish(actor, requestId);
  }
}

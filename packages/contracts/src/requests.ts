import { z } from 'zod';

/** Simple requests: equipment, access, certificates (docs/adr/0055-simple-requests.md). */

export const REQUEST_STATUSES = ['waiting', 'approved', 'done', 'declined', 'withdrawn'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
/** Somebody still has to do something. */
export const OPEN_REQUEST_STATUSES = [
  'waiting',
  'approved',
] as const satisfies readonly RequestStatus[];
export const isOpenRequest = (status: RequestStatus): boolean =>
  (OPEN_REQUEST_STATUSES as readonly RequestStatus[]).includes(status);

/** Who takes care of a kind: the person's manager, the HR group, or one named person. */
export const REQUEST_HANDLERS = ['manager', 'hr', 'person'] as const;
export type RequestHandler = (typeof REQUEST_HANDLERS)[number];

/** The kinds every workspace starts with. They have no name: the web app translates the key. */
export const BUILT_IN_REQUEST_KINDS = {
  equipment: { handler: 'manager' },
  access: { handler: 'manager' },
  certificate: { handler: 'hr' },
} as const satisfies Record<string, { handler: RequestHandler }>;
export type RequestKindKey = keyof typeof BUILT_IN_REQUEST_KINDS;
export const REQUEST_KIND_KEYS = Object.keys(BUILT_IN_REQUEST_KINDS) as RequestKindKey[];

export const MAX_REQUEST_TEXT = 500;
export const MAX_REQUEST_KIND_NAME = 60;
export const MAX_REQUEST_KINDS = 30;
/** A finished request is deleted this long after it was finished. */
export const REQUEST_KEEP_MONTHS = 12;

/** Requests finished before this moment are deleted. The day stays inside the month: 12 months before 29 February is 28 February. */
export function requestKeepLimit(now: Date): Date {
  const limit = new Date(now);
  limit.setUTCDate(1);
  limit.setUTCMonth(limit.getUTCMonth() - REQUEST_KEEP_MONTHS);
  const days = new Date(Date.UTC(limit.getUTCFullYear(), limit.getUTCMonth() + 1, 0)).getUTCDate();
  limit.setUTCDate(Math.min(now.getUTCDate(), days));
  return limit;
}

// ----- requests --------------------------------------------------------------------------------

const text = z.string().trim().max(MAX_REQUEST_TEXT, { error: 'tooLong' });

export const createRequestSchema = z
  .object({ kindId: z.uuid(), body: text.min(1, { error: 'required' }) })
  .strict();
export type CreateRequest = z.infer<typeof createRequestSchema>;

/** Declining needs an answer, approving may have one. An empty answer is none. */
export const decideRequestSchema = z
  .object({
    decision: z.enum(['approved', 'declined']),
    answer: text.nullish().transform((value) => value || null),
  })
  .strict()
  .refine((value) => value.decision === 'approved' || value.answer !== null, {
    path: ['answer'],
    error: 'required',
  });
export type DecideRequest = z.input<typeof decideRequestSchema>;
export type DecideRequestBody = z.output<typeof decideRequestSchema>;

export const REQUEST_BOXES = ['mine', 'handle'] as const;
export type RequestBox = (typeof REQUEST_BOXES)[number];

export const requestQuerySchema = z.object({
  box: z.enum(REQUEST_BOXES).default('mine'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type RequestQuery = z.infer<typeof requestQuerySchema>;

const kindHandler = {
  handler: z.enum(REQUEST_HANDLERS),
  handlerEmployeeId: z
    .uuid()
    .nullish()
    .transform((value) => value ?? null),
};
/** A named person is there exactly when the kind goes to one. */
const handlerMatches = (value: { handler: RequestHandler; handlerEmployeeId: string | null }) =>
  (value.handler === 'person') === (value.handlerEmployeeId !== null);
const handlerError = { path: ['handlerEmployeeId'], error: 'required' };
const kindName = z.string().trim().max(MAX_REQUEST_KIND_NAME, { error: 'tooLong' });

export const createRequestKindSchema = z
  .object({ name: kindName.min(1, { error: 'required' }), ...kindHandler })
  .strict()
  .refine(handlerMatches, handlerError);
export type CreateRequestKind = z.input<typeof createRequestKindSchema>;
export type CreateRequestKindBody = z.output<typeof createRequestKindSchema>;

/** The whole kind. An empty name gives a built-in kind its translated name back. */
export const updateRequestKindSchema = z
  .object({
    name: kindName.nullable().transform((value) => value || null),
    isActive: z.boolean(),
    ...kindHandler,
  })
  .strict()
  .refine(handlerMatches, handlerError);
export type UpdateRequestKind = z.input<typeof updateRequestKindSchema>;
export type UpdateRequestKindBody = z.output<typeof updateRequestKindSchema>;

// ----- responses -------------------------------------------------------------------------------

const person = z.object({ id: z.uuid(), firstName: z.string(), lastName: z.string() });

const kindLabel = {
  id: z.uuid(),
  key: z.enum(['equipment', 'access', 'certificate']).nullable(),
  /** Null = the translated name of the key. */
  name: z.string().nullable(),
};
export const requestKindLabelSchema = z.object(kindLabel);
export type RequestKindLabel = z.infer<typeof requestKindLabelSchema>;

export const requestKindSchema = z.object({
  ...kindLabel,
  handler: z.enum(REQUEST_HANDLERS),
  handlerEmployee: person.nullable(),
  isActive: z.boolean(),
});
export type RequestKind = z.infer<typeof requestKindSchema>;
export const requestKindListSchema = z.object({ items: z.array(requestKindSchema) });
export type RequestKindList = z.infer<typeof requestKindListSchema>;

/** What the caller can ask for, and who would take care of it; null = HR. */
export const requestOptionSchema = z.object({ ...kindLabel, goesTo: person.nullable() });
export type RequestOption = z.infer<typeof requestOptionSchema>;
export const requestOptionListSchema = z.object({ items: z.array(requestOptionSchema) });
export type RequestOptionList = z.infer<typeof requestOptionListSchema>;

export const requestItemSchema = z.object({
  id: z.uuid(),
  kind: requestKindLabelSchema,
  employee: person,
  body: z.string(),
  status: z.enum(REQUEST_STATUSES),
  /** Null = HR. */
  handler: person.nullable(),
  answer: z.string().nullable(),
  decidedBy: person.nullable(),
  decidedAt: z.string().nullable(),
  closedAt: z.string().nullable(),
  createdAt: z.string(),
  canWithdraw: z.boolean(),
  canDecide: z.boolean(),
  canFinish: z.boolean(),
});
export type RequestItem = z.infer<typeof requestItemSchema>;

export const requestListSchema = z.object({
  items: z.array(requestItemSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
});
export type RequestList = z.infer<typeof requestListSchema>;

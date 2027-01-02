import {
  MAX_REQUEST_KIND_NAME,
  MAX_REQUEST_TEXT,
  REQUEST_HANDLERS,
  type CreateRequest,
  type CreateRequestKind,
  type RequestKind,
  type UpdateRequestKind,
} from '@intime/contracts';
import { z } from 'zod';

/** Messages are keys of `errors:validation`; rules mirror @intime/contracts (see forms.test.ts). */
const text = z
  .string()
  .trim()
  .min(1, { error: 'required' })
  .max(MAX_REQUEST_TEXT, { error: 'tooLong' });

export const requestFormSchema = z.object({
  kindId: z.string().min(1, { error: 'required' }),
  body: text,
});
export type RequestFormValues = z.input<typeof requestFormSchema>;
export const toCreateRequest = (v: RequestFormValues): CreateRequest => ({
  kindId: v.kindId,
  body: v.body.trim(),
});

/** Declining needs an answer, approving may have one. */
export const answerFormSchema = (decision: 'approved' | 'declined') =>
  z.object({
    answer:
      decision === 'declined'
        ? text
        : z.string().trim().max(MAX_REQUEST_TEXT, { error: 'tooLong' }),
  });
export type AnswerFormValues = z.input<ReturnType<typeof answerFormSchema>>;

/** A built-in kind may go without a name: then it has its translated one. */
export const kindFormSchema = (nameRequired: boolean) =>
  z
    .object({
      name: z.string().trim().max(MAX_REQUEST_KIND_NAME, { error: 'tooLong' }),
      handler: z.enum(REQUEST_HANDLERS),
      handlerEmployeeId: z.string(),
    })
    .superRefine((v, ctx) => {
      if (nameRequired && v.name === '')
        ctx.addIssue({ code: 'custom', path: ['name'], message: 'required' });
      if (v.handler === 'person' && v.handlerEmployeeId === '')
        ctx.addIssue({ code: 'custom', path: ['handlerEmployeeId'], message: 'required' });
    });
export type KindFormValues = z.input<ReturnType<typeof kindFormSchema>>;

export const kindValues = (kind?: RequestKind): KindFormValues => ({
  name: kind?.name ?? '',
  handler: kind?.handler ?? 'manager',
  handlerEmployeeId: kind?.handlerEmployee?.id ?? '',
});

/** The person is sent only when the kind goes to one. */
export const toCreateKind = (v: KindFormValues): CreateRequestKind => ({
  name: v.name.trim(),
  handler: v.handler,
  handlerEmployeeId: v.handler === 'person' ? v.handlerEmployeeId : null,
});
export const toUpdateKind = (v: KindFormValues, isActive: boolean): UpdateRequestKind => ({
  ...toCreateKind(v),
  name: v.name.trim() || null,
  isActive,
});

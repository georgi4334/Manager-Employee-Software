import { z } from 'zod';

export const PRIVACY_EXPORT_VERSION = 1;

const dateTime = z.string();
const date = z.string();

/** Everything the system holds about one person, in a form they can read and move elsewhere (GDPR Art. 15/20). */
export const personalDataExportSchema = z.object({
  schemaVersion: z.literal(PRIVACY_EXPORT_VERSION),
  generatedAt: dateTime,
  account: z
    .object({
      email: z.string(),
      status: z.string(),
      locale: z.string().nullable(),
      timezone: z.string().nullable(),
      emailVerifiedAt: dateTime.nullable(),
      lastLoginAt: dateTime.nullable(),
      createdAt: dateTime,
      roles: z.array(z.string()),
    })
    .nullable(),
  /** null for an account without an employee record (e.g. a first administrator). */
  employee: z
    .object({
      firstName: z.string(),
      lastName: z.string(),
      employeeNo: z.string().nullable(),
      jobTitle: z.string().nullable(),
      location: z.string().nullable(),
      employmentType: z.string(),
      seniority: z.string().nullable(),
      hireDate: date.nullable(),
      terminationDate: date.nullable(),
      birthDate: date.nullable(),
      phone: z.string().nullable(),
      country: z.string().nullable(),
      status: z.string(),
      department: z.string().nullable(),
      manager: z.string().nullable(),
      teams: z.array(z.string()),
      /** Kept out of the automatic retention erasure by HR (ADR 0027). */
      retentionHold: z.boolean(),
    })
    .nullable(),
  leave: z.object({
    requests: z.array(
      z.object({
        type: z.string(),
        startDate: date,
        endDate: date,
        halfDayStart: z.boolean(),
        halfDayEnd: z.boolean(),
        days: z.number(),
        status: z.string(),
        reason: z.string().nullable(),
        decisionComments: z.array(z.string()),
        createdAt: dateTime,
      }),
    ),
    balances: z.array(
      z.object({
        type: z.string(),
        year: z.number().int(),
        entitled: z.number(),
        carriedOver: z.number(),
        adjustment: z.number(),
      }),
    ),
  }),
  /** Projects they are staffed on or lead (names and codes, role, planned allocation and period). */
  projects: z.object({
    assignments: z.array(
      z.object({
        project: z.string(),
        code: z.string(),
        role: z.string().nullable(),
        allocationPct: z.number().int(),
        fromDate: date,
        toDate: date.nullable(),
      }),
    ),
    led: z.array(z.string()),
  }),
  /** Tasks assigned to them (reference, title, status, estimate, due date). */
  tasks: z.array(
    z.object({
      key: z.string(),
      title: z.string(),
      status: z.string(),
      estimateHours: z.number().nullable(),
      dueDate: date.nullable(),
    }),
  ),
  /** The calendars that show their InTime calendar; never the address (ADR 0054). */
  calendarLinks: z.array(
    z.object({
      kind: z.string(),
      parts: z.array(z.string()),
      createdAt: dateTime,
      lastReadAt: dateTime.nullable(),
    }),
  ),
  /** What they wrote on tasks, with the names of the people they mention, and the moves they made (ADR 0053). */
  taskActivity: z.object({
    comments: z.array(
      z.object({ task: z.string(), text: z.string(), at: dateTime, editedAt: dateTime.nullable() }),
    ),
    moves: z.array(z.object({ task: z.string(), from: z.string(), to: z.string(), at: dateTime })),
  }),
  /** Their personal goals with key results, and the check-ins they wrote (ADR 0019). */
  goals: z.object({
    personal: z.array(
      z.object({
        title: z.string(),
        description: z.string().nullable(),
        status: z.string(),
        dueDate: date.nullable(),
        progressPct: z.number().int(),
        keyResults: z.array(
          z.object({
            title: z.string(),
            unit: z.string().nullable(),
            startValue: z.number(),
            targetValue: z.number(),
            currentValue: z.number(),
          }),
        ),
      }),
    ),
    checkIns: z.array(
      z.object({
        goal: z.string(),
        progressPct: z.number().int(),
        comment: z.string().nullable(),
        createdAt: dateTime,
      }),
    ),
  }),
  /** Their performance reviews: their own self-review, and the manager part only once released (ADR 0023). */
  reviews: z.array(
    z.object({
      cycle: z.string(),
      periodStart: date,
      periodEnd: date,
      self: z
        .object({
          summary: z.string().nullable(),
          submittedAt: dateTime.nullable(),
          ratings: z.array(
            z.object({
              competency: z.string(),
              score: z.number().int(),
              comment: z.string().nullable(),
            }),
          ),
        })
        .nullable(),
      released: z
        .object({
          summary: z.string().nullable(),
          finalRating: z.number().int().nullable(),
          ratings: z.array(
            z.object({
              competency: z.string(),
              score: z.number().int(),
              comment: z.string().nullable(),
            }),
          ),
        })
        .nullable(),
    }),
  ),
  /** Their pay records: basis, amount in minor units and currency from a date on (ADR 0030). */
  compensation: z.array(
    z.object({
      validFrom: date,
      basis: z.string(),
      amountMinor: z.number().int(),
      currency: z.string(),
    }),
  ),
  /** Their working hours: weekly minutes per weekday, Monday first, from a date on (ADR 0026). */
  workSchedules: z.array(z.object({ validFrom: date, minutes: z.array(z.number().int()) })),
  /** Where they plan to work: the usual week, Monday first, and the changed days (ADR 0056). */
  workPlaces: z.object({
    usualWeek: z.array(z.string()).nullable(),
    changedDays: z.array(z.object({ date, place: z.string() })),
  }),
  /** The AI assistant: consent, the stored key's provider (never the key) and their conversations (ADR 0025). */
  ai: z.object({
    consentAt: dateTime.nullable(),
    sharePeopleData: z.boolean(),
    keys: z.array(z.object({ provider: z.string(), model: z.string(), last4: z.string() })),
    conversations: z.array(
      z.object({
        title: z.string(),
        createdAt: dateTime,
        messages: z.array(z.object({ role: z.string(), content: z.string(), createdAt: dateTime })),
      }),
    ),
  }),
  /** Their skill ratings (ADR 0022). */
  skills: z.array(
    z.object({
      category: z.string(),
      skill: z.string(),
      level: z.number().int(),
      selfAssessed: z.boolean(),
      assessedAt: dateTime,
    }),
  ),
  /** Feedback they gave and received, with the other person's name (ADR 0021). */
  feedback: z.object({
    given: z.array(
      z.object({
        to: z.string(),
        kind: z.string(),
        visibility: z.string(),
        body: z.string(),
        createdAt: dateTime,
      }),
    ),
    received: z.array(
      z.object({
        from: z.string(),
        kind: z.string(),
        visibility: z.string(),
        body: z.string(),
        createdAt: dateTime,
      }),
    ),
  }),
  /** Their 1:1 meetings: agenda, shared notes, their own private notes and action items (ADR 0020). */
  oneOnOnes: z.array(
    z.object({
      scheduledAt: dateTime,
      status: z.string(),
      role: z.enum(['manager', 'employee']),
      /** Every so many weeks; null for a single meeting (ADR 0052). */
      repeatWeeks: z.number().int().nullable(),
      agenda: z.string().nullable(),
      sharedNotes: z.string().nullable(),
      privateNotes: z.string().nullable(),
      actionItems: z.array(
        z.object({ title: z.string(), dueDate: date.nullable(), done: z.boolean() }),
      ),
    }),
  ),
  /** Onboarding and offboarding checklists about them, and items given to them on others' (ADR 0040). */
  checklists: z.object({
    about: z.array(
      z.object({
        kind: z.string(),
        name: z.string(),
        anchorDate: date,
        status: z.string(),
        items: z.array(z.object({ title: z.string(), dueDate: date, done: z.boolean() })),
      }),
    ),
    assigned: z.array(z.object({ title: z.string(), dueDate: date, done: z.boolean() })),
  }),
  /** What they asked for, and the answers they wrote to others, not to whom (ADR 0055). */
  requests: z.object({
    sent: z.array(
      z.object({
        /** The name, or the key of a built-in kind. */
        kind: z.string(),
        body: z.string(),
        status: z.string(),
        answer: z.string().nullable(),
        createdAt: dateTime,
        closedAt: dateTime.nullable(),
      }),
    ),
    answered: z.array(z.object({ answer: z.string(), decidedAt: dateTime })),
  }),
  /** Logged time and weekly timesheets (ADR 0015). */
  time: z.object({
    entries: z.array(
      z.object({
        workDate: date,
        minutes: z.number().int().nullable(),
        project: z.string(),
        task: z.string().nullable(),
        isBillable: z.boolean(),
        note: z.string().nullable(),
        source: z.string(),
      }),
    ),
    timesheets: z.array(z.object({ weekStart: date, status: z.string() })),
  }),
  attendance: z.array(
    z.object({
      date,
      checkInAt: dateTime,
      checkOutAt: dateTime.nullable(),
      mode: z.string(),
      note: z.string().nullable(),
      source: z.string(),
      /** Set when the record was to check out by itself (ADR 0009). */
      autoCheckoutAt: dateTime.nullable(),
    }),
  ),
  calendarEvents: z.array(
    z.object({
      scope: z.string(),
      title: z.string(),
      description: z.string().nullable(),
      location: z.string().nullable(),
      allDay: z.boolean(),
      startDate: date,
      endDate: date,
      startsAt: dateTime.nullable(),
      endsAt: dateTime.nullable(),
      /** "weekly", "daily" … or null for a one-off event (ADR 0028). */
      repeats: z.string().nullable(),
      /** The guests of the event and their answers. */
      guests: z.array(z.object({ name: z.string(), response: z.string() })),
    }),
  ),
  /** Events of other people they were invited to, with their own answer (ADR 0028). */
  calendarInvitations: z.array(
    z.object({
      title: z.string(),
      organizer: z.string(),
      startDate: date,
      response: z.string(),
    }),
  ),
  notifications: z.array(
    z.object({
      type: z.string(),
      createdAt: dateTime,
      readAt: dateTime.nullable(),
    }),
  ),
  notificationPreferences: z.array(
    z.object({ type: z.string(), channel: z.string(), enabled: z.boolean() }),
  ),
  /** What this person did that was recorded in the audit log (action, entity, time). */
  auditEntries: z.array(z.object({ action: z.string(), entity: z.string(), at: dateTime })),
});
export type PersonalDataExport = z.infer<typeof personalDataExportSchema>;

/** Erasure is irreversible, so the request must say so explicitly. */
export const eraseEmployeeRequestSchema = z.object({ confirm: z.literal(true) }).strict();
export type EraseEmployeeRequest = z.infer<typeof eraseEmployeeRequestSchema>;

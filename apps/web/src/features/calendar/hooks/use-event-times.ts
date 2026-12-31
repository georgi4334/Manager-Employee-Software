import { addDays, daysBetween } from '@intime/contracts';
import { useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { endAfter, eventLength, type EventFormValues } from '../utils/forms';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Dates and times of the event form: moving the start moves the end along, so the event keeps its length. */
export function useEventTimes(
  form: UseFormReturn<EventFormValues>,
  set: (values: Partial<EventFormValues>) => void,
  /** How long the form made a new event, in minutes. */
  given?: number,
) {
  const [otherDay, setOtherDay] = useState(false);
  // The last complete start, so that moving it moves the end along. `length` is what the form gave
  // the event, unknown once the person sets the end.
  const [start, setStart] = useState<{ date: string; time: string; length?: number }>(() => ({
    date: form.getValues('startDate'),
    time: form.getValues('startTime'),
    length: given,
  }));

  const onStartDate = () => {
    const date = form.getValues('startDate');
    const end = form.getValues('endDate');
    if (!DATE.test(date)) return;
    if (DATE.test(end)) {
      set({ endDate: addDays(date, Math.max(0, daysBetween(start.date, end))) });
    }
    setStart({ ...start, date });
  };
  const onStartTime = () => {
    const time = form.getValues('startTime');
    if (!time) return;
    if (form.getValues('startDate') !== form.getValues('endDate')) {
      setStart({ ...start, time });
      return;
    }
    const length = eventLength(start.time, form.getValues('endTime'), start.length);
    set({ endTime: endAfter(time, length) });
    setStart({ ...start, time, length });
  };
  const onAllDay = () => {
    // An event that was a whole day has no times yet.
    if (form.getValues('allDay') || form.getValues('startTime')) return;
    set({ startTime: '09:00', endTime: '10:00' });
    setStart({ ...start, time: '09:00' });
  };

  return {
    /** The person asked for an end on another day. */
    otherDay,
    openOtherDay: () => setOtherDay(true),
    onStartDate,
    onStartTime,
    onAllDay,
    onEndTime: () => setStart({ ...start, length: undefined }),
    setLength: (minutes: number) => {
      set({ endTime: endAfter(form.getValues('startTime'), minutes) });
      setStart({ ...start, length: minutes });
    },
    /** Takes over a time that was found for everybody. */
    takeSlot: (slot: { date: string; startTime: string; endTime: string }) => {
      set({
        allDay: false,
        startDate: slot.date,
        endDate: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
      });
      setStart({ date: slot.date, time: slot.startTime });
      setOtherDay(false);
    },
  };
}

export type EventTimes = ReturnType<typeof useEventTimes>;

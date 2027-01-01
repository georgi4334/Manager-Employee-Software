import type { AttendanceStatus } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  reloadReminderState,
  REMINDER_STORAGE_KEY,
} from '@/features/attendance/stores/reminder-store';
import { openRecord, serve, status } from '@/testing/attendance-fixtures';
import { uuid } from '@/testing/person-fixtures';
import { API, errorResponse, server } from '@/testing/server';
import { renderApp } from '@/testing/utils';

describe('the clock', () => {
  describe('the reminder when the 8 hours are done', () => {
    const at08 = () =>
      status({
        today: '2026-10-20',
        open: openRecord({ startTime: '08:00', checkInAt: '2026-10-20T06:00:00.000Z' }),
        records: [openRecord({ startTime: '08:00', checkInAt: '2026-10-20T06:00:00.000Z' })],
        minutes: 0,
      });
    const stored = () => window.localStorage.getItem(REMINDER_STORAGE_KEY);
    /** The Today card has one button; the reminder and the auto check-out are set in its dialog. */
    const openEndOfDay = async () => {
      await userEvent
        .setup()
        .click(await screen.findByRole('button', { name: /Reminder and check-out/ }));
      return screen.getByRole('dialog', { name: 'End of the day' });
    };

    describe('on the Today card', () => {
      beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-10-20T09:00:00.000Z'));
      });
      afterEach(() => vi.useRealTimers());

      it('offers the time the day reaches 8 hours, sets it in this browser and cancels it', async () => {
        serve({ status: at08() });
        await renderApp('/attendance');
        await openEndOfDay();
        const user = userEvent.setup();
        await user.click(await screen.findByRole('button', { name: 'Remind me at 16:00' }));
        expect(screen.getByText('Reminder set for 16:00')).toBeInTheDocument();
        // no notification support in the test browser: the message comes inside InTime
        expect(screen.getByText(/InTime shows a message/)).toBeInTheDocument();
        expect(JSON.parse(stored()!)).toEqual({
          recordId: uuid(109),
          at: '2026-10-20T14:00:00.000Z',
          time: '16:00',
          lead: 0,
        });
        await user.click(screen.getByRole('button', { name: 'Cancel reminder' }));
        expect(stored()).toBeNull();
        expect(screen.getByRole('button', { name: 'Remind me at 16:00' })).toBeInTheDocument();
      });

      it('keeps an open dialog when the 8 hours are reached, and says so', async () => {
        vi.setSystemTime(new Date('2026-10-20T13:59:59.700Z'));
        serve({ status: at08() });
        await renderApp('/attendance');
        const dialog = await openEndOfDay();
        expect(within(dialog).getByText('Your 8 hours are done at 16:00.')).toBeInTheDocument();
        vi.setSystemTime(new Date('2026-10-20T14:00:00.000Z'));
        expect(await within(dialog).findByText('Your 8 hours are done')).toBeInTheDocument();
        expect(
          within(dialog).queryByRole('button', { name: /^Remind me/ }),
        ).not.toBeInTheDocument();
        await userEvent.setup().click(within(dialog).getByRole('button', { name: 'Done' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(
          screen.queryByRole('button', { name: /Reminder and check-out/ }),
        ).not.toBeInTheDocument();
      });

      it('keeps the settings behind one button that says what is set', async () => {
        serve({
          status: { ...at08(), autoCheckout: { at: '2026-10-20T14:00:00.000Z', time: '16:00' } },
        });
        await renderApp('/attendance');
        const button = await screen.findByRole('button', { name: /Reminder and check-out/ });
        expect(button).toHaveTextContent('Checks out at 16:00');
        expect(screen.queryByLabelText('Remind me')).not.toBeInTheDocument();
        const dialog = await openEndOfDay();
        expect(dialog).toHaveTextContent('Your 8 hours are done at 16:00.');
        const user = userEvent.setup();
        await user.click(within(dialog).getByRole('button', { name: 'Remind me at 16:00' }));
        await user.click(within(dialog).getByRole('button', { name: 'Done' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(screen.getByRole('button', { name: /Reminder and check-out/ })).toHaveTextContent(
          'Reminder at 16:00 · Checks out at 16:00',
        );
      });

      it('reminds 10 minutes or a custom number of minutes before, and keeps the choice', async () => {
        serve({ status: at08() });
        await renderApp('/attendance');
        await openEndOfDay();
        const user = userEvent.setup();
        const when = await screen.findByLabelText('Remind me');
        await user.selectOptions(when, '10 minutes before');
        await user.click(screen.getByRole('button', { name: 'Remind me at 15:50' }));
        expect(screen.getByText('Reminder set for 15:50')).toBeInTheDocument();
        expect(screen.getByText(/10 minutes before your 8 hours end at 16:00/)).toBeInTheDocument();
        expect(JSON.parse(stored()!)).toMatchObject({ at: '2026-10-20T13:50:00.000Z', lead: 10 });
        await user.click(screen.getByRole('button', { name: 'Cancel reminder' }));
        // the last choice stays
        expect(screen.getByLabelText('Remind me')).toHaveValue('10');

        await user.selectOptions(screen.getByLabelText('Remind me'), 'Custom…');
        const minutes = screen.getByLabelText('Minutes before');
        await user.clear(minutes);
        await user.type(minutes, '45');
        await user.click(screen.getByRole('button', { name: 'Remind me at 15:15' }));
        expect(JSON.parse(stored()!)).toMatchObject({ at: '2026-10-20T13:15:00.000Z', lead: 45 });
      });

      it('refuses a custom lead out of range or one whose time has passed', async () => {
        vi.setSystemTime(new Date('2026-10-20T13:40:00.000Z')); // 15:40 on the workspace clock
        serve({ status: at08() });
        await renderApp('/attendance');
        await openEndOfDay();
        const user = userEvent.setup();
        await user.selectOptions(await screen.findByLabelText('Remind me'), 'Custom…');
        const minutes = screen.getByLabelText('Minutes before');
        await user.clear(minutes);
        await user.type(minutes, '500');
        expect(screen.getByText('Enter 1 to 240 minutes.')).toBeInTheDocument();
        await user.clear(minutes);
        await user.type(minutes, '30');
        expect(screen.getByRole('button', { name: 'Remind me at 15:30' })).toBeDisabled();
        expect(screen.getByText(/That time has passed already/)).toBeInTheDocument();
        await user.selectOptions(screen.getByLabelText('Remind me'), '10 minutes before');
        expect(screen.getByRole('button', { name: 'Remind me at 15:50' })).toBeEnabled();
      });

      it('turns the auto check-out on at the 8-hour moment and shows that it is on', async () => {
        serve({ status: at08() });
        const sent: unknown[] = [];
        let on = false;
        const current = (): AttendanceStatus => ({
          ...at08(),
          autoCheckout: on ? { at: '2026-10-20T14:00:00.000Z', time: '16:00' } : null,
        });
        server.use(
          http.get(`${API}/attendance/status`, () => HttpResponse.json(current())),
          http.put(`${API}/attendance/auto-checkout`, async ({ request: r }) => {
            const body = (await r.json()) as { enabled: boolean };
            sent.push(body);
            on = body.enabled;
            return HttpResponse.json(current());
          }),
        );
        await renderApp('/attendance');
        await openEndOfDay();
        const user = userEvent.setup();
        const toggle = await screen.findByRole('switch', {
          name: /Check out automatically at 16:00/,
        });
        expect(toggle).not.toBeChecked();
        await user.click(toggle);
        expect(sent).toEqual([{ enabled: true }]);
        const onNow = await screen.findByRole('switch', { checked: true });
        expect(onNow).toHaveAccessibleDescription(/ends at 16:00 by itself/);
        await user.click(onNow);
        expect(sent).toEqual([{ enabled: true }, { enabled: false }]);
        expect(await screen.findByRole('switch', { checked: false })).toBeInTheDocument();
      });

      it('explains a refused auto check-out', async () => {
        serve({ status: at08() });
        server.use(
          http.put(`${API}/attendance/auto-checkout`, () =>
            errorResponse('CONFLICT', 409, { params: { field: 'open' } }),
          ),
        );
        await renderApp('/attendance');
        await openEndOfDay();
        await userEvent
          .setup()
          .click(await screen.findByRole('switch', { name: /Check out automatically/ }));
        expect(await screen.findByRole('alert')).toBeInTheDocument();
      });

      it('stops counting at the auto check-out moment', async () => {
        vi.setSystemTime(new Date('2026-10-20T15:30:00.000Z'));
        serve({
          status: { ...at08(), autoCheckout: { at: '2026-10-20T14:00:00.000Z', time: '16:00' } },
        });
        await renderApp('/attendance');
        expect(await screen.findByText('Recorded today: 8 h 0 min')).toBeInTheDocument();
      });

      it('asks for notifications from the click and says when they will come', async () => {
        const requestPermission = vi.fn(async () => {
          Notifications.permission = 'granted';
          return 'granted';
        });
        const Notifications = Object.assign(vi.fn(), {
          permission: 'default',
          requestPermission,
        });
        vi.stubGlobal('Notification', Notifications);
        try {
          serve({ status: at08() });
          await renderApp('/attendance');
          await openEndOfDay();
          await userEvent
            .setup()
            .click(await screen.findByRole('button', { name: 'Remind me at 16:00' }));
          expect(requestPermission).toHaveBeenCalledOnce();
          expect(await screen.findByText(/You will get a notification/)).toBeInTheDocument();
        } finally {
          vi.unstubAllGlobals();
        }
      });

      it.each([
        [
          'on a day off',
          () => ({ ...at08(), today: '2026-10-24', open: openRecord({ date: '2026-10-24' }) }),
          'Check out',
        ],
        ['when not checked in', () => status({ today: '2026-10-20' }), 'Check in'],
        ['once the 8 hours are reached', () => ({ ...at08(), minutes: 480 }), 'Check out'],
      ])('is not offered %s', async (_, data, clock) => {
        serve({ status: data() });
        await renderApp('/attendance');
        await screen.findByRole('button', { name: clock });
        expect(
          screen.queryByRole('button', { name: /Reminder and check-out/ }),
        ).not.toBeInTheDocument();
      });

      it('drops the reminder once the record is checked out', async () => {
        window.localStorage.setItem(
          REMINDER_STORAGE_KEY,
          JSON.stringify({ recordId: uuid(109), at: '2026-10-20T14:00:00.000Z', time: '16:00' }),
        );
        reloadReminderState();
        serve({ status: status({ today: '2026-10-20' }) });
        await renderApp('/attendance');
        await screen.findByRole('button', { name: 'Check in' });
        await waitFor(() => expect(stored()).toBeNull());
      });
    });

    it('goes off on any page with a message that stays, and a system notification when allowed', async () => {
      const shown = vi.fn();
      vi.stubGlobal('Notification', Object.assign(shown, { permission: 'granted' }));
      try {
        window.localStorage.setItem(
          REMINDER_STORAGE_KEY,
          JSON.stringify({
            recordId: uuid(109),
            at: new Date(Date.now() + 300).toISOString(),
            time: '16:00',
          }),
        );
        reloadReminderState();
        serve({ status: status({ today: '2026-10-20', open: openRecord() }) });
        await renderApp('/notifications');
        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent('Your 8 hours are done');
        expect(alert).toHaveTextContent('Your 8 hours end at 16:00.');
        expect(shown).toHaveBeenCalledWith('Your 8 hours are done', {
          body: 'Your 8 hours end at 16:00.',
          tag: 'intime-workday-reminder',
        });
        expect(stored()).toBeNull();
        await userEvent.setup().click(screen.getByRole('button', { name: 'Dismiss reminder' }));
        await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('goes off as well when the timer of the browser is a moment ahead of the clock', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        // the clock stands still just before the moment, while the timer runs out
        vi.setSystemTime(new Date('2026-10-20T13:59:59.990Z'));
        window.localStorage.setItem(
          REMINDER_STORAGE_KEY,
          JSON.stringify({ recordId: uuid(109), at: '2026-10-20T14:00:00.000Z', time: '16:00' }),
        );
        reloadReminderState();
        serve({ status: at08() });
        await renderApp('/notifications');
        await new Promise((done) => setTimeout(done, 50));
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        vi.setSystemTime(new Date('2026-10-20T14:00:00.000Z'));
        expect(await screen.findByRole('alert')).toHaveTextContent('Your 8 hours are done');
        expect(stored()).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it('is dropped on any page once the record is checked out', async () => {
      window.localStorage.setItem(
        REMINDER_STORAGE_KEY,
        JSON.stringify({
          recordId: uuid(109),
          at: new Date(Date.now() + 3600_000).toISOString(),
          time: '16:00',
        }),
      );
      reloadReminderState();
      serve({ status: status({ today: '2026-10-20' }) });
      await renderApp('/notifications');
      await waitFor(() => expect(stored()).toBeNull());
      expect(screen.queryByText('Your 8 hours are done')).not.toBeInTheDocument();
    });

    it('drops a reminder found long after its time instead of going off late', async () => {
      window.localStorage.setItem(
        REMINDER_STORAGE_KEY,
        JSON.stringify({
          recordId: uuid(109),
          at: new Date(Date.now() - 2 * 3600_000).toISOString(),
          time: '16:00',
        }),
      );
      reloadReminderState();
      await renderApp('/notifications');
      await waitFor(() => expect(stored()).toBeNull());
      expect(screen.queryByText('Your 8 hours are done')).not.toBeInTheDocument();
    });
  });
});

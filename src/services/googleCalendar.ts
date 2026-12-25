import type { CalendarEvent } from '../types/studyflow';
import { addDaysISO } from '../utils/date';

export interface GoogleCalendarItem {
  id: string;
  summary: string;
  primary?: boolean;
  backgroundColor?: string;
  accessRole?: string;
}

const BASE = 'https://www.googleapis.com/calendar/v3';

export class CalendarAuthError extends Error {
  constructor(message = 'Google Calendar 授權已過期，請重新連接。') {
    super(message);
    this.name = 'CalendarAuthError';
  }
}

async function calFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401 || res.status === 403) {
    throw new CalendarAuthError();
  }
  if (!res.ok) {
    throw new Error(`Google Calendar API 錯誤 (${res.status})，請稍後再試。`);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export async function listGoogleCalendars(token: string): Promise<GoogleCalendarItem[]> {
  const data = await calFetch<{ items?: GoogleCalendarItem[] }>(
    `${BASE}/users/me/calendarList?minAccessRole=writer`,
    token
  );
  return (data.items || []).map((item) => ({
    id: item.id,
    summary: item.summary,
    primary: item.primary,
    backgroundColor: item.backgroundColor,
    accessRole: item.accessRole,
  }));
}

function buildGoogleEventBody(event: CalendarEvent, timezone = 'Asia/Taipei') {
  const descParts = [event.notes || ''];
  descParts.push(`[StudyFlow ID: ${event.id}]`);
  const description = descParts.filter(Boolean).join('\n\n');

  if (event.allDay || !event.startTime) {
    const endIso = event.endDate && event.endDate >= event.date
      ? addDaysISO(event.endDate, 1)
      : addDaysISO(event.date, 1);
    return {
      summary: event.title,
      location: event.location || undefined,
      description,
      start: { date: event.date },
      end: { date: endIso },
      extendedProperties: {
        private: {
          studyflowEventId: event.id,
        },
      },
    };
  }

  const startTime = event.startTime;
  const endTime = event.endTime && event.endTime > startTime ? event.endTime : addHour(startTime);
  const endDate = event.endDate && event.endDate >= event.date ? event.endDate : event.date;

  return {
    summary: event.title,
    location: event.location || undefined,
    description,
    start: {
      dateTime: `${event.date}T${startTime}:00`,
      timeZone: timezone,
    },
    end: {
      dateTime: `${endDate}T${endTime}:00`,
      timeZone: timezone,
    },
    extendedProperties: {
      private: {
        studyflowEventId: event.id,
      },
    },
  };
}

function addHour(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const nh = Math.min(23, (h || 0) + 1);
  return `${String(nh).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}`;
}

export async function upsertGoogleCalendarEvent(
  token: string,
  calendarId: string,
  event: CalendarEvent,
  timezone = 'Asia/Taipei'
): Promise<string> {
  if (!calendarId || typeof calendarId !== 'string' || calendarId.length > 256) {
    throw new Error('無效的 Google 日曆識別碼。');
  }
  const encodedCal = encodeURIComponent(calendarId);
  const body = buildGoogleEventBody(event, timezone);

  // If already mapped to a stable googleEventId, update it first
  if (event.googleEventId) {
    try {
      const updated = await calFetch<{ id: string }>(
        `${BASE}/calendars/${encodedCal}/events/${encodeURIComponent(event.googleEventId)}`,
        token,
        { method: 'PUT', body: JSON.stringify(body) }
      );
      return updated.id;
    } catch (err) {
      if (err instanceof CalendarAuthError) throw err;
      // Event might have been deleted in Google Calendar; check by private property or recreate
    }
  }

  // Prevent duplicates by searching privateExtendedProperty
  const existing = await calFetch<{ items?: { id: string }[] }>(
    `${BASE}/calendars/${encodedCal}/events?privateExtendedProperty=studyflowEventId%3D${encodeURIComponent(event.id)}`,
    token
  );
  if (existing.items && existing.items.length > 0) {
    const existingId = existing.items[0].id;
    const updated = await calFetch<{ id: string }>(
      `${BASE}/calendars/${encodedCal}/events/${encodeURIComponent(existingId)}`,
      token,
      { method: 'PUT', body: JSON.stringify(body) }
    );
    return updated.id;
  }

  const created = await calFetch<{ id: string }>(
    `${BASE}/calendars/${encodedCal}/events`,
    token,
    { method: 'POST', body: JSON.stringify(body) }
  );
  return created.id;
}

export async function deleteGoogleCalendarEvent(
  token: string,
  calendarId: string,
  googleEventId: string
): Promise<void> {
  if (!calendarId || typeof calendarId !== 'string' || !googleEventId || typeof googleEventId !== 'string') {
    return;
  }
  const encodedCal = encodeURIComponent(calendarId);
  try {
    await calFetch<void>(
      `${BASE}/calendars/${encodedCal}/events/${encodeURIComponent(googleEventId)}`,
      token,
      { method: 'DELETE' }
    );
  } catch (err) {
    if (err instanceof CalendarAuthError) throw err;
    // Ignore 404/410 when already deleted externally
    if (err instanceof Error && (err.message.includes('404') || err.message.includes('410'))) {
      return;
    }
    throw err;
  }
}

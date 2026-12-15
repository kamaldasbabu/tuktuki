import { prisma } from '../prisma.js';
import { getLocalTodayISO } from '../utils/dateHelpers.js';

// ============================================================================
// ROW MAPPER & DATE HELPER
// ============================================================================

/**
 * Formats a Prisma Event record into the clean JSON shape expected by EventsPage.jsx.
 */
const mapEventRow = (e) => ({
  id: e.id,
  title: e.title,
  date:
    e.eventDate instanceof Date
      ? e.eventDate.toISOString().slice(0, 10)
      : String(e.eventDate || '').slice(0, 10),
  time: e.eventTime || '10:00',
  endTime: e.endTime || '11:00',
  category: e.category || 'Personal',
  location: e.location || '',
  priority: e.priority || 'Normal',
  recurrence: e.recurrence || 'None',
  repeatDays: Array.isArray(e.repeatDays) ? e.repeatDays : [],
  reminder: Boolean(e.reminder),
  reminderMinutes: Number(e.reminderMinutes ?? 60),
  status: e.status || 'Upcoming',
  note: e.note || ''
});

/**
 * Converts a 'YYYY-MM-DD' string into a UTC midnight Date for Prisma @db.Date columns.
 */
const toPrismaDate = (isoDate) => new Date(`${String(isoDate).slice(0, 10)}T00:00:00.000Z`);

// ============================================================================
// EVENT SERVICE OPERATIONS (PRISMA ORM)
// ============================================================================

export async function getAllEvents(userId) {
  const rows = await prisma.event.findMany({
    where: { userId: Number(userId) },
    orderBy: [{ eventDate: 'asc' }, { eventTime: 'asc' }]
  });

  return rows.map(mapEventRow);
}

export async function createEvent(
  userId,
  {
    title,
    date,
    time = '10:00',
    endTime = '11:00',
    category = 'Personal',
    location = '',
    priority = 'Normal',
    recurrence = 'None',
    repeatDays = [],
    reminder = true,
    reminderMinutes = 60,
    status = 'Upcoming',
    note = '',
    syncToTask = false
  }
) {
  const uid = Number(userId);
  const cleanTitle = String(title).trim();
  const prismaDate = toPrismaDate(date || getLocalTodayISO());

  const eventData = {
    userId: uid,
    title: cleanTitle,
    eventDate: prismaDate,
    eventTime: time || '10:00',
    endTime: endTime || '11:00',
    category: category || 'Personal',
    location: String(location || '').trim(),
    priority: priority || 'Normal',
    recurrence: recurrence || 'None',
    repeatDays: Array.isArray(repeatDays) ? repeatDays : [],
    reminder: Boolean(reminder),
    reminderMinutes: Number(reminderMinutes ?? 60),
    status: status || 'Upcoming',
    note: String(note || '').trim()
  };

  // Optional atomic transaction: create both the Event and a matching Task checklist item
  if (syncToTask) {
    const taskPriority =
      priority === 'Critical' ? 'Urgent' : priority === 'Important' ? 'High' : 'Medium';
    const taskRecurrence = recurrence === 'Yearly' ? 'Monthly' : recurrence || 'None';

    const createdEvent = await prisma.$transaction(async (tx) => {
      const ev = await tx.event.create({ data: eventData });

      await tx.task.create({
        data: {
          userId: uid,
          name: cleanTitle,
          status: 'Plan',
          taskDate: prismaDate,
          startTime: time || '10:00',
          endTime: endTime || '11:00',
          spend: 0,
          priority: taskPriority,
          recurrence: taskRecurrence,
          repeatDays: Array.isArray(repeatDays) ? repeatDays : [],
          isPinned: priority === 'Critical',
          note: location ? `Event @ ${location}${note ? ` — ${note}` : ''}` : note || `Event (${category})`
        }
      });

      return ev;
    });

    return mapEventRow(createdEvent);
  }

  const created = await prisma.event.create({ data: eventData });
  return mapEventRow(created);
}

export async function updateEvent(userId, id, payload) {
  const eventId = Number(id);
  const uid = Number(userId);

  // Verify the event belongs to the logged-in user
  const existing = await prisma.event.findFirst({
    where: { id: eventId, userId: uid },
    select: { id: true }
  });

  if (!existing) {
    const err = new Error('Event not found');
    err.statusCode = 404;
    throw err;
  }

  const {
    title,
    date,
    time,
    endTime,
    category,
    location,
    priority,
    recurrence,
    repeatDays,
    reminder,
    reminderMinutes,
    status,
    note
  } = payload;

  const updated = await prisma.event.update({
    where: { id: eventId },
    data: {
      ...(title !== undefined && title !== null && { title: String(title).trim() }),
      ...(date !== undefined && date !== null && { eventDate: toPrismaDate(date) }),
      ...(time !== undefined && time !== null && { eventTime: time }),
      ...(endTime !== undefined && endTime !== null && { endTime }),
      ...(category !== undefined && category !== null && { category }),
      ...(location !== undefined && location !== null && { location: String(location).trim() }),
      ...(priority !== undefined && priority !== null && { priority }),
      ...(recurrence !== undefined && recurrence !== null && { recurrence }),
      ...(repeatDays !== undefined && { repeatDays: Array.isArray(repeatDays) ? repeatDays : [] }),
      ...(reminder !== undefined && reminder !== null && { reminder: Boolean(reminder) }),
      ...(reminderMinutes !== undefined && reminderMinutes !== null && {
        reminderMinutes: Number(reminderMinutes)
      }),
      ...(status !== undefined && status !== null && { status }),
      ...(note !== undefined && note !== null && { note: String(note).trim() })
    }
  });

  return mapEventRow(updated);
}

export async function deleteEvent(userId, id) {
  await prisma.event.deleteMany({
    where: {
      id: Number(id),
      userId: Number(userId)
    }
  });

  return { deleted: true };
}
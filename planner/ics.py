"""Hand-built iCalendar output shared by the one-off download and the live subscribe feed."""
from datetime import timedelta

from django.utils import timezone

from .dates import next_day
from .models import Course, Task, TimetableEntry

TZ = 'Africa/Lagos'


def esc(text):
    return (str(text).replace('\\', '\\\\').replace(',', '\\,').replace(';', '\;')
            .replace('\r', ' ').replace('\n', ' '))


def build_calendar(user, include_timetable=False, name='StudyFlow'):
    stamp = timezone.now().strftime('%Y%m%dT%H%M%SZ')
    lines = [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//StudyFlow//Task Deadlines//EN',
        'CALSCALE:GREGORIAN', f'X-WR-CALNAME:{esc(name)}', f'X-WR-TIMEZONE:{TZ}',
        'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H',
    ]
    tasks = Task.objects.filter(course__user=user, is_done=False).select_related('course')
    for task in tasks:
        start = task.due_date.strftime('%Y%m%d')
        end = next_day(task.due_date).strftime('%Y%m%d')
        lines += [
            'BEGIN:VEVENT', f'UID:studyflow-task-{task.pk}@studyflow.local', f'DTSTAMP:{stamp}',
            f'DTSTART;VALUE=DATE:{start}', f'DTEND;VALUE=DATE:{end}',
            f'SUMMARY:{esc(f"{task.course.code or task.course.name}: {task.title}")}',
            'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Due tomorrow', 'TRIGGER:-P1D', 'END:VALARM',
            'END:VEVENT',
        ]
    for c in Course.objects.filter(user=user, exam_date__gte=timezone.localdate()):
        start = c.exam_date.strftime('%Y%m%d')
        end = next_day(c.exam_date).strftime('%Y%m%d')
        lines += [
            'BEGIN:VEVENT', f'UID:studyflow-exam-{c.pk}@studyflow.local', f'DTSTAMP:{stamp}',
            f'DTSTART;VALUE=DATE:{start}', f'DTEND;VALUE=DATE:{end}',
            f'SUMMARY:{esc(f"EXAM: {c.code or c.name}")}',
            'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Exam in one week', 'TRIGGER:-P7D', 'END:VALARM',
            'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Exam tomorrow', 'TRIGGER:-P1D', 'END:VALARM',
            'END:VEVENT',
        ]
    if include_timetable:
        today = timezone.localdate()
        codes = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
        for e in TimetableEntry.objects.filter(user=user):
            first = today + timedelta(days=(e.day_of_week - today.weekday()) % 7)
            d = first.strftime('%Y%m%d')
            lines += [
                'BEGIN:VEVENT', f'UID:studyflow-class-{e.pk}@studyflow.local', f'DTSTAMP:{stamp}',
                f'DTSTART;TZID={TZ}:{d}T{e.start_time:%H%M%S}', f'DTEND;TZID={TZ}:{d}T{e.end_time:%H%M%S}',
                f'RRULE:FREQ=WEEKLY;BYDAY={codes[e.day_of_week]}',
                f'SUMMARY:{esc(e.title)}',
            ]
            if e.location:
                lines.append(f'LOCATION:{esc(e.location)}')
            lines.append('END:VEVENT')
    lines.append('END:VCALENDAR')
    return '\r\n'.join(lines) + '\r\n'

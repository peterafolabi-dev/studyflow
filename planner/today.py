"""Today page, weekly summary, task snooze/CSV export and quick-add."""
import csv
from datetime import date, timedelta

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.db.models import Count, Q, Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_POST

from studyflow.http import redirect_next

from .dates import LATEST_YEAR, year_ok
from .models import AttendanceRecord, Course, Flashcard, StudySession, Task, TimetableEntry


def week_summary(user):
    """Hours studied vs weekly goal, tasks finished this week, and the daily streak."""
    today = timezone.localdate()
    monday = today - timedelta(days=today.weekday())
    minutes = StudySession.objects.filter(user=user, date__gte=monday).aggregate(m=Sum('duration_minutes'))['m'] or 0
    profile = getattr(user, 'profile', None)
    goal_hours = (profile.weekly_study_goal_hours if profile else 0) or 8
    goal_minutes = goal_hours * 60
    tasks_done = Task.objects.filter(course__user=user, is_done=True, completed_at__date__gte=monday).count()
    streak_obj = getattr(user, 'streak', None) if hasattr(user, 'streak') else None
    streak = 0
    if streak_obj and streak_obj.last_activity_date in (today, today - timedelta(days=1)):
        streak = streak_obj.current_streak
    return {
        'hours': round(minutes / 60, 1),
        'goal_hours': goal_hours,
        'percent': min(100, int(minutes * 100 / goal_minutes)) if goal_minutes else 0,
        'tasks_done': tasks_done,
        'streak': streak,
        'windows': week_windows(user),
    }


def week_windows(user):
    """The last 7 nights as hostel windows: minutes studied each day, oldest first."""
    today = timezone.localdate()
    start = today - timedelta(days=6)
    minutes = dict(StudySession.objects.filter(user=user, date__gte=start)
                   .values('date').annotate(m=Sum('duration_minutes')).values_list('date', 'm'))
    out = []
    for i in range(7):
        day = start + timedelta(days=i)
        m = minutes.get(day, 0) or 0
        out.append({'day': day, 'minutes': m, 'is_today': day == today,
                    'light': '' if not m else 'on dim' if m < 30 else 'on mid' if m < 90 else 'on'})
    return out


def upcoming_exams(user, limit=3, today=None):
    """The student's next exams (soonest first), each with how many days are left."""
    today = today or timezone.localdate()
    courses = Course.objects.filter(user=user, exam_date__gte=today).order_by('exam_date')[:limit]
    return [{'course': c, 'days_left': (c.exam_date - today).days} for c in courses]


def next_class(user, now=None):
    """The class happening now or next (looks up to a week ahead). Returns (entry, day_offset) or (None, None)."""
    now = now or timezone.localtime()
    entries = list(TimetableEntry.objects.filter(user=user).select_related('course'))
    if not entries:
        return None, None
    for offset in range(8):
        day = now.date() + timedelta(days=offset)
        todays = sorted((e for e in entries if e.day_of_week == day.weekday()), key=lambda e: e.start_time)
        for e in todays:
            if offset > 0 or e.end_time > now.time():
                return e, offset
    return None, None


@login_required
def today(request):
    user = request.user
    now = timezone.localtime()
    d = now.date()
    classes = TimetableEntry.objects.filter(user=user, day_of_week=d.weekday()).select_related('course').order_by('start_time')
    marked = {r.course_id: r.attended for r in AttendanceRecord.objects.filter(course__user=user, date=d)}
    class_rows = []
    for e in classes:
        state = 'done' if e.end_time <= now.time() else ('now' if e.start_time <= now.time() else 'upcoming')
        class_rows.append({'entry': e, 'state': state, 'marked': marked.get(e.course_id), 'has_course': e.course_id is not None})
    open_tasks = Task.objects.filter(course__user=user, is_done=False).select_related('course')
    return render(request, 'planner/today.html', {
        'today': d,
        'class_rows': class_rows,
        'overdue': open_tasks.filter(due_date__lt=d),
        'due_today': open_tasks.filter(due_date=d),
        'upcoming': open_tasks.filter(due_date__gt=d, due_date__lte=d + timedelta(days=3)),
        'cards_due': Flashcard.objects.filter(deck__course__user=user, next_review_date__lte=d).count(),
        'week': week_summary(user),
        'exams': upcoming_exams(user),
        'missing_exam_count': Course.objects.filter(user=user, exam_date__isnull=True).exclude(code='DEMO 101').count(),
        'courses': Course.objects.filter(user=user),
    })


@login_required
@require_POST
def quick_task(request):
    title = request.POST.get('title', '').strip()[:200]
    course = Course.objects.filter(pk=request.POST.get('course') or 0, user=request.user).first()
    try:
        due = date.fromisoformat(request.POST.get('due_date') or '')
    except ValueError:
        due = timezone.localdate()
    if not title or course is None:
        messages.error(request, 'Pick a course and give the task a name.')
    elif not year_ok(due):
        messages.error(request, 'Check the year of the due date.')
    else:
        Task.objects.create(course=course, title=title, due_date=due)
        messages.success(request, f'Added "{title}" to {course.code or course.name}.')
    return redirect_next(request, reverse('today'))


@login_required
@require_POST
def task_snooze(request, pk):
    """Push a deadline back by 1 day or 1 week. Overdue tasks count from today."""
    task = get_object_or_404(Task, pk=pk, course__user=request.user, is_done=False)
    days = 7 if request.POST.get('days') == '7' else 1
    task.due_date = max(min(task.due_date, date(LATEST_YEAR, 1, 1)), timezone.localdate()) + timedelta(days=days)
    task.save(update_fields=['due_date'])
    messages.success(request, f'"{task.title}" moved to {task.due_date:%a %d %b}.')
    return redirect_next(request, reverse('task_list'))


def _csv_safe(value):
    """Stop spreadsheet apps treating a cell as a formula."""
    value = str(value)
    return "'" + value if value[:1] in ('=', '+', '-', '@', '\t', '\r') else value


@login_required
def export_tasks_csv(request):
    resp = HttpResponse(content_type='text/csv; charset=utf-8')
    resp['Content-Disposition'] = 'attachment; filename="studyflow-tasks.csv"'
    w = csv.writer(resp)
    w.writerow(['Course code', 'Course', 'Task', 'Due date', 'Status'])
    for t in Task.objects.filter(course__user=request.user).select_related('course').order_by('is_done', 'due_date'):
        w.writerow([_csv_safe(t.course.code), _csv_safe(t.course.name), _csv_safe(t.title),
                    t.due_date.isoformat(), 'Done' if t.is_done else 'Open'])
    return resp

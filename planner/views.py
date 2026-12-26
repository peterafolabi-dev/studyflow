import re
from datetime import datetime, time, timedelta
from urllib.parse import urlsplit

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.http import HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.utils.formats import date_format
from django.db.models import Q
from django.db.models import Sum
from django.views.decorators.http import require_POST

from studyflow.http import int_or, redirect_next

from resources.models import Resource
from community.models import Thread
from library.models import Book
from campus_life.models import CreditEvent
from accounts.models import Profile

from .forms import CourseForm, TaskForm, TimetableEntryForm
from .models import Course, Task, TimetableEntry, FlashcardDeck, Flashcard, StudySession

MAX_SESSION_MINUTES = 180         # stopwatch sessions can run up to 3 hours
TIMER_PRESETS = {15, 25, 45, 60}  # countdown lengths offered in the study room
MAX_DAILY_STUDY_MINUTES = 12 * 60
MIN_XP_SESSION_MINUTES = 15       # shortest preset; tiny sessions log time but don't earn XP

AI_CHAT_MAX_MESSAGE_CHARS = 60000  # generous on purpose: the coach engine trims to the model's limit and tells the student
AI_CHAT_MAX_HISTORY = 20

# SECURITY RULE: every query below is filtered by the logged-in user.
# Without that, a user could open someone else's data by editing the ID in the URL.


def _user_course(request, pk):
    return get_object_or_404(Course, pk=pk, user=request.user)


def _user_task(request, pk):
    return get_object_or_404(Task, pk=pk, course__user=request.user)


@login_required
def task_list(request):
    """Every open task in one place, so the dashboard's "N open tasks" can link somewhere.

    ?focus=<id> highlights one task (the dashboard links straight to it when there is only one).
    """
    today = timezone.localdate()
    week_end = today + timedelta(days=7)
    open_tasks = Task.objects.filter(course__user=request.user, is_done=False).select_related('course')
    try:
        focus = int(request.GET.get('focus', ''))
    except ValueError:
        focus = None
    return render(request, 'planner/task_list.html', {
        'overdue': open_tasks.filter(due_date__lt=today),
        'due_soon': open_tasks.filter(due_date__gte=today, due_date__lte=week_end),
        'later': open_tasks.filter(due_date__gt=week_end),
        'open_count': open_tasks.count(),
        'focus': focus,
    })


def _dashboard_weak_topics(user):
    from .study_insights import weak_topics
    return weak_topics(user)[:3]


@login_required
def dashboard(request):
    today = timezone.localdate()
    week_end = today + timedelta(days=7)
    from .reminders import create_deadline_reminders
    create_deadline_reminders(request.user)

    open_tasks = Task.objects.filter(
        course__user=request.user, is_done=False
    ).select_related('course')

    due_flashcards_count = Flashcard.objects.filter(
        deck__course__user=request.user, next_review_date__lte=today
    ).count()

    # Onboarding Checklist State
    has_reviewed_flashcards = Flashcard.objects.filter(deck__course__user=request.user, last_reviewed_at__isnull=False).exists()
    has_done_tasks = Task.objects.filter(course__user=request.user, is_done=True).exists()
    has_pomodoro = StudySession.objects.filter(user=request.user).exists()
    
    from .models import Semester
    profile = getattr(request.user, 'profile', None)
    has_own_courses = Course.objects.filter(user=request.user).exclude(code='DEMO 101').exists()
    has_cgpa = Semester.objects.filter(user=request.user).exists()
    has_profile = bool(profile and profile.department and profile.level)

    onboarding_steps = [
        {'icon': '📚', 'title': 'Add your courses', 'text': 'Type the courses you take this semester. Everything else builds on them.',
         'done': has_own_courses, 'url': reverse('course_list'), 'cta': 'Add courses'},
        {'icon': '🃏', 'title': 'Review a flashcard', 'text': 'Open the demo deck and rate one card. StudyFlow schedules the next review.',
         'done': has_reviewed_flashcards, 'url': reverse('flashcards'), 'cta': 'Start review'},
        {'icon': '✅', 'title': 'Finish a task', 'text': 'Tick off your demo task below, or add a real deadline from a course page.',
         'done': has_done_tasks, 'url': reverse('task_list'), 'cta': 'See tasks'},
        {'icon': '🎧', 'title': 'Do a focus session', 'text': 'Run one Pomodoro in the Study Room. It counts toward your streak.',
         'done': has_pomodoro, 'url': reverse('study_room'), 'cta': 'Open Study Room'},
        {'icon': '🎯', 'title': 'Track your CGPA', 'text': 'Add a semester and your grades to see your CGPA and what you need for your target.',
         'done': has_cgpa, 'url': reverse('cgpa_tracker'), 'cta': 'Open CGPA tracker'},
        {'icon': '🙋', 'title': 'Complete your profile', 'text': 'Add your department and level so study buddies and resources match you.',
         'done': has_profile, 'url': reverse('edit_profile'), 'cta': 'Edit profile'},
    ]
    onboarding_total = len(onboarding_steps)
    onboarding_completed = sum(1 for st in onboarding_steps if st['done'])
    onboarding_percentage = int((onboarding_completed / onboarding_total) * 100)
    show_onboarding = onboarding_completed < onboarding_total

    from .today import week_summary, next_class, upcoming_exams
    from .heatmap import level_info
    from .models import XPLog
    exams = upcoming_exams(request.user)
    week = week_summary(request.user)
    upcoming_class, upcoming_offset = next_class(request.user)
    overdue_count = open_tasks.filter(due_date__lt=today).count()
    if overdue_count:
        next_action = {'icon': '⏰', 'title': f'{overdue_count} task{"s" if overdue_count != 1 else ""} overdue',
                       'text': 'Clear the oldest one first. Even 25 minutes helps.',
                       'url': reverse('task_list'), 'cta': 'Open tasks'}
    elif exams and exams[0]['days_left'] <= 7:
        e = exams[0]
        when = 'today' if e['days_left'] == 0 else ('tomorrow' if e['days_left'] == 1 else f"in {e['days_left']} days")
        next_action = {'icon': '📝', 'title': f"{e['course'].code or e['course'].name} exam {when}",
                       'text': 'Your revision plan splits your study time across your exams and boosts your weak topics.',
                       'url': reverse('revision_plan'), 'cta': 'Open revision plan'}
    elif due_flashcards_count:
        next_action = {'icon': '🃏', 'title': f'{due_flashcards_count} flashcard{"s" if due_flashcards_count != 1 else ""} due',
                       'text': 'Short reviews now beat long cramming later.',
                       'url': reverse('flashcards'), 'cta': 'Review now'}
    elif not has_own_courses:
        next_action = {'icon': '📚', 'title': 'Add your courses',
                       'text': 'This unlocks tasks, your weekly plan and flashcards.',
                       'url': reverse('course_list'), 'cta': 'Add courses'}
    elif open_tasks.filter(due_date__gte=today, due_date__lte=week_end).exists():
        next_action = {'icon': '🎧', 'title': 'Start a focus session',
                       'text': 'You have work due this week. Run a Pomodoro and knock one out.',
                       'url': reverse('study_room'), 'cta': 'Open Study Room'}
    else:
        next_action = {'icon': '📅', 'title': 'Plan ahead',
                       'text': 'Nothing urgent. Add upcoming deadlines or connect Google Calendar.',
                       'url': reverse('connected'), 'cta': 'Connect calendar'}

    campus_light_spots = []
    latest_notice = None
    try:
        from campus.models import StudySpot, CourseNotice
        campus_light_spots = StudySpot.objects.filter(current_status__in=['gen_on', 'grid_on'])[:3]
        latest_notice = CourseNotice.objects.first()
    except Exception:
        pass

    from accounts.models import LoginRecord
    context = {
        # First session (only the login that just happened) → greet as a new student.
        'is_new_user': LoginRecord.objects.filter(user=request.user).count() <= 1,
        'overdue': open_tasks.filter(due_date__lt=today),
        'due_soon': open_tasks.filter(due_date__gte=today, due_date__lte=week_end),
        'course_count': Course.objects.filter(user=request.user).count(),
        'open_count': open_tasks.count(),
        'only_task': open_tasks.first() if open_tasks.count() == 1 else None,
        'done_count': Task.objects.filter(course__user=request.user, is_done=True).count(),
        'due_flashcards_count': due_flashcards_count,
        'has_reviewed_flashcards': has_reviewed_flashcards,
        'has_done_tasks': has_done_tasks,
        'has_pomodoro': has_pomodoro,
        'next_action': next_action,
        'exams': exams,
        'lvl': level_info(XPLog.total_xp(request.user)),
        'missing_exam_count': Course.objects.filter(user=request.user, exam_date__isnull=True).exclude(code='DEMO 101').count() if not exams else 0,
        'week': week,
        'upcoming_class': upcoming_class,
        'upcoming_offset': upcoming_offset,
        'onboarding_steps': onboarding_steps,
        'onboarding_total': onboarding_total,
        'onboarding_completed': onboarding_completed,
        'onboarding_percentage': onboarding_percentage,
        'show_onboarding': show_onboarding,
        'campus_light_spots': campus_light_spots,
        'latest_notice': latest_notice,
        'weak_topics': _dashboard_weak_topics(request.user),
        'next_exam': Course.objects.filter(user=request.user, exam_date__gte=today).order_by('exam_date').first(),
        'trending_resources': [
            r for r in Resource.objects.filter(
                last_downloaded_at__gte=timezone.now() - timedelta(days=7)
            ).order_by('-download_count')[:15] if r.file_available()
        ][:5],  # skip files that free hosting has wiped, so Trending never leads to an error
        'quick_links': [
            ('Campus Hub', '🏛️', 'campus_hub'),
            ('Where is Light?', '⚡', 'power_tracker'),
            ('Notice Board', '📢', 'notice_board'),
            ('CBT Practice', '🎯', 'cbt_home'),
            ('My Progress', '📈', 'progress'),
            ('Naija Life', '🎮', 'campus_life_home'),
            ('Catalogue', '📚', 'catalogue'),
            ('My Library', '🔖', 'my_library'),
            ('Past Questions', '📝', 'past_questions'),
            ('Notes', '🗒️', 'notes_list'),
            ('Lodges & Buddies', '🏠', 'lodge_roommate_hub'),
            ('SIWES Hub', '💼', 'siwes_hub'),
            ('Marketplace', '🛍️', 'marketplace'),
            ('Timetable', '🗓️', 'timetable'),
            ('Weekly Plan', '🧭', 'weekly_plan'),
            ('CGPA Tracker', '🎓', 'cgpa_tracker'),
            ('Attendance', '✅', 'attendance'),
            ('GPA Calculator', '🧮', 'gpa_calculator'),
            ('Study Groups', '💬', 'thread_list'),
        ],
    }
    return render(request, 'planner/dashboard.html', context)


# ---------- Courses ----------

@login_required
def course_list(request):
    from django.db.models import Count, Q
    courses = Course.objects.filter(user=request.user).annotate(
        task_total=Count('tasks'), task_done=Count('tasks', filter=Q(tasks__is_done=True)))
    return render(request, 'planner/course_list.html', {'courses': courses, 'open_add': courses.count() <= 1})


@login_required
def course_create(request):
    if request.method == 'POST':
        form = CourseForm(request.POST)
        if form.is_valid():
            course = form.save(commit=False)
            course.user = request.user
            course.save()
            messages.success(request, f'Added {course.name}.')
            return redirect('course_detail', pk=course.pk)
    else:
        form = CourseForm()
    return render(request, 'planner/course_form.html', {'form': form, 'heading': 'Add a course'})


@login_required
def course_detail(request, pk):
    course = _user_course(request, pk)
    task_total = course.tasks.count()
    task_done = course.tasks.filter(is_done=True).count()
    study_minutes = StudySession.objects.filter(user=request.user, course=course).aggregate(
        total=Sum('duration_minutes')
    )['total'] or 0
    course_cards = Flashcard.objects.filter(deck__course=course)
    flashcard_total = course_cards.count()
    flashcard_due = course_cards.filter(next_review_date__lte=timezone.localdate()).count()
    related_resources = (
        Resource.objects.filter(course_code__iexact=course.code) if course.code else Resource.objects.none()
    )
    threads = Thread.objects.filter(course_code__iexact=course.code)[:5] if course.code else []
    return render(
        request,
        'planner/course_detail.html',
        {
            'course': course,
            'tasks': course.tasks.all(),
            'related_resources': related_resources,
            'threads': threads,
            'task_total': task_total,
            'task_done': task_done,
            'task_progress': round(task_done * 100 / task_total) if task_total else 0,
            'study_minutes': study_minutes,
            'flashcard_total': flashcard_total,
            'flashcard_due': flashcard_due,
        },
    )


@login_required
def course_update(request, pk):
    course = _user_course(request, pk)
    if request.method == 'POST':
        form = CourseForm(request.POST, instance=course)
        if form.is_valid():
            form.save()
            messages.success(request, 'Course updated.')
            return redirect('course_detail', pk=course.pk)
    else:
        form = CourseForm(instance=course)
    return render(request, 'planner/course_form.html', {'form': form, 'heading': f'Edit {course.name}', 'course': course})


@login_required
def course_delete(request, pk):
    course = _user_course(request, pk)
    if request.method == 'POST':
        name = course.name
        course.delete()
        messages.success(request, f'Deleted {name} and its tasks.')
        return redirect('course_list')
    return render(request, 'planner/course_confirm_delete.html', {'course': course})


COURSE_LINE = re.compile(r'^\s*([A-Za-z]{2,5}\s?-?\d{3}[A-Za-z]?)\s*[-:.]?\s*(.*)$')


def parse_course_lines(text):
    """'CPE 205 Digital Logic' per line -> [(code, name)]. A line with no code is just a name."""
    out, seen = [], set()
    for raw in (text or '').splitlines()[:30]:
        line = raw.strip(' \t,;')
        if not line:
            continue
        m = COURSE_LINE.match(line)
        code, name = (re.sub(r'^([A-Z]+)\s*(\d)', r'\1 \2', re.sub(r'\s+', ' ', m.group(1).replace('-', ' ')).strip().upper()), m.group(2).strip()) if m else ('', line)
        name = (name or code)[:100]
        key = (code or name).lower()
        if key not in seen:
            seen.add(key)
            out.append((code[:20], name))
    return out


@login_required
@require_POST
def course_bulk_create(request):
    """Add many courses at once, one per line: 'CPE 205 Digital Logic Design'."""
    added = 0
    for code, name in parse_course_lines(request.POST.get('lines', '')):
        exists = (Course.objects.filter(user=request.user, code__iexact=code).exists() if code
                  else Course.objects.filter(user=request.user, name__iexact=name).exists())
        if not exists:
            Course.objects.create(user=request.user, code=code, name=name)
            added += 1
    if added:
        messages.success(request, f'Added {added} course{"s" if added != 1 else ""}.')
    else:
        messages.info(request, 'No new courses to add. Type one per line, like: CPE 205 Digital Logic Design')
    target = request.POST.get('next')
    return redirect(target if target in ('attendance', 'course_list', 'timetable_create', 'weekly_plan') else 'course_list')


# ---------- Tasks ----------

@login_required
def task_create(request, course_pk):
    course = _user_course(request, course_pk)
    if request.method == 'POST':
        form = TaskForm(request.POST)
        if form.is_valid():
            task = form.save(commit=False)
            task.course = course
            task.save()
            messages.success(request, f'Added {task.title}.')
            return redirect('course_detail', pk=course.pk)
    else:
        form = TaskForm(initial={'due_date': timezone.localdate() + timedelta(days=1)})
    return render(request, 'planner/task_form.html', {'form': form, 'course': course, 'heading': 'Add a task'})


@login_required
def task_update(request, pk):
    task = _user_task(request, pk)
    if request.method == 'POST':
        form = TaskForm(request.POST, instance=task)
        if form.is_valid():
            form.save()
            messages.success(request, 'Task updated.')
            return redirect('course_detail', pk=task.course_id)
    else:
        form = TaskForm(instance=task)
    return render(request, 'planner/task_form.html', {'form': form, 'course': task.course, 'heading': 'Edit task'})


@login_required
def task_delete(request, pk):
    task = _user_task(request, pk)
    if request.method == 'POST':
        course_pk = task.course_id
        task.delete()
        messages.success(request, 'Task deleted.')
        return redirect('course_detail', pk=course_pk)
    return render(request, 'planner/task_confirm_delete.html', {'task': task})


@login_required
@require_POST
def task_toggle(request, pk):
    task = _user_task(request, pk)
    task.is_done = not task.is_done
    task.completed_at = timezone.now() if task.is_done else None
    first_completion = task.is_done and not task.xp_awarded
    if first_completion:
        task.xp_awarded = True
    task.save(update_fields=['is_done', 'completed_at', 'xp_awarded'])

    if first_completion:
        _award_xp(request.user, 'task_done', points=15)
        if task.due_date >= timezone.localdate():
            from campus_life.services import earn_credits
            earn_credits(request.user, f'task:{task.pk}', 'on_time_task', 5)

    # Go back to the page the click came from, but only if it's a safe local URL.
    return redirect_next(request, reverse('course_detail', args=[task.course_id]))



@login_required
def gpa_calculator(request):
    return render(request, 'planner/gpa_calculator.html')


@login_required
def exam_target(request):
    return render(request, 'planner/exam_target.html')


@login_required
def timetable(request):
    entries = TimetableEntry.objects.filter(user=request.user).select_related('course')
    days = [
        (num, label, entries.filter(day_of_week=num))
        for num, label in TimetableEntry.DAY_CHOICES
    ]
    return render(request, 'planner/timetable.html', {'days': days})


@login_required
def weekly_plan(request):
    """Build a lightweight weekly study plan around classes and deadlines."""
    today = timezone.localdate()
    last_day = today + timedelta(days=6)
    profile, _ = Profile.objects.get_or_create(user=request.user)
    class_entries = list(TimetableEntry.objects.filter(user=request.user))
    sessions = list(StudySession.objects.filter(
        user=request.user, date__gte=today - timedelta(days=30), course__isnull=False,
    ).values_list('course_id', 'date'))
    last_studied = {}
    for course_id, session_date in sessions:
        last_studied[course_id] = max(last_studied.get(course_id, session_date), session_date)

    daily_slots = {}
    for offset in range(7):
        day = today + timedelta(days=offset)
        day_classes = [entry for entry in class_entries if entry.day_of_week == day.weekday()]
        candidates = []
        for hour in range(9, 20):
            start = time(hour)
            end = (datetime.combine(day, start) + timedelta(minutes=50)).time()
            if all(end <= entry.start_time or start >= entry.end_time for entry in day_classes):
                candidates.append((start, end))
        if profile.preferred_study_time == 'morning':
            candidates.sort(key=lambda slot: (slot[0] >= time(12), slot[0]))
        elif profile.preferred_study_time == 'afternoon':
            candidates.sort(key=lambda slot: (not time(12) <= slot[0] < time(17), slot[0]))
        elif profile.preferred_study_time == 'evening':
            candidates.sort(key=lambda slot: (slot[0] < time(17), slot[0]))
        daily_slots[day] = candidates

    items_by_day = {today + timedelta(days=offset): [] for offset in range(7)}
    open_tasks = list(Task.objects.filter(
        course__user=request.user, is_done=False, due_date__lte=last_day,
    ).select_related('course').order_by('due_date', 'created_at'))
    unscheduled = []

    for task in open_tasks:
        first_day = max(today, task.due_date - timedelta(days=2))
        scheduled = False
        final_offset = max(0, min(6, (task.due_date - today).days))
        for day_offset in range(max(0, (first_day - today).days), final_offset + 1):
            day = today + timedelta(days=day_offset)
            if len(items_by_day[day]) >= 3 or not daily_slots[day]:
                continue
            start, end = daily_slots[day].pop(0)
            items_by_day[day].append({
                'start': start, 'end': end, 'title': task.title,
                'course': task.course, 'task': task,
                'url': reverse('course_detail', args=[task.course_id]),
                'kind': 'overdue' if task.due_date < today else 'deadline',
                'note': 'Overdue' if task.due_date < today else f"Due {task.due_date.strftime('%a, %b %d').replace(' 0', ' ')}",
            })
            scheduled = True
            break
        if not scheduled:
            unscheduled.append(task)

    # Fill remaining capacity toward the user's weekly goal with course reviews.
    DEMO_CODE = 'DEMO 101'  # sample course created for every new account
    courses = list(Course.objects.filter(user=request.user).exclude(code=DEMO_CODE))
    courses.sort(key=lambda course: last_studied.get(course.pk, today - timedelta(days=365)))
    goal_blocks = min(21, max(1, profile.weekly_study_goal_hours * 60 // 50))
    planned_blocks = sum(len(items) for items in items_by_day.values())
    course_index = 0
    while courses and planned_blocks < goal_blocks:
        added_block = False
        for day in items_by_day:
            if planned_blocks >= goal_blocks:
                break
            if len(items_by_day[day]) >= 3 or not daily_slots[day]:
                continue
            course = courses[course_index % len(courses)]
            course_index += 1
            start, end = daily_slots[day].pop(0)
            items_by_day[day].append({
                'start': start, 'end': end, 'title': f'Review {course.name}',
                'course': course, 'task': None, 'url': reverse('course_detail', args=[course.pk]),
                'kind': 'review',
                'note': 'Suggested course review',
            })
            planned_blocks += 1
            added_block = True
        if not added_block:
            break

    plan_days = [
        {
            'date': day, 'label': day.strftime('%A'), 'is_today': day == today,
            'is_tomorrow': day == today + timedelta(days=1),
            'items': sorted(items, key=lambda item: item['start']),
        }
        for day, items in items_by_day.items()
    ]
    plan_count = sum(len(items) for items in items_by_day.values())
    planned_hours = round(plan_count * 50 / 60, 1)
    goal_hours = profile.weekly_study_goal_hours
    return render(request, 'planner/weekly_plan.html', {
        'plan_days': plan_days,
        'unscheduled': unscheduled,
        'plan_count': plan_count,
        'planned_hours': planned_hours,
        'goal_pct': min(100, round(planned_hours * 100 / goal_hours)) if goal_hours else 0,
        'deadline_count': sum(1 for task in open_tasks if task.due_date >= today),
        'overdue_count': sum(1 for task in open_tasks if task.due_date < today),
        'goal_hours': profile.weekly_study_goal_hours,
        'preferred_time': profile.get_preferred_study_time_display(),
        'has_courses': bool(courses),
        'has_tasks': any(task.course.code != DEMO_CODE for task in open_tasks),
        'has_timetable': bool(class_entries),
    })


def _save_timetable_entries(request, form, instance=None):
    """Create one entry per chosen day (or update `instance` for the first day). Returns the entries."""
    course = form.resolve_course()
    title = (form.cleaned_data['title'] or '').strip() or (f'{course.code or course.name} Class' if course else 'Class')
    days = sorted(int(d) for d in form.cleaned_data['days'])
    saved = []
    for i, day in enumerate(days):
        fields = dict(course=course, title=title, end_time=form.cleaned_data['end_time'], location=form.cleaned_data['location'])
        if instance is not None and i == 0:
            for k, v in dict(fields, day_of_week=day, start_time=form.cleaned_data['start_time']).items():
                setattr(instance, k, v)
            instance.save()
            saved.append(instance)
        else:
            entry, _ = TimetableEntry.objects.update_or_create(
                user=request.user, day_of_week=day, start_time=form.cleaned_data['start_time'], title=title, defaults=fields)
            saved.append(entry)
    return saved


@login_required
def timetable_create(request):
    if request.method == 'POST':
        form = TimetableEntryForm(request.POST, user=request.user)
        if form.is_valid():
            saved = _save_timetable_entries(request, form)
            messages.success(request, f'Added "{saved[0].title}" on {len(saved)} day{"s" if len(saved) != 1 else ""}.')
            return redirect('timetable')
    else:
        form = TimetableEntryForm(user=request.user)
    return render(request, 'planner/timetable_form.html', {'form': form, 'editing': False})


@login_required
def timetable_update(request, pk):
    entry = get_object_or_404(TimetableEntry, pk=pk, user=request.user)
    if request.method == 'POST':
        form = TimetableEntryForm(request.POST, user=request.user, instance=entry)
        if form.is_valid():
            _save_timetable_entries(request, form, instance=entry)
            messages.success(request, 'Timetable updated.')
            return redirect('timetable')
    else:
        form = TimetableEntryForm(user=request.user, instance=entry, initial={'days': [str(entry.day_of_week)]})
    return render(request, 'planner/timetable_form.html', {'form': form, 'editing': True, 'entry': entry})


@login_required
@require_POST
def timetable_delete(request, pk):
    entry = get_object_or_404(TimetableEntry, pk=pk, user=request.user)
    entry.delete()
    messages.info(request, 'Removed from your timetable.')
    return redirect('timetable')


@login_required
def export_calendar(request):
    """One-off .ics download of the user's task deadlines (opens in Google Calendar, Apple Calendar, Outlook).
    For a live-updating version see the Connected page's subscribe link."""
    from .ics import build_calendar
    response = HttpResponse(build_calendar(request.user), content_type='text/calendar')
    response['Content-Disposition'] = 'attachment; filename="studyflow.ics"'
    return response


# Pages people commonly search for by name: (label, url name, extra keywords).
SEARCH_PAGES = [
    ('Dashboard', 'dashboard', 'home overview'),
    ('Today', 'today', 'today agenda classes due now quick add attendance'),
    ('Connected (Google Calendar)', 'connected', 'google calendar sync subscribe link connect'),
    ('Help center', 'help_center', 'help faq complaint problem report contact support'),
    ('Courses', 'course_list', 'my courses subjects'),
    ('Weekly Plan', 'weekly_plan', 'schedule planner week study plan'),
    ('Timetable', 'timetable', 'classes lectures schedule'),
    ('Study Room', 'study_room', 'pomodoro focus timer music spotify'),
    ('Flashcards', 'flashcards', 'cards revision spaced repetition gestures'),
    ('My Progress', 'progress', 'xp streak badges stats'),
    ('GPA Calculator', 'gpa_calculator', 'gpa grades result quick'),
    ('CGPA Tracker', 'cgpa_tracker', 'cgpa first class target semester results degree'),
    ('Attendance', 'attendance', 'attendance 75 percent classes missed lectures'),
    ('Naija Life and games', 'campus_life_home', 'naija life game zone games arcade break room quiz math snake 2048 memory typing scramble ayo danfo boxing rewards'),
    ('CBT Practice', 'cbt_home', 'exam test quiz past questions'),
    ('Past Questions', 'past_questions', 'exam papers pq'),
    ('Notes', 'notes_list', 'lecture notes materials handouts'),
    ('Lecture Slides', 'lecture_slides', 'slides powerpoint'),
    ('Theses & Papers', 'theses_papers', 'research project thesis'),
    ('Upload Resource', 'resource_upload', 'share upload pdf'),
    ('Catalogue', 'catalogue', 'books reading library'),
    ('My Library', 'my_library', 'saved books reading list'),
    ('IBB Library', 'ibb_library', 'physical library borrow loan reserve'),
    ('Study Groups', 'thread_list', 'discussions forum questions community'),
    ('Campus Chat', 'global_chat', 'chat messages community'),
    ('Find Study Buddies', 'find_buddies', 'partners friends classmates'),
    ('Campus Hub', 'campus_hub', 'campus life minna'),
    ('Where is Light?', 'power_tracker', 'power electricity nepa generator study spots'),
    ('Notice Board', 'notice_board', 'announcements notices course rep'),
    ('Lodges & Roommates', 'lodge_roommate_hub', 'hostel housing accommodation roommate'),
    ('SIWES Hub', 'siwes_hub', 'it industrial training internship placement logbook'),
    ('Marketplace', 'marketplace', 'buy sell textbooks items'),
    ('Emergency Directory', 'emergency_directory', 'emergency help clinic security phone'),
    ('My Profile', 'profile', 'account achievements'),
    ('Settings', 'edit_profile', 'edit profile study goal preferences'),
    ('Notifications', 'notifications', 'alerts reminders'),
]
SEARCH_STOP_WORDS = {'a', 'an', 'and', 'the', 'of', 'for', 'to', 'in', 'on', 'my', 'how', 'is', 'where'}


def _all_terms_match(terms, fields):
    """Every search word must appear in at least one of the fields (any order)."""
    condition = Q()
    for term in terms:
        term_match = Q()
        for field in fields:
            term_match |= Q(**{f'{field}__icontains': term})
        condition &= term_match
    return condition


@login_required
def global_search(request):
    from resources.models import QuestionBank

    query = request.GET.get('q', '').strip()[:100]
    results = {'pages': [], 'books': [], 'resources': [], 'courses': [], 'threads': [], 'banks': []}

    terms = [t for t in query.lower().split() if t not in SEARCH_STOP_WORDS] or query.lower().split()
    if terms:
        results['pages'] = [
            {'label': label, 'url': reverse(url_name)}
            for label, url_name, keywords in SEARCH_PAGES
            if all(term in f'{label} {keywords}'.lower() for term in terms)
        ][:6]
        results['books'] = Book.objects.filter(_all_terms_match(terms, ['title', 'author', 'subject']))[:8]
        results['resources'] = Resource.objects.filter(
            _all_terms_match(terms, ['title', 'course_code', 'description'])
        )[:8]
        results['courses'] = Course.objects.filter(user=request.user).filter(
            _all_terms_match(terms, ['name', 'code'])
        )[:8]
        results['threads'] = Thread.objects.filter(_all_terms_match(terms, ['title', 'course_code']))[:8]
        results['banks'] = QuestionBank.objects.filter(
            Q(is_public=True) | Q(created_by=request.user)
        ).filter(_all_terms_match(terms, ['title', 'course_code', 'description']))[:6]

    total = sum(len(v) for v in results.values())
    return render(request, 'planner/search.html', {'query': query, 'results': results, 'total': total})


from .models import StudySession, FlashcardDeck, Flashcard

SPOTIFY_EMBED_TYPES = {'playlist', 'album', 'track', 'artist', 'show', 'episode'}


def _spotify_embed_path(url):
    """Return (type, id) for a public open.spotify.com link, else None.

    Accepts links copied from the Spotify app, including the language prefix
    (open.spotify.com/intl-en/playlist/...) and tracking query strings (?si=...).
    """
    parts = urlsplit((url or '').strip())
    if parts.scheme not in {'http', 'https'} or parts.hostname not in {'open.spotify.com', 'www.open.spotify.com'}:
        return None
    path = [segment for segment in parts.path.split('/') if segment]
    if path and path[0].startswith('intl-'):
        path = path[1:]
    if len(path) == 2 and path[0] in SPOTIFY_EMBED_TYPES and path[1].isalnum() and len(path[1]) == 22:
        return path[0], path[1]
    return None


def _today_recap(user):
    """Today's saved focus totals; used by the study room page and its recap card."""
    from .models import StudyStreak
    sessions = list(
        StudySession.objects.filter(user=user, date=timezone.localdate()).select_related('course').order_by('-created_at', '-id')
    )
    streak = StudyStreak.objects.filter(user=user).first()
    return {
        'minutes': sum(s.duration_minutes for s in sessions),
        'sessions': len(sessions),
        'streak': streak.current_streak if streak else 0,
        'course': next((s.course.name for s in sessions if s.course), ''),
        # Newest first, like a stopwatch's lap list.
        'history': [
            {
                'time': date_format(timezone.localtime(s.created_at), 'g:i A'),
                'minutes': s.duration_minutes,
                'planned': s.planned_minutes,
                'ended': s.ended,
                'course': s.course.name if s.course else '',
            }
            for s in sessions
        ],
    }


@login_required
def study_room(request):
    from accounts.models import Profile
    from .models import StudyStreak

    profile, _ = Profile.objects.get_or_create(user=request.user)
    streak, _ = StudyStreak.objects.get_or_create(user=request.user)
    spotify_error = ''
    if request.method == 'POST' and request.POST.get('action') == 'save_spotify_url':
        submitted_url = request.POST.get('spotify_url', '').strip()[:300]
        if _spotify_embed_path(submitted_url):
            profile.spotify_playlist_url = submitted_url
            profile.save(update_fields=['spotify_playlist_url'])
            return redirect('study_room')
        if 'spotify.link' in submitted_url:
            spotify_error = ('Short spotify.link links hide the real address. Open the link in your browser, '
                             'then copy the full open.spotify.com address and paste it here.')
        else:
            spotify_error = 'That does not look like a public Spotify playlist, album, track, artist or podcast link.'

    spotify_embed_url = ''
    embed = _spotify_embed_path(profile.spotify_playlist_url)
    if embed:
        spotify_embed_url = f'https://open.spotify.com/embed/{embed[0]}/{embed[1]}'
    courses = Course.objects.filter(user=request.user)
    # Today's saved sessions power the optional recap card (drawn in the browser, never uploaded).
    recap = _today_recap(request.user)
    return render(request, 'planner/study_room.html', {
        'courses': courses,
        'spotify_error': spotify_error,
        'spotify_playlist_url': profile.spotify_playlist_url,
        'spotify_embed_url': spotify_embed_url,
        'current_streak': streak.current_streak,
        'recap': recap,
    })

@login_required
@require_POST
def log_study(request):
    # The study room saves in-page (fetch, JSON); a plain form post still works without JavaScript.
    wants_json = 'application/json' in request.headers.get('Accept', '')

    def reply(ok, message):
        if wants_json:
            return JsonResponse({'ok': ok, 'message': message, 'recap': _today_recap(request.user)},
                                status=200 if ok else 400)
        (messages.success if ok else messages.error)(request, message)
        return redirect('study_room')

    duration = int_or(request.POST.get('duration'), 0)
    course_id = request.POST.get('course_id')
    logged_today = StudySession.objects.filter(
        user=request.user, date=timezone.localdate()
    ).aggregate(total=Sum('duration_minutes'))['total'] or 0
    if not 0 < duration <= MAX_SESSION_MINUTES:
        return reply(False, f'Sessions must be between 1 and {MAX_SESSION_MINUTES} minutes.')
    elif logged_today + duration > MAX_DAILY_STUDY_MINUTES:
        return reply(False, "That's more focus time than fits in one day — take a break! 🌙")
    else:
        course = Course.objects.filter(id=course_id, user=request.user).first() if course_id else None
        mode = request.POST.get('mode', 'timer')
        planned = int_or(request.POST.get('planned'), 0)
        if mode == 'stopwatch':
            ended, planned = 'stopwatch', None
        else:
            planned = planned if planned in TIMER_PRESETS else None
            ended = 'stopped' if planned and duration < planned else 'completed'
        session = StudySession.objects.create(
            user=request.user, course=course, duration_minutes=duration, ended=ended, planned_minutes=planned,
        )
        from campus_life.services import earn_credits
        focused_minutes = StudySession.objects.filter(user=request.user).aggregate(
            total=Sum('duration_minutes')
        )['total'] or 0
        already_earned = CreditEvent.objects.filter(
            user=request.user, reason='focused_minutes'
        ).aggregate(total=Sum('credits'))['total'] or 0
        earn_credits(
            request.user,
            f'study-session:{session.pk}',
            'focused_minutes',
            max(0, focused_minutes // 10 - already_earned),
        )
        earned_xp = duration >= MIN_XP_SESSION_MINUTES
        if earned_xp:
            _award_xp(request.user, 'pomodoro', points=20)
        streak_days = _today_recap(request.user)['streak']
        label = {'completed': '✅ Session complete', 'stopped': '⏹ Session stopped', 'stopwatch': '⏱ Stopwatch session'}[ended]
        message = f"{label}: {duration} min{f' of {course.name}' if course else ''} saved."
        if earned_xp:
            message += ' +20 XP.'
        if streak_days:
            message += f" 🔥 {streak_days}-day streak."
        return reply(True, message)


@login_required
def flashcard_hubs(request):
    courses = Course.objects.filter(user=request.user)
    decks = FlashcardDeck.objects.filter(course__user=request.user).prefetch_related('cards')

    if request.method == 'POST':
        action = request.POST.get('action')

        # --- Create a new deck ---
        if action == 'create_deck':
            title = request.POST.get('title', '').strip()
            course_id = request.POST.get('course_id')
            course = get_object_or_404(Course, pk=course_id, user=request.user)
            if title:
                FlashcardDeck.objects.create(title=title, course=course)
            return redirect('flashcards')

        # --- Add a card to a deck ---
        elif action == 'add_card':
            deck_id = request.POST.get('deck_id')
            front = request.POST.get('front', '').strip()
            back = request.POST.get('back', '').strip()
            deck = get_object_or_404(FlashcardDeck, pk=deck_id, course__user=request.user)
            if front and back:
                Flashcard.objects.create(deck=deck, front=front, back=back)
            return redirect('flashcards')

        # --- Delete a card ---
        elif action == 'delete_card':
            card_id = request.POST.get('card_id')
            card = get_object_or_404(Flashcard, pk=card_id, deck__course__user=request.user)
            card.delete()
            return redirect('flashcards')

        # --- Delete a deck ---
        elif action == 'delete_deck':
            deck_id = request.POST.get('deck_id')
            deck = get_object_or_404(FlashcardDeck, pk=deck_id, course__user=request.user)
            deck.delete()
            return redirect('flashcards')

    today = timezone.localdate()
    due_cards_qs = Flashcard.objects.filter(
        deck__course__user=request.user, next_review_date__lte=today
    ).select_related('deck', 'deck__course')
    due_count = due_cards_qs.count()

    due_cards_data = [
        {
            'id': c.id,
            'front': c.front,
            'back': c.back,
            'deck_title': c.deck.title,
            'course_code': c.deck.course.code,
            'interval_days': c.interval_days,
            'repetitions': c.repetitions,
        }
        for c in due_cards_qs
    ]

    context = {
        'decks': decks,
        'courses': courses,
        'due_count': due_count,
        'due_cards_data': due_cards_data,
    }
    return render(request, 'planner/flashcards.html', context)


@login_required
@require_POST
def flashcard_rate_review(request, pk):
    """
    Applies SM-2 spaced repetition rating: 'easy', 'medium', or 'hard'.
    """
    card = get_object_or_404(Flashcard, pk=pk, deck__course__user=request.user)
    try:
        data = json.loads(request.body)
        rating = data.get('rating', 'medium')
    except Exception:
        rating = request.POST.get('rating', 'medium')

    if rating not in ['hard', 'medium', 'easy']:
        return JsonResponse({'error': 'Rating must be hard, medium, or easy.'}, status=400)

    # Reviewing ahead is allowed, but only due cards earn rewards (no re-rating farm).
    was_due = card.next_review_date is None or card.next_review_date <= timezone.localdate()
    next_date = card.process_review(rating)
    if was_due:
        _award_xp(request.user, 'flashcard', points=5)
        from campus_life.services import earn_credits
        earn_credits(
            request.user,
            f'flashcard:{card.pk}:{timezone.localdate().isoformat()}',
            'flashcard_review',
            1,
        )
    return JsonResponse({
        'success': True,
        'card_id': card.id,
        'rating': rating,
        'next_review_date': next_date.strftime('%Y-%m-%d'),
        'interval_days': card.interval_days,
        'repetitions': card.repetitions,
    })



from django.http import JsonResponse
import json
import os

import logging
logger = logging.getLogger('django.request')

@require_POST
def ai_chat_api(request):
    # JSON 401 (not a login redirect) so the chat widget can show a readable message.
    if not request.user.is_authenticated:
        return JsonResponse({'reply': 'Please log in to chat with StudyFlow Coach.'}, status=401)
    client = None
    from .coach.engine import coach_reply, model_candidates
    model_name = model_candidates()[0]
    try:
        data = json.loads(request.body)
        user_message = str(data.get('message', '')).strip()[:AI_CHAT_MAX_MESSAGE_CHARS]
        if not user_message:
            return JsonResponse({'reply': 'Ask me something!'})
        mode = str(data.get('mode', '') or '')[:20]

        api_key = os.environ.get('GROQ_API_KEY')
        if not api_key:
            return JsonResponse({'reply': 'I am ready to go! To activate me, add GROQ_API_KEY to your Render environment variables (or .env file).'})

        from resources.ai_service import RateLimitExceeded, check_and_increment_rate_limit
        try:
            check_and_increment_rate_limit(request.user.id, bucket='ai_chat', max_requests=20, window=600)
        except RateLimitExceeded as e:
            return JsonResponse({'reply': str(e)}, status=429)

        from groq import Groq
        client = Groq(api_key=api_key)
        
        result = coach_reply(client, request.user, user_message, data.get('history', []), mode)
        return JsonResponse(result)
    except Exception as e:
        logger.error('AI chat error: %s', e, exc_info=True)
        error_msg = str(e)
        # Check if error is model_not_found (404)
        if (hasattr(e, 'status_code') and e.status_code == 404) or 'model_not_found' in error_msg or 'does not exist' in error_msg:
            available_list = []
            if client is not None:
                try:
                    available_list = [m.id for m in client.models.list().data if 'whisper' not in m.id]
                except Exception:
                    pass
            extra = f" Available models: {', '.join(available_list[:6])}." if available_list else ""
            return JsonResponse({
                'reply': f"Model '{model_name}' not found on Groq.{extra} Set MODEL_NAME in your environment to choose an available model."
            }, status=500)
        if getattr(e, 'status_code', None) in (413, 429) or 'rate_limit' in error_msg or 'Request too large' in error_msg:
            return JsonResponse({
                'reply': "That was too much for me to read in one go, or the AI is busy for a moment. "
                         "Try again in a minute, or send a shorter part of the file (a few pages at a time)."
            }, status=429)
        if isinstance(e, ValueError):
            return JsonResponse({'reply': 'Sorry, I could not read that message.'}, status=400)
        return JsonResponse({'reply': "Sorry, I'm having trouble right now. Please try again in a moment."}, status=500)


@login_required
def break_room(request):
    from campus_life.hub import CLASSICS, embedded, to_hub
    game = request.GET.get('game')
    game = game if game in CLASSICS else None
    if not embedded(request):
        return to_hub('games', play=game)
    return render(request, 'planner/break_room.html', {'game': game or '2048'})


# ── Phase 5: Progress & Gamification ────────────────────────────────────────

def _award_xp(user, reason, points=10):
    """Award XP and update streak. Call after any study activity."""
    from .models import XPLog, StudyStreak
    XPLog.objects.create(user=user, reason=reason, points=points)
    streak, _ = StudyStreak.objects.get_or_create(user=user)
    is_new_day = streak.last_activity_date != timezone.localdate()
    streak.record_activity()
    if is_new_day:
        from campus_life.services import earn_credits
        earn_credits(user, f'daily-study:{timezone.localdate().isoformat()}', 'daily_study', 1)
    _check_badges(user, streak)


def _check_badges(user, streak):
    """Award badges based on milestones."""
    from .models import Badge, UserBadge, XPLog, StudyStreak
    from django.db.models import Sum

    total_xp = XPLog.objects.filter(user=user).aggregate(s=Sum('points'))['s'] or 0
    milestones = [
        ('first-task', 'First Step', 'Complete your first task', '🎯', 20,
         lambda: XPLog.objects.filter(user=user, reason='task_done').exists()),
        ('streak-3', '3-Day Streak', 'Study 3 days in a row', '🔥', 30,
         lambda: streak.current_streak >= 3),
        ('streak-7', 'Week Warrior', 'Study 7 days in a row', '🏆', 100,
         lambda: streak.current_streak >= 7),
        ('xp-100', 'Century Club', 'Earn 100 XP', '💯', 0,
         lambda: total_xp >= 100),
        ('pomodoro-5', 'Focus Master', 'Complete 5 Pomodoro sessions', '⏱️', 50,
         lambda: XPLog.objects.filter(user=user, reason='pomodoro').count() >= 5),
        ('flashcard-10', 'Card Sharp', 'Review 10 flashcards', '🃏', 50,
         lambda: XPLog.objects.filter(user=user, reason='flashcard').count() >= 10),
    ]

    for slug, name, desc, icon, xp_reward, condition in milestones:
        badge, _ = Badge.objects.get_or_create(
            slug=slug,
            defaults={'name': name, 'description': desc, 'icon': icon, 'xp_reward': xp_reward}
        )
        if not UserBadge.objects.filter(user=user, badge=badge).exists():
            if condition():
                UserBadge.objects.create(user=user, badge=badge)
                if xp_reward:
                    XPLog.objects.create(user=user, reason='streak_bonus', points=xp_reward)


@login_required
def progress(request):
    """Phase 5: Progress dashboard — streak, XP, badges, weekly stats."""
    from django.db.models import Sum, Count
    from datetime import date
    from .models import XPLog, StudyStreak, UserBadge, StudySession
    from .heatmap import activity_heatmap

    today = timezone.localdate()
    week_start = today - timedelta(days=today.weekday())  # Monday

    streak, _ = StudyStreak.objects.get_or_create(user=request.user)
    total_xp = XPLog.total_xp(request.user)
    badges = UserBadge.objects.filter(user=request.user).select_related('badge').order_by('-awarded_at')

    # Weekly study hours per course
    weekly_sessions = StudySession.objects.filter(
        user=request.user,
        date__gte=week_start,
    ).select_related('course')

    weekly_minutes = weekly_sessions.aggregate(total=Sum('duration_minutes'))['total'] or 0
    sessions_by_course = {}
    for s in weekly_sessions:
        name = s.course.name if s.course else 'General'
        sessions_by_course[name] = sessions_by_course.get(name, 0) + s.duration_minutes

    # Weekly counts
    pomodoro_count = StudySession.objects.filter(user=request.user, date__gte=week_start).count()
    tasks_done_week = Task.objects.filter(
        course__user=request.user, is_done=True,
        completed_at__gte=timezone.make_aware(datetime.combine(week_start, time.min)),
    ).count()
    flashcards_reviewed_week = XPLog.objects.filter(
        user=request.user, reason='flashcard', created_at__date__gte=week_start
    ).count()

    # Recent XP log
    recent_xp = XPLog.objects.filter(user=request.user)[:10]

    # XP level: every 200 XP = 1 level
    level = (total_xp // 200) + 1
    xp_in_level = total_xp % 200
    xp_to_next = 200

    context = {
        'streak': streak,
        'heatmap': activity_heatmap(request.user),
        'total_xp': total_xp,
        'level': level,
        'xp_in_level': xp_in_level,
        'xp_to_next': xp_to_next,
        'xp_pct': min(100, int(xp_in_level / xp_to_next * 100)),
        'badges': badges,
        'weekly_hours': round(weekly_minutes / 60, 1),
        'weekly_minutes': weekly_minutes,
        'pomodoro_count': pomodoro_count,
        'tasks_done_week': tasks_done_week,
        'flashcards_reviewed_week': flashcards_reviewed_week,
        'sessions_by_course': sessions_by_course,
        'recent_xp': recent_xp,
    }
    return render(request, 'planner/progress.html', context)



# ---------- Study insights ----------

@login_required
def weak_topics_view(request):
    from .study_insights import MIN_ANSWERED, MIN_REVIEWED_CARDS, WEAK_BELOW_PERCENT, weak_topics
    return render(request, 'planner/weak_topics.html', {
        'topics': weak_topics(request.user),
        'min_answered': MIN_ANSWERED, 'min_cards': MIN_REVIEWED_CARDS, 'threshold': WEAK_BELOW_PERCENT,
    })


@login_required
def revision_plan_view(request):
    from .study_insights import revision_plan
    return render(request, 'planner/revision_plan.html', revision_plan(request.user))


@login_required
def leaderboard(request):
    from .study_insights import weekly_leaderboard
    return render(request, 'planner/leaderboard.html', weekly_leaderboard(request.user))


@login_required
@require_POST
def leaderboard_visibility(request):
    from .models import StudyStreak
    streak, _ = StudyStreak.objects.get_or_create(user=request.user)
    streak.show_on_leaderboard = request.POST.get('show') == '1'
    streak.save(update_fields=['show_on_leaderboard'])
    messages.success(request, 'You are on the weekly leaderboard.' if streak.show_on_leaderboard else 'You are hidden from the weekly leaderboard.')
    return redirect('leaderboard')

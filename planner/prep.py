"""Exam Prep Hub: topic checklist, readiness score and a daily plan for one course."""
import math

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.db.models import Sum
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone

from .models import Course, CourseTopic, Flashcard, StudySession, Task

MAX_TOPICS = 80
TARGET_HOURS = 15


def readiness(course, user):
    """0-100 score from topics covered (50), hours studied for this course (30) and tasks done (20)."""
    topics = list(course.topics.all())
    topic_pct = (sum(t.done for t in topics) / len(topics)) if topics else 0
    minutes = StudySession.objects.filter(user=user, course=course).aggregate(m=Sum('duration_minutes'))['m'] or 0
    hours = minutes / 60
    hours_pct = min(1, hours / TARGET_HOURS)
    tasks = Task.objects.filter(course=course)
    total = tasks.count()
    task_pct = (tasks.filter(is_done=True).count() / total) if total else 0
    score = round(topic_pct * 50 + hours_pct * 30 + task_pct * 20)
    return {'score': score, 'topics_done': sum(t.done for t in topics), 'topics_total': len(topics),
            'hours': round(hours, 1), 'target_hours': TARGET_HOURS,
            'tasks_done': tasks.filter(is_done=True).count(), 'tasks_total': total}


def daily_plan(course, info, today=None):
    today = today or timezone.localdate()
    left = info['topics_total'] - info['topics_done']
    days = course.days_to_exam
    if days is None:
        return {'kind': 'no_date'}
    if days < 0:
        return {'kind': 'past'}
    if left == 0:
        return {'kind': 'covered', 'days': days}
    usable = max(1, days - (1 if days > 2 else 0))  # keep the last day for revision
    return {'kind': 'plan', 'days': days, 'left': left, 'per_day': math.ceil(left / usable),
            'revision_day': days > 2}


def materials(course, user):
    """CBT banks and library resources that match this course (by link or course code)."""
    from django.db.models import Q
    from resources.models import QuestionBank, Resource

    code = (course.code or '').strip()
    bank_q = Q(course=course)
    res_q = Q(pk__in=[])
    if code:
        bank_q |= Q(course_code__iexact=code)
        res_q = Q(course_code__iexact=code)
    banks = QuestionBank.objects.filter(bank_q).filter(Q(is_public=True) | Q(created_by=user)).distinct()[:5]
    resources = Resource.objects.filter(res_q).order_by('-download_count')[:5] if code else []
    return {'banks': banks, 'resources': resources}


def band(score):
    if score >= 80:
        return ('Exam ready', 'text-emerald-400')
    if score >= 55:
        return ('On track', 'text-amber-400')
    if score >= 25:
        return ('Getting there', 'text-orange-400')
    return ('Just starting', 'text-rose-400')


@login_required
def exam_prep(request, pk):
    course = get_object_or_404(Course, pk=pk, user=request.user)
    if request.method == 'POST':
        action = request.POST.get('action')
        if action == 'add':
            raw = request.POST.get('titles', '')
            titles = [t.strip()[:120] for t in raw.replace(',', '\n').split('\n') if t.strip()]
            room = MAX_TOPICS - course.topics.count()
            existing = set(course.topics.values_list('title', flat=True))
            fresh = []
            for t in titles:
                if t not in existing and t not in fresh:
                    fresh.append(t)
            fresh = fresh[:max(0, room)]
            CourseTopic.objects.bulk_create([CourseTopic(course=course, title=t) for t in fresh])
            messages.success(request, f'Added {len(fresh)} topic{"s" if len(fresh) != 1 else ""}.') if fresh else messages.info(request, 'No new topics added.')
        elif action in ('toggle', 'delete'):
            topic = get_object_or_404(CourseTopic, pk=request.POST.get('topic'), course=course)
            if action == 'toggle':
                topic.done = not topic.done
                topic.save(update_fields=['done'])
            else:
                topic.delete()
        return redirect('exam_prep', pk=course.pk)

    info = readiness(course, request.user)
    label, color = band(info['score'])
    due_cards = Flashcard.objects.filter(deck__course=course, next_review_date__lte=timezone.localdate()).count()
    return render(request, 'planner/exam_prep.html', {
        'course': course, 'topics': course.topics.all(), 'info': info, 'band': label, 'band_color': color,
        'plan': daily_plan(course, info), 'due_cards': due_cards, 'materials': materials(course, request.user),
    })

"""Activation funnel and retention for the admin analytics page."""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db.models import Exists, F, OuterRef
from django.db.models.functions import TruncDate
from django.utils import timezone


def activation_funnel(days=30):
    """Of the people who signed up in the last `days`, how many did each key thing?"""
    from planner.models import Course, Semester, StudySession, Task
    from .models import DailyActivity

    User = get_user_model()
    since = timezone.now() - timedelta(days=days)
    cohort = User.objects.filter(is_active=True, date_joined__gte=since)
    total = cohort.count()
    cohort_ids = cohort.values('pk')

    def distinct_users(qs, field):
        return qs.filter(**{f'{field}__in': cohort_ids}).values(field).distinct().count()

    came_back = (
        DailyActivity.objects.filter(user__in=cohort_ids)
        .annotate(joined=TruncDate('user__date_joined'))
        .filter(date__gt=F('joined')).values('user').distinct().count()
    )
    steps = [
        ('Signed up', total),
        ('Added a real course', distinct_users(Course.objects.exclude(code='DEMO 101'), 'user')),
        ('Added a task', distinct_users(Task.objects.exclude(course__code='DEMO 101'), 'course__user')),
        ('Did a focus session', distinct_users(StudySession.objects.all(), 'user')),
        ('Tracked their CGPA', distinct_users(Semester.objects.all(), 'user')),
        ('Came back on another day', came_back),
    ]
    return [{'label': label, 'count': n, 'pct': round(n * 100 / total) if total else 0} for label, n in steps]


def week_one_retention(days_back=30):
    """Share of people who signed up 8 to `days_back` days ago and used the app again within 7 days."""
    from .models import DailyActivity

    User = get_user_model()
    now = timezone.now()
    cohort = User.objects.filter(is_active=True, date_joined__lte=now - timedelta(days=8),
                                 date_joined__gte=now - timedelta(days=days_back))
    joined = TruncDate('date_joined')
    returned = DailyActivity.objects.filter(
        user=OuterRef('pk'), date__gt=OuterRef('joined_day'),
        date__lte=OuterRef('joined_day') + timedelta(days=7))
    rows = cohort.annotate(joined_day=joined).annotate(back=Exists(returned))
    total = rows.count()
    back = rows.filter(back=True).count()
    return {'total': total, 'returned': back, 'pct': round(back * 100 / total) if total else None}

"""The Sunday weekly summary email: this week's study, what is due next week, and an invite nudge.

Sent only to students who opted in to study emails (the same switch as the daily email, so the
one-click unsubscribe covers both) and who either did something this week or have something due,
so it never becomes noise. Triggered by .github/workflows/weekly-summary.yml calling
/cron/weekly-summary/, or manually with `python manage.py send_weekly_summary`.
"""
import logging
import time
from datetime import timedelta

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from django.urls import reverse
from django.utils import timezone

from .emails import _site_url
from .models import Profile

logger = logging.getLogger(__name__)


def build_weekly_context(user, today=None):
    from planner.models import Flashcard, Task
    from planner.today import week_summary

    today = today or timezone.localdate()
    # The auto-created demo course is onboarding scenery, not the student's real work.
    open_tasks = (Task.objects.filter(course__user=user, is_done=False).exclude(course__code='DEMO 101')
                  .select_related('course'))
    next_week = list(open_tasks.filter(due_date__gte=today, due_date__lte=today + timedelta(days=7)).order_by('due_date')[:6])
    overdue = open_tasks.filter(due_date__lt=today).count()
    return {
        'name': (user.first_name or user.get_username()).strip(),
        'week': week_summary(user),
        'next_week': next_week,
        'overdue': overdue,
        'cards_due': Flashcard.objects.filter(deck__course__user=user, next_review_date__lte=today).count(),
    }


def has_something(ctx):
    w = ctx['week']
    return bool(w['hours'] or w['tasks_done'] or ctx['next_week'] or ctx['overdue'])


def build_weekly_message(profile, ctx, request=None):
    site = _site_url(request)
    unsubscribe = site + reverse('digest_unsubscribe', args=[profile.ensure_digest_token()])
    ctx = {
        **ctx, 'site': site,
        'dashboard_url': site + reverse('dashboard'),
        'share_url': site + reverse('share_week'),
        'unsubscribe_url': unsubscribe,
    }
    w = ctx['week']
    subject = f"Your StudyFlow week: {w['hours']:g}h studied, {w['tasks_done']} task{'s' if w['tasks_done'] != 1 else ''} done"
    msg = EmailMultiAlternatives(
        subject=subject,
        body=render_to_string('accounts/weekly_summary.txt', ctx),
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[profile.user.email],
        headers={'List-Unsubscribe': f'<{unsubscribe}>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'},
    )
    msg.attach_alternative(render_to_string('accounts/weekly_summary.html', ctx), 'text/html')
    return msg


def send_weekly_summary(now=None, time_budget=45.0, request=None):
    """Safe to call repeatedly: stops before the time budget runs out, and a student is emailed at most once a week."""
    now = now or timezone.now()
    today = timezone.localdate(now)
    recently = now - timedelta(days=5)
    profiles = (
        Profile.objects.filter(daily_digest=True, user__is_active=True)
        .exclude(user__email='')
        .exclude(last_weekly_at__gte=recently)
        .select_related('user').order_by('id')
    )
    started = time.monotonic()
    sent = skipped = failed = 0
    stopped_early = False
    for profile in profiles:
        if time.monotonic() - started > time_budget:
            stopped_early = True
            break
        ctx = build_weekly_context(profile.user, today)
        if not has_something(ctx):
            skipped += 1
            profile.last_weekly_at = now
            profile.save(update_fields=['last_weekly_at'])
            continue
        try:
            build_weekly_message(profile, ctx, request).send()
        except Exception:
            failed += 1
            logger.exception('Weekly summary failed for user %s', profile.user_id)
            continue
        profile.last_weekly_at = now
        profile.save(update_fields=['last_weekly_at'])
        sent += 1
    return {'sent': sent, 'skipped_nothing_to_report': skipped, 'failed': failed, 'more_to_send': stopped_early}

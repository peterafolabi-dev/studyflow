"""Full-platform analytics for the staff dashboard.

Everything here is read-only aggregation. `platform_analytics(days)` returns one dict the
template renders; every section is computed defensively so one empty table never breaks the page.
"""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db.models import Avg, Count, F, Q, Sum
from django.db.models.functions import ExtractHour, ExtractWeekDay, TruncDate
from django.utils import timezone

RANGES = (7, 30, 90)
WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']


def _pct_change(now, before):
    if not before:
        return None if not now else 100
    return round((now - before) * 100 / before)


def _bars(values):
    peak = max([v for v in values] + [1])
    return [round(v * 100 / peak) for v in values]


def _metric(label, now, before, icon='', suffix=''):
    return {'label': label, 'icon': icon, 'value': now, 'before': before,
            'delta': _pct_change(now, before), 'suffix': suffix}


def _counts(period_start, period_end):
    """Raw activity counts between two dates (inclusive start, exclusive end)."""
    from community.models import ChatMessage, DirectMessage, Post, Thread
    from planner.models import GameScore, StudySession, XPLog
    from resources.models import Resource, TestAttempt
    from accounts.models import DailyActivity

    User = get_user_model()
    xp = XPLog.objects.filter(created_at__date__gte=period_start, created_at__date__lt=period_end)
    minutes = StudySession.objects.filter(date__gte=period_start, date__lt=period_end).aggregate(m=Sum('duration_minutes'))['m'] or 0
    return {
        'signups': User.objects.filter(date_joined__date__gte=period_start, date_joined__date__lt=period_end).count(),
        'active': DailyActivity.objects.filter(date__gte=period_start, date__lt=period_end, user__is_active=True).values('user').distinct().count(),
        'sessions': StudySession.objects.filter(date__gte=period_start, date__lt=period_end).count(),
        'hours': round(minutes / 60, 1),
        'tasks': xp.filter(reason='task_done').count(),
        'flashcards': xp.filter(reason='flashcard').count(),
        'quizzes': xp.filter(reason='quiz_done').count(),
        'games': GameScore.objects.filter(created_at__date__gte=period_start, created_at__date__lt=period_end).count(),
        'tests': TestAttempt.objects.filter(is_completed=True, completed_at__date__gte=period_start, completed_at__date__lt=period_end).count(),
        'chat': ChatMessage.objects.filter(created_at__date__gte=period_start, created_at__date__lt=period_end, is_deleted=False).count(),
        'dms': DirectMessage.objects.filter(created_at__date__gte=period_start, created_at__date__lt=period_end).count(),
        'forum': Post.objects.filter(created_at__date__gte=period_start, created_at__date__lt=period_end).count()
                 + Thread.objects.filter(created_at__date__gte=period_start, created_at__date__lt=period_end).count(),
        'uploads': Resource.objects.filter(created_at__date__gte=period_start, created_at__date__lt=period_end).count(),
        'xp': xp.aggregate(t=Sum('points'))['t'] or 0,
    }


def _series(days, today):
    from accounts.models import DailyActivity

    User = get_user_model()
    start = today - timedelta(days=days - 1)
    dau = dict(DailyActivity.objects.filter(date__gte=start, user__is_active=True)
               .values('date').annotate(c=Count('user', distinct=True)).values_list('date', 'c'))
    joined = dict(User.objects.filter(date_joined__date__gte=start)
                  .annotate(day=TruncDate('date_joined')).values('day').annotate(c=Count('id')).values_list('day', 'c'))
    rows = []
    for i in range(days):
        d = start + timedelta(days=i)
        rows.append({'day': d, 'active': dau.get(d, 0), 'signups': joined.get(d, 0)})
    for key in ('active', 'signups'):
        for row, pct in zip(rows, _bars([r[key] for r in rows])):
            row[key + '_pct'] = pct
    return rows


def _weekly(today, weeks=8):
    """Last `weeks` calendar weeks (Mon-Sun), newest last."""
    this_monday = today - timedelta(days=today.weekday())
    out = []
    for i in range(weeks - 1, -1, -1):
        start = this_monday - timedelta(weeks=i)
        c = _counts(start, start + timedelta(days=7))
        c['start'] = start
        c['current'] = i == 0
        out.append(c)
    for key in ('active', 'hours', 'tasks', 'flashcards', 'tests', 'chat'):
        for row, pct in zip(out, _bars([r[key] for r in out])):
            row[key + '_pct'] = pct
    return out


def _when_active(since):
    """Hour-of-day and weekday distribution (Lagos time) from logins plus XP events."""
    from accounts.models import LoginRecord
    from planner.models import XPLog

    hours = [0] * 24
    wdays = [0] * 7
    for qs in (LoginRecord.objects.filter(timestamp__gte=since).values('timestamp'),
               XPLog.objects.filter(created_at__gte=since).values('created_at')):
        field = 'timestamp' if qs.model is LoginRecord else 'created_at'
        for row in (qs.annotate(h=ExtractHour(field), w=ExtractWeekDay(field)).values('h', 'w').annotate(c=Count('id'))):
            hours[row['h']] += row['c']
            wdays[(row['w'] + 5) % 7] += row['c']  # Django: 1=Sunday -> index 6
    hp, wp = _bars(hours), _bars(wdays)
    peak_h = hours.index(max(hours)) if any(hours) else None
    peak_w = wdays.index(max(wdays)) if any(wdays) else None
    return {
        'hours': [{'label': f'{h:02d}', 'count': hours[h], 'pct': hp[h]} for h in range(24)],
        'weekdays': [{'label': WEEKDAYS[i], 'count': wdays[i], 'pct': wp[i]} for i in range(7)],
        'peak_hour': None if peak_h is None else f'{peak_h:02d}:00-{(peak_h + 1) % 24:02d}:00',
        'peak_weekday': None if peak_w is None else WEEKDAYS[peak_w],
    }


def _leaderboards(today):
    from planner.models import GameScore, StudySession, StudyStreak, XPLog

    User = get_user_model()
    week_start = today - timedelta(days=today.weekday())
    hidden = set(StudyStreak.objects.filter(show_on_leaderboard=False).values_list('user_id', flat=True))

    def names(ids):
        return dict(User.objects.filter(pk__in=ids).values_list('pk', 'username'))

    def build(qs, key, fmt=lambda v: v, limit=10):
        rows = list(qs[:limit])
        n = names([r['user_id'] for r in rows])
        return [{'rank': i, 'username': n.get(r['user_id'], '?'), 'value': fmt(r[key]),
                 'hidden': r['user_id'] in hidden} for i, r in enumerate(rows, start=1)]

    week_xp = XPLog.objects.filter(created_at__date__gte=week_start).values('user_id').annotate(v=Sum('points')).order_by('-v', 'user_id')
    all_xp = XPLog.objects.values('user_id').annotate(v=Sum('points')).order_by('-v', 'user_id')
    study = (StudySession.objects.filter(date__gte=week_start).values('user_id')
             .annotate(v=Sum('duration_minutes')).order_by('-v', 'user_id'))
    streaks = StudyStreak.objects.filter(longest_streak__gt=0).values('user_id').annotate(v=F('longest_streak')).order_by('-v', 'user_id')
    games = GameScore.objects.values('user_id').annotate(v=Count('id')).order_by('-v', 'user_id')
    return {
        'week_start': week_start,
        'xp_week': build(week_xp, 'v'),
        'xp_all': build(all_xp, 'v'),
        'study_week': build(study, 'v', lambda m: f'{round(m / 60, 1)} h'),
        'streaks': build(streaks, 'v', lambda v: f'{v} days'),
        'games': build(games, 'v', lambda v: f'{v} plays'),
        'participants_week': week_xp.count(),
    }


def _audience(since):
    from accounts.models import DailyActivity, Profile

    active_ids = DailyActivity.objects.filter(date__gte=since, user__is_active=True).values('user')
    profiles = Profile.objects.filter(user__in=active_ids)

    def top(field, limit=8, label=lambda v: v):
        rows = list(profiles.exclude(**{field: ''} if field != 'level' else {'level__isnull': True})
                    .values(field).annotate(c=Count('id')).order_by('-c')[:limit])
        pcts = _bars([r['c'] for r in rows])
        return [{'label': label(r[field]), 'count': r['c'], 'pct': p} for r, p in zip(rows, pcts)]

    return {
        'universities': top('university'),
        'levels': top('level', label=lambda v: f'Level {v}'),
        'departments': top('department'),
        'total': profiles.count(),
    }


def _devices(since):
    from accounts.models import LoginRecord

    qs = LoginRecord.objects.filter(timestamp__gte=since)
    total = qs.count()
    mobile = qs.filter(Q(user_agent__icontains='mobile') | Q(user_agent__icontains='android') | Q(user_agent__icontains='iphone')).count()
    google = qs.filter(login_method__icontains='google').count()
    def pct(n):
        return round(n * 100 / total) if total else 0
    return {'total': total, 'mobile': mobile, 'mobile_pct': pct(mobile), 'desktop_pct': 100 - pct(mobile) if total else 0,
            'google': google, 'google_pct': pct(google), 'password_pct': 100 - pct(google) if total else 0}


def _content(since):
    from community.models import Thread
    from resources.models import QuestionBank, Resource, TestAttempt

    top_resources = list(Resource.objects.filter(download_count__gt=0).order_by('-download_count')[:8]
                         .values('title', 'course_code', 'resource_type', 'download_count'))
    by_type = list(Resource.objects.values('resource_type').annotate(c=Count('id'), d=Sum('download_count')).order_by('-c'))
    labels = dict(Resource.TYPE_CHOICES)
    for r in by_type:
        r['label'] = labels.get(r['resource_type'], r['resource_type'])
        r['d'] = r['d'] or 0
    banks = list(TestAttempt.objects.filter(is_completed=True, completed_at__gte=since, total_questions__gt=0)
                 .values('bank__title').annotate(attempts=Count('id'), avg=Avg(F('score') * 100.0 / F('total_questions')))
                 .order_by('-attempts')[:8])
    for b in banks:
        b['avg'] = round(b['avg'] or 0)
    threads = list(Thread.objects.filter(posts__created_at__gte=since).annotate(n=Count('posts', filter=Q(posts__created_at__gte=since)))
                   .order_by('-n')[:6].values('title', 'course_code', 'n'))
    return {'top_resources': top_resources, 'by_type': by_type, 'banks': banks, 'threads': threads,
            'total_resources': Resource.objects.count(), 'total_downloads': Resource.objects.aggregate(t=Sum('download_count'))['t'] or 0}


def platform_analytics(days=30, today=None):
    if days not in RANGES:
        days = 30
    today = today or timezone.localdate()
    start = today - timedelta(days=days - 1)
    prev_start = start - timedelta(days=days)
    now_c = _counts(start, today + timedelta(days=1))
    prev_c = _counts(prev_start, start)
    User = get_user_model()
    total_users = User.objects.filter(is_active=True).count()
    from accounts.presence import active_user_count
    dau, mau = active_user_count(1), active_user_count(30)
    kpis = [
        _metric('New signups', now_c['signups'], prev_c['signups'], '🆕'),
        _metric('Active students', now_c['active'], prev_c['active'], '👥'),
        _metric('Study hours', now_c['hours'], prev_c['hours'], '⏱️'),
        _metric('Pomodoro sessions', now_c['sessions'], prev_c['sessions'], '🍅'),
        _metric('Tasks completed', now_c['tasks'], prev_c['tasks'], '✅'),
        _metric('Flashcard reviews', now_c['flashcards'], prev_c['flashcards'], '🃏'),
        _metric('CBT tests taken', now_c['tests'], prev_c['tests'], '📝'),
        _metric('Chat messages', now_c['chat'], prev_c['chat'], '💬'),
        _metric('Game plays', now_c['games'], prev_c['games'], '🎮'),
        _metric('Forum posts', now_c['forum'], prev_c['forum'], '🗣️'),
        _metric('Resources uploaded', now_c['uploads'], prev_c['uploads'], '📚'),
        _metric('XP earned', now_c['xp'], prev_c['xp'], '⭐'),
    ]
    since_dt = timezone.now() - timedelta(days=days)
    series = _series(days, today)
    return {
        'days': days, 'ranges': RANGES, 'start': start, 'today': today,
        'total_users': total_users, 'dau': dau, 'mau': mau,
        'stickiness': round(dau * 100 / mau) if mau else 0,
        'kpis': kpis, 'counts': now_c, 'series': series,
        'weekly': _weekly(today), 'when': _when_active(since_dt),
        'boards': _leaderboards(today), 'audience': _audience(start),
        'devices': _devices(since_dt), 'content': _content(since_dt),
    }


def series_csv(data):
    import csv
    import io
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(['date', 'active_students', 'signups'])
    for r in data['series']:
        w.writerow([r['day'].isoformat(), r['active'], r['signups']])
    return buf.getvalue()

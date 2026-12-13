"""Study activity heatmap (GitHub-style) and XP level helper."""
from datetime import timedelta

from django.db.models import Count, Sum
from django.utils import timezone

XP_PER_LEVEL = 200


def level_info(total_xp):
    level = total_xp // XP_PER_LEVEL + 1
    into = total_xp % XP_PER_LEVEL
    return {'level': level, 'xp_in_level': into, 'xp_to_next': XP_PER_LEVEL - into,
            'pct': int(into * 100 / XP_PER_LEVEL), 'total_xp': total_xp}


def _bucket(score):
    if score <= 0:
        return 0
    if score < 3:
        return 1
    if score < 6:
        return 2
    if score < 10:
        return 3
    return 4


def activity_heatmap(user, weeks=26, today=None):
    """Columns are weeks (Mon-Sun), oldest first. Score = XP events + study minutes / 15."""
    from .models import StudySession, XPLog

    today = today or timezone.localdate()
    first_monday = today - timedelta(days=today.weekday()) - timedelta(weeks=weeks - 1)
    events = dict(XPLog.objects.filter(user=user, created_at__date__gte=first_monday)
                  .values('created_at__date').annotate(c=Count('id')).values_list('created_at__date', 'c'))
    minutes = dict(StudySession.objects.filter(user=user, date__gte=first_monday)
                   .values('date').annotate(m=Sum('duration_minutes')).values_list('date', 'm'))
    columns, active_days, total_minutes = [], 0, 0
    for w in range(weeks):
        col = []
        for d in range(7):
            day = first_monday + timedelta(weeks=w, days=d)
            if day > today:
                col.append({'date': day, 'level': None, 'tip': ''})
                continue
            m = minutes.get(day, 0) or 0
            e = events.get(day, 0)
            level = _bucket(e + m / 15)
            if level:
                active_days += 1
            total_minutes += m
            tip = f"{day:%a %d %b}: " + (f"{e} actions, {m} min studied" if level else "no activity")
            col.append({'date': day, 'level': level, 'tip': tip})
        columns.append(col)
    last = None
    out = []
    for col in columns:
        label = f"{col[0]['date']:%b}"
        out.append({'label': label if label != last else '', 'cells': col})
        last = label
    return {'columns': out, 'active_days': active_days,
            'hours': round(total_minutes / 60, 1), 'weeks': weeks}

"""StudyFlow Wrapped: a look back at the last 90 days, as story slides plus a shareable picture.

Computed on demand for the logged-in student only; nothing is stored or public.
"""
import io
from datetime import timedelta
from urllib.parse import quote

from django.contrib.auth.decorators import login_required
from django.db.models import Count, Sum
from django.db.models.functions import ExtractHour, ExtractWeekDay
from django.http import HttpResponse
from django.shortcuts import render
from django.utils import timezone
from PIL import Image, ImageDraw

from .referrals import invite_url
from .share import W, H, _centered, _font

DAYS = 90
WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']


def _hour_label(h):
    return f"{h % 12 or 12} {'AM' if h < 12 else 'PM'}"


def wrapped_stats(user, today=None):
    from campus_life import ops
    from planner.models import StudySession, StudyStreak, XPLog
    from resources.models import TestAttempt

    today = today or timezone.localdate()
    since = today - timedelta(days=DAYS - 1)
    sessions = StudySession.objects.filter(user=user, date__gte=since)
    minutes = sessions.aggregate(m=Sum('duration_minutes'))['m'] or 0
    xp = XPLog.objects.filter(user=user, created_at__date__gte=since)
    top_course = (sessions.exclude(course__isnull=True).values('course__name', 'course__code')
                  .annotate(m=Sum('duration_minutes')).order_by('-m').first())
    # Real activity days, not the signup-created demo course
    days = set(sessions.values_list('date', flat=True)) | set(xp.values_list('created_at__date', flat=True))
    wd = xp.annotate(w=ExtractWeekDay('created_at')).values('w').annotate(c=Count('id')).order_by('-c').first()
    hr = xp.annotate(h=ExtractHour('created_at')).values('h').annotate(c=Count('id')).order_by('-c').first()
    streak = StudyStreak.objects.filter(user=user).first()
    total_xp = ops.total_xp(user)
    rank = ops.rank_info(total_xp)
    has_data = bool(minutes or xp.exists())
    return {
        'days': DAYS, 'has_data': has_data, 'hours': round(minutes / 60, 1), 'sessions': sessions.count(),
        'tasks': xp.filter(reason='task_done').count(), 'cards': xp.filter(reason='flashcard').count(),
        'tests': TestAttempt.objects.filter(user=user, is_completed=True, completed_at__date__gte=since).count(),
        'active_days': len(days), 'longest_streak': getattr(streak, 'longest_streak', 0) or 0,
        'top_course': (top_course['course__code'] or top_course['course__name']) if top_course else None,
        'top_course_hours': round(top_course['m'] / 60, 1) if top_course else 0,
        'best_weekday': WEEKDAYS[(wd['w'] + 5) % 7] if wd else None,
        'best_hour': _hour_label(hr['h']) if hr else None,
        'rank': rank['name'], 'rank_glyph': rank['glyph'], 'xp': total_xp,
    }


def render_wrapped_card(name, s, domain):
    top, bottom = (190, 24, 93), (30, 27, 75)
    img = Image.new('RGB', (W, H), bottom)
    draw = ImageDraw.Draw(img)
    for y in range(H):
        t = y / (H - 1)
        draw.line([(0, y), (W, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    _centered(draw, 80, 'StudyFlow Wrapped', _font(64), (253, 186, 116))
    _centered(draw, 175, f"{name[:22]}'s last {s['days']} days", _font(60), (255, 255, 255))
    rows = [(f"{s['hours']:g}", 'hours studied'), (str(s['tasks']), 'tasks finished'),
            (str(s['cards']), 'flashcards reviewed'), (str(s['active_days']), 'active days'),
            (str(s['longest_streak']), 'day best streak')]
    overlay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for i in range(5):
        top_y = 300 + 150 * i
        od.rounded_rectangle([110, top_y, W - 110, top_y + 128], radius=30, fill=(255, 255, 255, 30), outline=(253, 186, 116, 255), width=3)
    img = Image.alpha_composite(img.convert('RGBA'), overlay).convert('RGB')
    draw = ImageDraw.Draw(img)
    for i, (big, label) in enumerate(rows):
        y = 300 + 150 * i
        draw.text((150, y + 10), big, font=_font(96), fill=(255, 255, 255))
        box = draw.textbbox((0, 0), big, font=_font(96))
        draw.text((150 + (box[2] - box[0]) + 30, y + 50), label, font=_font(44), fill=(254, 215, 170))
    if s['top_course']:
        _centered(draw, 1090, f"Top course: {s['top_course']}", _font(48), (255, 255, 255))
    _centered(draw, 1160, f"Rank: {s['rank']}", _font(48), (253, 186, 116))
    _centered(draw, 1250, f'Join me on {domain}', _font(44), (255, 255, 255))
    _centered(draw, 1305, 'Free study app for university students', _font(30), (254, 215, 170))
    out = io.BytesIO()
    img.save(out, 'PNG', optimize=True)
    return out.getvalue()


def _name(user):
    return (user.first_name or user.get_username()).strip() or 'My'


@login_required
def wrapped_png(request):
    resp = HttpResponse(render_wrapped_card(_name(request.user), wrapped_stats(request.user), request.get_host()),
                        content_type='image/png')
    resp['Cache-Control'] = 'private, no-store'
    resp['Content-Disposition'] = 'inline; filename="my-studyflow-wrapped.png"'
    return resp


@login_required
def wrapped(request):
    s = wrapped_stats(request.user)
    link = invite_url(request, request.user.profile)
    text = (f"My StudyFlow Wrapped: {s['hours']:g} hours studied, {s['tasks']} tasks finished, "
            f"{s['active_days']} active days in the last {s['days']} days. Join me, it's free: {link}")
    return render(request, 'accounts/wrapped.html', {'s': s, 'whatsapp_url': 'https://wa.me/?text=' + quote(text)})

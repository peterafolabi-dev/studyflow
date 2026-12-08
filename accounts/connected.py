"""The Connected hub, the live Google Calendar feed, and the Help center."""
import secrets

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.http import Http404, HttpResponse
from django.shortcuts import redirect, render
from django.urls import reverse
from django.views.decorators.http import require_POST

from .models import Profile

FAQ = [
    ("I'm new. Where do I start?",
     "Open the Dashboard and follow the Account Setup steps. First add your courses, because tasks, flashcards and your weekly plan all hang off them."),
    ("How do I get deadlines into Google Calendar?",
     "Open Connected and press Subscribe in Google Calendar. After that every task and class you add shows up there by itself, usually within a few hours. For one task, use the 📅 link on it."),
    ("Where do I see how I'm doing?",
     "My Progress shows study time and streaks, the CGPA tracker shows your grades, and the Leaderboard shows how you rank."),
    ("Something is broken or confusing.",
     "Tell us below, or press the star button on any page. We read every message and reply in My feedback."),
    ("Someone is behaving badly in chat or on a thread.",
     "Use the report option on the message or thread. If you can't find it, send us a note below with the person's username and what happened."),
    ("How do I delete my account or download my data?",
     "Profile has both: Export my data and Delete account. Deleting removes your data."),
    ("Is StudyFlow really free?",
     "Yes. It is free for students."),
]

MAP = [
    ("☀️ Today", "today", "Classes, deadlines and cards due today, with one-tap attendance."),
    ("📚 Courses", "course_list", "Your courses. Tasks, notes and flashcards belong to a course."),
    ("✅ Tasks", "task_list", "Deadlines from every course. Feeds the weekly plan and your calendar."),
    ("🗓️ Timetable", "timetable", "Lectures and exams. Feeds the weekly plan and your calendar."),
    ("🃏 Flashcards", "flashcards", "Spaced-repetition review. Cards come from your courses."),
    ("🎧 Study Room", "study_room", "Focus timer. Sessions count toward My Progress and your streak."),
    ("🎯 CGPA", "cgpa_tracker", "Grades by semester, and what you need to hit your target."),
    ("🏛️ Campus Hub", "campus_hub", "Power, notices, events, lodges, marketplace and emergency numbers."),
    ("💬 Community", "thread_list", "Ask and answer questions. Study buddies and messages live here."),
]


def get_token(profile):
    if not profile.calendar_token:
        profile.calendar_token = secrets.token_hex(16)
        profile.save(update_fields=['calendar_token'])
    return profile.calendar_token


def calendar_feed(request, token):
    """Public, secret-URL feed so Google Calendar can subscribe. Read-only: tasks and weekly classes."""
    from planner.ics import build_calendar
    if len(token) < 20:
        raise Http404
    profile = Profile.objects.filter(calendar_token=token).select_related('user').first()
    if profile is None:
        raise Http404
    resp = HttpResponse(build_calendar(profile.user, include_timetable=True, name='StudyFlow'),
                        content_type='text/calendar; charset=utf-8')
    resp['Cache-Control'] = 'private, max-age=900'
    resp['X-Robots-Tag'] = 'noindex'
    return resp


@login_required
def connected(request):
    from allauth.socialaccount.models import SocialAccount
    from planner.models import Course, Flashcard, Semester, StudySession, Task, TimetableEntry
    user = request.user
    token = get_token(user.profile)
    feed_path = reverse('calendar_feed', args=[token])
    https_feed = request.build_absolute_uri(feed_path).replace('http://', 'https://', 1) if not request.get_host().startswith(('localhost', '127.')) else request.build_absolute_uri(feed_path)
    webcal = https_feed.split('://', 1)[1]
    google_account = SocialAccount.objects.filter(user=user, provider='google').first()
    counts = {
        'courses': Course.objects.filter(user=user).count(),
        'tasks': Task.objects.filter(course__user=user, is_done=False).count(),
        'classes': TimetableEntry.objects.filter(user=user).count(),
        'cards': Flashcard.objects.filter(deck__course__user=user).count(),
        'sessions': StudySession.objects.filter(user=user).count(),
        'semesters': Semester.objects.filter(user=user).count(),
    }
    return render(request, 'accounts/connected.html', {
        'google_account': google_account,
        'feed_url': https_feed,
        'google_subscribe_url': 'https://calendar.google.com/calendar/r?cid=' + 'webcal://' + webcal,
        'webcal_url': 'webcal://' + webcal,
        'counts': counts,
        'sitemap': [(label, reverse(name), text) for label, name, text in MAP],
    })


@login_required
@require_POST
def calendar_reset(request):
    profile = request.user.profile
    profile.calendar_token = secrets.token_hex(16)
    profile.save(update_fields=['calendar_token'])
    messages.success(request, 'New calendar link created. The old one has stopped working, so subscribe again in Google Calendar.')
    return redirect('connected')


def help_center(request):
    from community.models import Feedback
    if request.method == 'POST':
        if not request.user.is_authenticated:
            return redirect(f"{reverse('login')}?next={reverse('help_center')}")
        message = request.POST.get('message', '').strip()[:1000]
        try:
            rating = int(request.POST.get('rating', 3))
        except ValueError:
            rating = 3
        rating = min(5, max(1, rating))
        if not message:
            messages.error(request, 'Please write what happened so we can help.')
            return redirect('help_center')
        Feedback.objects.create(user=request.user, rating=rating, message=message, page='/help/')
        messages.success(request, 'Got it. We read every message and will reply in My feedback.')
        return redirect('my_feedback')
    return render(request, 'accounts/help.html', {
        'faq': FAQ,
        'sitemap': [(label, reverse(name), text) for label, name, text in MAP],
    })


def cron_weekly_summary(request):
    """Called each Sunday by the GitHub Actions workflow with `Authorization: Bearer <CRON_SECRET>`."""
    import hmac
    from django.conf import settings
    from django.http import JsonResponse
    from .weekly import send_weekly_summary
    secret = getattr(settings, 'CRON_SECRET', '')
    if not secret:
        return JsonResponse({'error': 'CRON_SECRET is not configured'}, status=503)
    if not hmac.compare_digest(request.headers.get('Authorization', '').encode(), f'Bearer {secret}'.encode()):
        return JsonResponse({'error': 'unauthorized'}, status=401)
    return JsonResponse(send_weekly_summary(request=request))

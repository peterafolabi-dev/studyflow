"""Seed a demo student and screenshot the key pages (used by the 'UI screenshots' workflow).

Usage: python scripts/ci_screenshots.py OUTPUT_DIR   (server must be running on 127.0.0.1:8000)
"""
import os
import sys

import django

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'studyflow.settings')
django.setup()

from datetime import timedelta  # noqa: E402

from django.contrib.auth import get_user_model  # noqa: E402
from django.utils import timezone  # noqa: E402

from planner.models import Course, Flashcard, FlashcardDeck, StudySession, Task, XPLog  # noqa: E402

BASE = 'http://127.0.0.1:8000'
PAGES = [('dashboard', '/'), ('today', '/today/'), ('progress', '/progress/'), ('exam-target', '/exam-target/'),
         ('connected', '/connected/'), ('courses', '/courses/'), ('analytics', '/analytics/'), ('campus-ops', '/campus-life/'), ('wrapped', '/accounts/wrapped/'), ('squads', '/squads/')]


def seed():
    User = get_user_model()
    u, _ = User.objects.get_or_create(username='ci_demo', defaults={'email': 'ci@example.com', 'is_staff': True})
    u.is_staff = True
    u.set_password('Ci-demo-pass-123')
    u.save()
    today = timezone.localdate()
    if not Course.objects.filter(user=u).exclude(code='DEMO 101').exists():  # signup auto-creates a demo course
        c1 = Course.objects.create(user=u, name='Calculus I', code='MTH 101', exam_date=today + timedelta(days=9))
        c2 = Course.objects.create(user=u, name='Physics I', code='PHY 101', exam_date=today + timedelta(days=16))
        Task.objects.create(course=c1, title='Problem set 3', due_date=today + timedelta(days=1))
        Task.objects.create(course=c2, title='Lab report', due_date=today + timedelta(days=3))
        deck = FlashcardDeck.objects.create(course=c1, title='Limits')
        for i in range(4):
            Flashcard.objects.create(deck=deck, front=f'Q{i}', back=f'A{i}', next_review_date=today)
        for d in range(0, 40, 2):
            s = StudySession.objects.create(user=u, course=c1, duration_minutes=25 + d)
            StudySession.objects.filter(pk=s.pk).update(date=today - timedelta(days=d))
            XPLog.objects.create(user=u, reason='pomodoro', points=10)
    return u


def main(out):
    from playwright.sync_api import sync_playwright
    os.makedirs(out, exist_ok=True)
    seed()
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={'width': 1280, 'height': 900})
        pg.goto(BASE + '/accounts/login/')
        pg.fill('input[name=login], input[name=username]', 'ci_demo')
        pg.fill('input[type=password]', 'Ci-demo-pass-123')
        pg.keyboard.press('Enter')
        pg.wait_for_timeout(2500)
        pg.screenshot(path=f'{out}/after-login.png')
        with open(f'{out}/debug.txt', 'w') as fh:
            fh.write(pg.url + '\n' + pg.inner_text('body')[:1500])
        for name, path in PAGES:
            pg.goto(BASE + path)
            pg.wait_for_timeout(1000)
            pg.evaluate("var t=document.getElementById('welcome-tour'); if(t) t.style.display='none'")
            pg.screenshot(path=f'{out}/{name}.png', full_page=True)
        phone = b.new_page(viewport={'width': 390, 'height': 800}, device_scale_factor=2)
        phone.goto(BASE + '/accounts/login/')
        phone.fill('input[name=login], input[name=username]', 'ci_demo')
        phone.fill('input[type=password]', 'Ci-demo-pass-123')
        phone.keyboard.press('Enter')
        phone.wait_for_timeout(2500)
        for name, path in (('mobile-dashboard', '/'), ('mobile-today', '/today/'), ('mobile-campus-ops', '/campus-life/')):
            phone.goto(BASE + path)
            phone.wait_for_timeout(1000)
            phone.evaluate("var t=document.getElementById('welcome-tour'); if(t) t.style.display='none'")
            phone.screenshot(path=f'{out}/{name}.png', full_page=True)
        b.close()


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'screenshots-out')

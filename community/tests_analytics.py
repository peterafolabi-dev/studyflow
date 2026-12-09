from datetime import timedelta

from django.contrib.auth.models import User
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from accounts.models import DailyActivity, LoginRecord
from community.analytics import platform_analytics
from community.models import ChatMessage
from planner.models import StudySession, XPLog


class AnalyticsTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user('boss', password='pw12345!x', is_staff=True)
        self.s = User.objects.create_user('stud', password='pw12345!x')
        today = timezone.localdate()
        DailyActivity.objects.create(user=self.s, date=today)
        StudySession.objects.create(user=self.s, duration_minutes=90)
        XPLog.objects.create(user=self.s, reason='task_done', points=15)
        ChatMessage.objects.create(user=self.s, text='hi')
        LoginRecord.objects.create(user=self.s, user_agent='Mozilla Android Mobile', login_method='google')

    def test_numbers(self):
        d = platform_analytics(30)
        k = {x['label']: x['value'] for x in d['kpis']}
        self.assertEqual(k['Study hours'], 1.5)
        self.assertEqual(k['Tasks completed'], 1)
        self.assertEqual(k['Chat messages'], 1)
        self.assertEqual(d['boards']['xp_week'][0]['username'], 'stud')
        self.assertEqual(d['devices']['mobile_pct'], 100)
        self.assertEqual(d['devices']['google_pct'], 100)
        self.assertEqual(len(d['weekly']), 8)
        self.assertEqual(len(d['series']), 30)
        self.assertEqual(len(d['when']['hours']), 24)

    def test_previous_period_and_bad_range(self):
        self.assertEqual(platform_analytics(5)['days'], 30)
        old = timezone.localdate() - timedelta(days=40)
        DailyActivity.objects.create(user=self.admin, date=old)
        d = platform_analytics(30)
        self.assertEqual({x['label']: x['before'] for x in d['kpis']}['Active students'], 1)

    def test_page_ranges_and_csv(self):
        self.client.login(username='boss', password='pw12345!x')
        for days in (7, 30, 90):
            r = self.client.get(reverse('admin_dashboard') + f'?days={days}')
            self.assertContains(r, 'Leaderboards')
            self.assertContains(r, 'Weekly activity')
        self.assertEqual(self.client.get(reverse('admin_dashboard') + '?days=abc').status_code, 200)
        csv = self.client.get(reverse('admin_dashboard') + '?days=7&export=csv')
        self.assertEqual(csv['Content-Type'], 'text/csv')
        self.assertEqual(len(csv.content.decode().strip().splitlines()), 8)

    def test_students_cannot_open_or_export(self):
        self.client.login(username='stud', password='pw12345!x')
        self.assertEqual(self.client.get(reverse('admin_dashboard') + '?export=csv').status_code, 403)

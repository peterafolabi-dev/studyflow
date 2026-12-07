from datetime import date, timedelta
from urllib.parse import parse_qs, urlparse

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

from accounts.page_help import PAGE_HELP
from planner.models import Course, Task
from planner.templatetags.planner_extras import gcal_url


class UpgradeTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('amina', 'a@example.com', 'pw12345!x')
        self.user.profile.email_verified = True
        self.user.profile.save()
        self.client.force_login(self.user)
        self.course = Course.objects.create(user=self.user, name='Digital Logic', code='CPE 205')
        self.task = Task.objects.create(course=self.course, title='Lab; report, final',
                                        due_date=date(2026, 12, 20))

    def test_allauth_login_and_signup_redirect_to_styled_pages(self):
        self.client.logout()
        r = self.client.get('/accounts/login/?next=/tasks/')
        self.assertEqual(r.status_code, 302)
        self.assertTrue(r['Location'].startswith(reverse('login')))
        self.assertIn('next=/tasks/', r['Location'])
        self.assertRedirects(self.client.get('/accounts/signup/'), reverse('signup'),
                             fetch_redirect_response=False)

    def test_every_help_key_is_a_real_url_name(self):
        for name in PAGE_HELP:
            try:
                reverse(name)
            except Exception as exc:
                if 'Reverse for' in str(exc) and 'arguments' in str(exc):
                    continue  # needs args, but the name exists
                self.fail(f'{name}: {exc}')

    def test_help_banner_shows_on_main_pages(self):
        for name in ('course_list', 'task_list', 'cgpa_tracker', 'flashcards'):
            r = self.client.get(reverse(name))
            self.assertContains(r, 'id="page-help"', msg_prefix=name)

    def test_gcal_link_is_prefilled_all_day(self):
        q = parse_qs(urlparse(gcal_url(self.task)).query)
        self.assertEqual(q['dates'], ['20261220/20261221'])
        self.assertIn('CPE 205', q['text'][0])

    def test_task_list_offers_google_calendar(self):
        r = self.client.get(reverse('task_list'))
        self.assertContains(r, 'calendar.google.com/calendar/render')
        self.assertContains(r, reverse('export_calendar'))

    def test_ics_all_day_end_is_next_day_and_escaped(self):
        body = self.client.get(reverse('export_calendar')).content.decode()
        self.assertIn('DTSTART;VALUE=DATE:20261220', body)
        self.assertIn('DTEND;VALUE=DATE:20261221', body)
        self.assertIn('Lab\; report\\, final', body)

    def test_dashboard_checklist_has_six_linked_steps(self):
        r = self.client.get(reverse('dashboard'))
        steps = r.context['onboarding_steps']
        self.assertEqual(len(steps), 6)
        self.assertTrue(all(s['url'] for s in steps))
        self.assertTrue(next(s for s in steps if s['title'] == 'Add your courses')['done'])

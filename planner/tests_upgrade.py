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


class ConnectedHubTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('ife', 'i@example.com', 'pw12345!x')
        self.user.profile.email_verified = True
        self.user.profile.save()
        self.client.force_login(self.user)
        self.course = Course.objects.create(user=self.user, name='Maths', code='MTH 201')
        Task.objects.create(course=self.course, title='Quiz', due_date=date(2026, 12, 25))

    def test_connected_page_creates_token_and_shows_subscribe_link(self):
        r = self.client.get(reverse('connected'))
        self.assertContains(r, 'calendar.google.com/calendar/r?cid=webcal')
        self.user.profile.refresh_from_db()
        self.assertEqual(len(self.user.profile.calendar_token), 32)

    def test_feed_is_public_by_token_and_includes_tasks_and_classes(self):
        from datetime import time
        from planner.models import TimetableEntry
        TimetableEntry.objects.create(user=self.user, title='Calculus', day_of_week=1,
                                      start_time=time(9), end_time=time(11), location='ETF')
        self.client.get(reverse('connected'))
        token = self.user.profile.__class__.objects.get(user=self.user).calendar_token
        self.client.logout()
        r = self.client.get(reverse('calendar_feed', args=[token]))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r['Content-Type'].split(';')[0], 'text/calendar')
        body = r.content.decode()
        self.assertIn('SUMMARY:MTH 201: Quiz', body)
        self.assertIn('RRULE:FREQ=WEEKLY;BYDAY=TU', body)
        self.assertIn('LOCATION:ETF', body)

    def test_feed_rejects_unknown_or_short_tokens(self):
        self.assertEqual(self.client.get('/calendar/abc.ics').status_code, 404)
        self.assertEqual(self.client.get('/calendar/' + 'x' * 32 + '.ics').status_code, 404)

    def test_reset_invalidates_old_link(self):
        self.client.get(reverse('connected'))
        old = self.user.profile.__class__.objects.get(user=self.user).calendar_token
        self.client.post(reverse('calendar_reset'))
        self.client.logout()
        self.assertEqual(self.client.get(reverse('calendar_feed', args=[old])).status_code, 404)

    def test_reset_requires_post(self):
        self.assertEqual(self.client.get(reverse('calendar_reset')).status_code, 405)

    def test_help_center_is_public_and_complaint_creates_feedback(self):
        from community.models import Feedback
        self.client.logout()
        self.assertEqual(self.client.get(reverse('help_center')).status_code, 200)
        r = self.client.post(reverse('help_center'), {'message': 'x', 'rating': 1})
        self.assertIn(reverse('login'), r['Location'])
        self.assertEqual(Feedback.objects.count(), 0)
        self.client.force_login(self.user)
        r = self.client.post(reverse('help_center'), {'message': 'Chat is broken', 'rating': '9'})
        self.assertRedirects(r, reverse('my_feedback'))
        fb = Feedback.objects.get()
        self.assertEqual((fb.rating, fb.page, fb.user), (5, '/help/', self.user))

    def test_help_center_rejects_empty_message(self):
        from community.models import Feedback
        self.client.post(reverse('help_center'), {'message': '   ', 'rating': 3})
        self.assertEqual(Feedback.objects.count(), 0)

    def test_dashboard_next_action_prioritises_overdue(self):
        Task.objects.create(course=self.course, title='Late', due_date=date.today() - timedelta(days=2))
        r = self.client.get(reverse('dashboard'))
        self.assertIn('overdue', r.context['next_action']['title'])
        self.assertContains(r, 'Do this next')
        self.assertContains(r, 'id="welcome-tour"')


class HiddenAttrRegressionTests(TestCase):
    """Tailwind's flex/grid classes override the [hidden] attribute, so dismissible boxes must hide via inline style."""
    def test_dismissible_boxes_do_not_rely_on_hidden_attribute(self):
        user = get_user_model().objects.create_user('zed', 'z@example.com', 'pw12345!x')
        user.profile.email_verified = True
        user.profile.save()
        self.client.force_login(user)
        html = self.client.get(reverse('dashboard')).content.decode()
        for marker in ('id="page-help"', 'id="welcome-tour"'):
            tag = html[html.index(marker):].split('>', 1)[0]
            self.assertIn('display:none', tag)
            self.assertNotRegex(tag, r'\shidden[\s>]')

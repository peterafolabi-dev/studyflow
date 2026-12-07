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


class TodayFeatureTests(TestCase):
    def setUp(self):
        from datetime import time
        from django.utils import timezone
        self.today = timezone.localdate()
        self.user = get_user_model().objects.create_user('tobi', 't@example.com', 'pw12345!x')
        self.user.profile.email_verified = True
        self.user.profile.save()
        self.client.force_login(self.user)
        self.course = Course.objects.create(user=self.user, name='Circuits', code='EEE 201')
        self.other = get_user_model().objects.create_user('other', 'o@example.com', 'pw12345!x')
        self.other_course = Course.objects.create(user=self.other, name='Secret', code='SEC 1')
        self.other_task = Task.objects.create(course=self.other_course, title='Not yours', due_date=self.today)
        from planner.models import TimetableEntry
        TimetableEntry.objects.create(user=self.user, course=self.course, title='Circuits lecture',
                                      day_of_week=self.today.weekday(), start_time=time(0, 0),
                                      end_time=time(0, 1), location='LT1')

    def test_today_page_lists_classes_with_attendance_buttons_and_hides_others_data(self):
        r = self.client.get(reverse('today'))
        self.assertContains(r, 'Circuits lecture')
        self.assertContains(r, 'I was there')
        self.assertNotContains(r, 'Not yours')

    def test_attendance_button_posts_to_existing_view(self):
        from planner.models import AttendanceRecord
        self.client.post(reverse('attendance_mark', args=[self.course.pk]),
                         {'attended': '1', 'date': self.today.isoformat()})
        self.assertTrue(AttendanceRecord.objects.get(course=self.course).attended)
        self.assertContains(self.client.get(reverse('today')), 'Marked present')

    def test_quick_task_creates_for_own_course_only(self):
        self.client.post(reverse('quick_task'), {'course': self.course.pk, 'title': 'Read ch 3',
                                                 'due_date': '2026-12-30', 'next': '/today/'})
        self.assertTrue(Task.objects.filter(course=self.course, title='Read ch 3', due_date=date(2026, 12, 30)).exists())
        self.client.post(reverse('quick_task'), {'course': self.other_course.pk, 'title': 'Sneaky'})
        self.assertFalse(Task.objects.filter(title='Sneaky').exists())
        self.client.post(reverse('quick_task'), {'course': self.course.pk, 'title': '  '})
        self.assertEqual(Task.objects.filter(course=self.course).count(), 1)

    def test_quick_task_rejects_offsite_redirect(self):
        r = self.client.post(reverse('quick_task'), {'course': self.course.pk, 'title': 'x', 'next': 'https://evil.example/'})
        self.assertEqual(r['Location'], reverse('today'))

    def test_snooze_moves_future_task_and_overdue_counts_from_today(self):
        future = Task.objects.create(course=self.course, title='F', due_date=self.today + timedelta(days=2))
        late = Task.objects.create(course=self.course, title='L', due_date=self.today - timedelta(days=5))
        self.client.post(reverse('task_snooze', args=[future.pk]), {'days': '7'})
        self.client.post(reverse('task_snooze', args=[late.pk]), {'days': '1'})
        future.refresh_from_db(); late.refresh_from_db()
        self.assertEqual(future.due_date, self.today + timedelta(days=9))
        self.assertEqual(late.due_date, self.today + timedelta(days=1))

    def test_snooze_is_post_only_and_owner_only(self):
        self.assertEqual(self.client.get(reverse('task_snooze', args=[self.other_task.pk])).status_code, 405)
        self.assertEqual(self.client.post(reverse('task_snooze', args=[self.other_task.pk]), {'days': '1'}).status_code, 404)

    def test_csv_export_is_own_data_and_neutralises_formulas(self):
        Task.objects.create(course=self.course, title='=HYPERLINK("http://x")', due_date=self.today)
        r = self.client.get(reverse('export_tasks_csv'))
        body = r.content.decode()
        self.assertEqual(r['Content-Type'].split(';')[0], 'text/csv')
        self.assertIn("'=HYPERLINK", body)
        self.assertNotIn('Not yours', body)

    def test_week_summary_and_course_progress(self):
        from planner.models import StudySession
        from django.utils import timezone
        StudySession.objects.create(user=self.user, duration_minutes=90)
        t = Task.objects.create(course=self.course, title='Done one', due_date=self.today, is_done=True,
                                completed_at=timezone.now())
        Task.objects.create(course=self.course, title='Open one', due_date=self.today)
        from planner.today import week_summary
        w = week_summary(self.user)
        self.assertEqual((w['hours'], w['tasks_done']), (1.5, 1))
        self.assertContains(self.client.get(reverse('course_list')), '1 of 2 tasks done')
        self.assertContains(self.client.get(reverse('dashboard')), 'Study goal this week')

    def test_next_class_looks_ahead_when_nothing_left_today(self):
        from planner.today import next_class
        e, offset = next_class(self.user)
        self.assertEqual(e.title, 'Circuits lecture')
        self.assertEqual(offset, 7)  # today's class already ended (00:00-00:01), so next week

    def test_shortcuts_overlay_and_help_keys(self):
        self.assertContains(self.client.get(reverse('dashboard')), 'id="kb-help"')

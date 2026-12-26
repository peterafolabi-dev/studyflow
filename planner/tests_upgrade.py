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


class MobileLayoutRegressionTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('mobi', 'm@example.com', 'pw12345!x')
        self.user.profile.email_verified = True
        self.user.profile.save()
        self.client.force_login(self.user)

    def test_mobile_menu_labels_and_links(self):
        html = self.client.get(reverse('dashboard')).content.decode()
        self.assertNotIn('>Study Campus Life<', html)
        self.assertIn('Play Naija Life', html)
        mobile = html[html.index('id="mobile-menu"'):]
        for url in (reverse('today'), reverse('connected'), reverse('help_center')):
            self.assertIn(f'href="{url}"', mobile)
        self.assertIn('mobile-menu-open', html)

    def test_chat_page_fits_phone_and_hides_floating_buttons(self):
        r = self.client.get(reverse('global_chat'))
        html = r.content.decode()
        self.assertIn('100dvh', html)
        self.assertIn('#feedback-widget', html)
        self.assertNotIn('id="page-help"', html)  # tip would push the message box off-screen
        self.assertIn('id="chat-input"', html)


class SafeMarkdownTests(TestCase):
    def test_markdown_is_never_shown_without_its_sanitiser(self):
        html = self.client.get(reverse('login')).content.decode()
        self.assertIn("typeof marked !== 'undefined' && typeof DOMPurify !== 'undefined'", html)
        for lib in ('marked', 'purify'):      # served by us, so one blocked CDN cannot switch cleaning off
            self.assertIn(f'js/vendor/{lib}.min.js', html)


class PageHelpCoverageTests(TestCase):
    """Every user-facing page should say what it is. Add new pages to PAGE_HELP or to this exemption list."""
    EXEMPT_PREFIXES = ('admin', 'accounts/', 'healthz', 'reset/', 'emails/', 'calendar/', 'api')
    EXEMPT_NAMES = {
        # public/legal pages (banner is for logged-in users), downloads, file endpoints, exam-taking, reader, infra
        'about', 'login', 'signup', 'privacy', 'terms', 'robots_txt', 'sitemap_xml', 'pwa_manifest',
        'pwa_service_worker', 'global_chat', 'cbt_take', 'read_online', 'export_calendar', 'export_tasks_csv', 'deck_export', 'deck_import', 'exam_prep', 'wrapped_png', 'squad_create','campus_life_play','break_room','arcade_hub','arcade_game','campus_life_play_state','campus_life_play_act','campus_life_play_pos', 'campus_life_arcade', 'campus_life_hustle', 'squad_join', 'squad_leave',
        'calendar_feed', 'calendar_reset', 'week_card_png', 'password_reset_done', 'password_reset_confirm',
        'password_reset_complete', 'password_change_done', 'admin_dashboard', 'feedback_detail',
        'arcade_quiz_questions', 'coach_add_task', 'coach_feedback', 'cbt_explain_answer',
        'respond_buddy_request', 'reserve_holding', 'return_holding', 'update_progress', 'update_status',
        'resource_ai_flashcards', 'resource_ai_quiz', 'resource_ai_studio', 'resource_ai_summarize',
    }
    SKIP_WORDS = ('cron', 'delete', 'toggle', 'api', 'ajax', 'submit', 'save', 'vote', 'like', 'pin', 'report', 'mark',
                  'send', 'remove', 'reply', 'react', 'poll', 'mute', 'logout', 'verify', 'resend', 'claim',
                  'cancel', 'approve', 'reject', 'accept', 'decline', 'snooze', 'quick', 'hide', 'block', 'rsvp',
                  'sync', 'callback', 'stream', 'download', 'json', 'undo', 'redeem', 'resolve', 'forget',
                  'suggest', 'memory', 'rate_', '_ics', 'unsubscribe', 'log_study', 'visibility', 'chat_',
                  '_review', 'password_reset')

    def test_every_user_facing_page_has_a_description(self):
        from django.urls import get_resolver
        def walk(pats, prefix=''):
            for p in pats:
                if hasattr(p, 'url_patterns'):
                    yield from walk(p.url_patterns, prefix + str(p.pattern))
                elif p.name:
                    yield p.name, prefix + str(p.pattern)
        missing = sorted({n for n, pat in walk(get_resolver().url_patterns)
                          if not pat.startswith(self.EXEMPT_PREFIXES) and n not in PAGE_HELP
                          and n not in self.EXEMPT_NAMES and not any(w in n for w in self.SKIP_WORDS)})
        self.assertEqual(missing, [], 'Pages without a description in accounts/page_help.py')


class FloatingSearchTests(TestCase):
    def test_floating_search_button_is_hidden_on_phones(self):
        user = get_user_model().objects.create_user('fab', 'f@example.com', 'pw12345!x')
        user.profile.email_verified = True
        user.profile.save()
        self.client.force_login(user)
        html = self.client.get(reverse('dashboard')).content.decode()
        tag = html[html.index('id="command-palette-trigger"'):].split('>', 1)[0]
        self.assertIn('hidden sm:flex', tag)


class ExamCountdownTests(TestCase):
    def setUp(self):
        from django.contrib.auth.models import User
        from django.utils import timezone
        from datetime import timedelta
        from .models import Course
        self.user = User.objects.create_user('exam', password='pw12345!x')
        self.today = timezone.localdate()
        Course.objects.create(user=self.user, name='Calculus', code='MTH 101', exam_date=self.today + timedelta(days=3))
        self.client.login(username='exam', password='pw12345!x')

    def test_upcoming_exams_helper(self):
        from .today import upcoming_exams
        ex = upcoming_exams(self.user)
        self.assertEqual(ex[0]['days_left'], 3)

    def test_countdown_on_dashboard_and_today(self):
        r = self.client.get(reverse('today'))
        self.assertContains(r, 'Exam countdown')
        self.assertContains(r, 'MTH 101')
        self.assertContains(self.client.get(reverse('dashboard')), 'MTH 101')  # via the Next exam card

    def test_exam_in_calendar_feed(self):
        from .ics import build_calendar
        self.assertIn('EXAM: MTH 101', build_calendar(self.user, True, 'x'))

    def test_coach_context_mentions_exam(self):
        from .coach.context import student_context
        self.assertIn('MTH 101', student_context(self.user))


class ExamTargetTests(TestCase):
    def test_requires_login_and_renders(self):
        from django.contrib.auth.models import User
        self.assertEqual(self.client.get(reverse('exam_target')).status_code, 302)
        User.objects.create_user('tgt', password='pw12345!x')
        self.client.login(username='tgt', password='pw12345!x')
        r = self.client.get(reverse('exam_target'))
        self.assertContains(r, 'What do I need in the exam')


class ExamNudgeTests(TestCase):
    def test_nudge_when_courses_have_no_exam_dates(self):
        from django.contrib.auth.models import User
        from .models import Course
        u = User.objects.create_user('nudge', password='pw12345!x')
        Course.objects.create(user=u, name='Physics', code='PHY 101')
        self.client.login(username='nudge', password='pw12345!x')
        self.assertContains(self.client.get(reverse('today')), 'Add your exam dates')


class HeatmapAndLevelTests(TestCase):
    def setUp(self):
        from django.contrib.auth.models import User
        self.user = User.objects.create_user('heat', password='pw12345!x')
        self.client.login(username='heat', password='pw12345!x')

    def test_level_info(self):
        from .heatmap import level_info
        info = level_info(450)
        self.assertEqual((info['level'], info['xp_in_level'], info['xp_to_next']), (3, 50, 150))

    def test_heatmap_marks_active_day(self):
        from .heatmap import activity_heatmap
        from .models import StudySession, XPLog
        StudySession.objects.create(user=self.user, duration_minutes=60)
        XPLog.objects.create(user=self.user, reason='task_done', points=10)
        h = activity_heatmap(self.user)
        self.assertEqual(len(h['columns']), 26)
        self.assertEqual(h['active_days'], 1)
        self.assertEqual(h['hours'], 1.0)
        cells = [c for col in h['columns'] for c in col['cells'] if c['level'] is not None]
        self.assertTrue(any(c['level'] >= 2 for c in cells))

    def test_pages_render(self):
        self.assertContains(self.client.get(reverse('progress')), 'Your last 26 weeks')
        self.assertContains(self.client.get(reverse('dashboard')), 'Level 1')

    def test_dashboard_has_no_duplicate_exam_countdown(self):
        from datetime import timedelta
        from django.utils import timezone
        from .models import Course
        Course.objects.create(user=self.user, name='Algebra', code='MTH 102', exam_date=timezone.localdate() + timedelta(days=5))
        self.assertNotContains(self.client.get(reverse('dashboard')), 'Exam countdown')
        self.assertContains(self.client.get(reverse('today')), 'Exam countdown')


class DeckImportExportTests(TestCase):
    def setUp(self):
        from django.contrib.auth.models import User
        from .models import Course, FlashcardDeck
        self.user = User.objects.create_user('deck', password='pw12345!x')
        self.other = User.objects.create_user('deck2', password='pw12345!x')
        course = Course.objects.create(user=self.user, name='Bio', code='BIO 101')
        self.deck = FlashcardDeck.objects.create(course=course, title='Cells')
        self.client.login(username='deck', password='pw12345!x')

    def test_parse_comma_tab_and_header(self):
        from .deck_io import parse_cards
        self.assertEqual(parse_cards('front,back\nA,B\nC,D, more'), [('A', 'B'), ('C', 'D, more')])
        self.assertEqual(parse_cards('Q1\tA1\nQ2\tA2'), [('Q1', 'A1'), ('Q2', 'A2')])
        self.assertEqual(parse_cards('only one column\n\n'), [])

    def test_import_then_export(self):
        r = self.client.post(reverse('deck_import', args=[self.deck.pk]), {'cards': 'Nucleus, Holds DNA\nRibosome, Makes protein'})
        self.assertEqual(r.status_code, 302)
        self.assertEqual(self.deck.cards.count(), 2)
        csv_out = self.client.get(reverse('deck_export', args=[self.deck.pk])).content.decode()
        self.assertIn('Nucleus,Holds DNA', csv_out)

    def test_export_blocks_formula_injection(self):
        from .models import Flashcard
        Flashcard.objects.create(deck=self.deck, front='=HYPERLINK("x")', back='ok')
        out = self.client.get(reverse('deck_export', args=[self.deck.pk])).content.decode()
        self.assertNotIn('\n=HYPERLINK', out)

    def test_other_users_cannot_touch_deck(self):
        self.client.login(username='deck2', password='pw12345!x')
        self.assertEqual(self.client.get(reverse('deck_export', args=[self.deck.pk])).status_code, 404)
        self.assertEqual(self.client.post(reverse('deck_import', args=[self.deck.pk]), {'cards': 'a,b'}).status_code, 404)


class ExamPrepTests(TestCase):
    def setUp(self):
        from datetime import timedelta
        from django.contrib.auth.models import User
        from django.utils import timezone
        from .models import Course
        self.user = User.objects.create_user('prep', password='pw12345!x')
        self.other = User.objects.create_user('prep2', password='pw12345!x')
        self.course = Course.objects.create(user=self.user, name='Algebra', code='MTH 102', exam_date=timezone.localdate() + timedelta(days=6))
        self.client.login(username='prep', password='pw12345!x')
        self.url = reverse('exam_prep', args=[self.course.pk])

    def test_add_toggle_delete_topics_and_plan(self):
        from .models import CourseTopic
        self.client.post(self.url, {'action': 'add', 'titles': 'Sets, Groups\nRings\nSets'})
        self.assertEqual(self.course.topics.count(), 3)  # duplicate "Sets" ignored
        t = self.course.topics.get(title='Rings')
        self.client.post(self.url, {'action': 'toggle', 'topic': t.pk})
        r = self.client.get(self.url)
        self.assertEqual(r.context['info']['topics_done'], 1)
        self.assertEqual(r.context['plan']['kind'], 'plan')
        self.assertEqual(r.context['plan']['per_day'], 1)  # 2 left over 5 usable days
        self.client.post(self.url, {'action': 'delete', 'topic': t.pk})
        self.assertEqual(CourseTopic.objects.filter(course=self.course).count(), 2)

    def test_readiness_grows_with_work(self):
        from .models import StudySession
        from .prep import readiness
        self.client.post(self.url, {'action': 'add', 'titles': 'A, B'})
        base = readiness(self.course, self.user)['score']
        self.course.topics.update(done=True)
        StudySession.objects.create(user=self.user, course=self.course, duration_minutes=15 * 60)
        self.assertEqual(readiness(self.course, self.user)['score'], 80)
        self.assertLess(base, 80)

    def test_other_user_gets_404_and_page_is_linked(self):
        self.assertContains(self.client.get(reverse('course_detail', args=[self.course.pk])), 'Exam prep')
        self.client.login(username='prep2', password='pw12345!x')
        self.assertEqual(self.client.get(self.url).status_code, 404)
        self.assertEqual(self.client.post(self.url, {'action': 'add', 'titles': 'x'}).status_code, 404)


class ExamPrepMaterialsTests(TestCase):
    def test_matching_bank_and_resource_are_listed(self):
        from django.contrib.auth.models import User
        from resources.models import QuestionBank, Resource
        from .models import Course
        u = User.objects.create_user('mat', password='pw12345!x')
        c = Course.objects.create(user=u, name='Chem', code='CHM 101')
        QuestionBank.objects.create(title='CHM 101 mock', course_code='chm 101', is_public=True)
        QuestionBank.objects.create(title='Other course', course_code='PHY 101', is_public=True)
        Resource.objects.create(title='CHM notes', course_code='CHM 101', resource_type='notes')
        self.client.login(username='mat', password='pw12345!x')
        r = self.client.get(reverse('exam_prep', args=[c.pk]))
        self.assertContains(r, 'CHM 101 mock')
        self.assertContains(r, 'CHM notes')
        self.assertNotContains(r, 'Other course')


class ExamPrepAiPlanTests(TestCase):
    def test_plan_box_has_course_topics_and_endpoint(self):
        from django.contrib.auth.models import User
        from .models import Course, CourseTopic
        u = User.objects.create_user('aiplan', password='pw12345!x')
        c = Course.objects.create(user=u, name='Bio "Cells"', code='BIO 101')
        CourseTopic.objects.create(course=c, title='Mitosis</script>')
        self.client.login(username='aiplan', password='pw12345!x')
        r = self.client.get(reverse('exam_prep', args=[c.pk]))
        self.assertContains(r, 'Build my plan')
        self.assertContains(r, reverse('ai_chat'))
        self.assertNotContains(r, 'Mitosis</script>')  # escaped for the inline script

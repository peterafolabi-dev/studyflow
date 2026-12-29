"""Browser tests with Playwright: a real Chromium clicks through StudyFlow the way a student does.

    pip install playwright && python -m playwright install chromium
    python manage.py test e2e --pattern "browser_*.py"

The file name keeps them out of the normal `manage.py test` run, which needs no browser.
"""
import os
from datetime import timedelta

# Playwright's sync API runs an event loop in this thread; Django would otherwise refuse database calls here.
os.environ.setdefault('DJANGO_ALLOW_ASYNC_UNSAFE', 'true')

from django.contrib.auth import get_user_model  # noqa: E402
from django.contrib.staticfiles.testing import StaticLiveServerTestCase  # noqa: E402
from django.test import tag  # noqa: E402
from django.utils import timezone  # noqa: E402
from playwright.sync_api import expect, sync_playwright  # noqa: E402

from planner.models import Course, Task  # noqa: E402

PASSWORD = 'Browser-test-pass-42'
DESKTOP = {'width': 1280, 'height': 900}
PHONE = {'width': 360, 'height': 740}


@tag('browser')
class BrowserTests(StaticLiveServerTestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.playwright = sync_playwright().start()
        cls.addClassCleanup(cls.playwright.stop)
        cls.browser = cls.playwright.chromium.launch()
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        User = get_user_model()
        self.ada = User.objects.create_user('ada', 'ada@example.com', PASSWORD)
        self.bola = User.objects.create_user('bola', 'bola@example.com', PASSWORD)
        self.course = Course.objects.create(user=self.ada, name='Calculus I', code='MTH 101')

    def open_page(self, viewport=DESKTOP):
        """A fresh browser profile, so no test inherits another test's login. Other websites are blocked."""
        context = self.browser.new_context(viewport=viewport, service_workers='block')
        self.addCleanup(context.close)
        context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(self.live_server_url) else r.abort())
        # The first-visit tour covers the page; it has its own purpose and is not what these tests check.
        context.add_init_script(
            "addEventListener('DOMContentLoaded', () => {"
            " const s = document.createElement('style');"
            " s.textContent = '#welcome-tour{display:none!important}'; document.head.append(s); })"
        )
        page = context.new_page()
        page.set_default_timeout(10_000)
        self.page_errors = []
        page.on('pageerror', lambda e: self.page_errors.append(str(e)))
        return page

    def log_in(self, page, username='ada', password=PASSWORD):
        page.goto(f'{self.live_server_url}/login/')
        page.fill('#id_username', username)
        page.fill('#id_password', password)
        page.click('button[data-login-method=password]')

    def add_task(self, title='Problem set 3', **kwargs):
        due = timezone.localdate() + timedelta(days=2)
        return Task.objects.create(course=self.course, title=title, due_date=due, **kwargs)

    # --- signing in and out ---

    def test_correct_password_opens_the_dashboard(self):
        page = self.open_page()
        self.log_in(page)
        expect(page).to_have_url(f'{self.live_server_url}/')
        expect(page.locator('form[action="/logout/"]').first).to_be_attached()

    def test_wrong_password_shows_an_error_and_stays_signed_out(self):
        page = self.open_page()
        self.log_in(page, password='not-the-password')
        expect(page.get_by_text('Invalid username or password').first).to_be_visible()
        page.goto(f'{self.live_server_url}/tasks/')
        self.assertIn('/login/', page.url)

    def test_private_page_returns_you_to_it_after_login(self):
        page = self.open_page()
        page.goto(f'{self.live_server_url}/tasks/')
        self.assertIn('/login/', page.url)
        page.fill('#id_username', 'ada')
        page.fill('#id_password', PASSWORD)
        page.click('button[data-login-method=password]')
        expect(page).to_have_url(f'{self.live_server_url}/tasks/')

    # --- tasks ---

    def test_student_adds_a_task_and_sees_it_in_the_list(self):
        page = self.open_page()
        self.log_in(page)
        expect(page).to_have_url(f'{self.live_server_url}/')
        page.goto(f'{self.live_server_url}/courses/{self.course.pk}/tasks/new/')
        page.fill('input[name=title]', 'Read chapter 4')
        page.fill('input[name=due_date]', (timezone.localdate() + timedelta(days=3)).isoformat())
        page.get_by_role('button', name='Save task').click()
        expect(page).to_have_url(f'{self.live_server_url}/courses/{self.course.pk}/')
        page.goto(f'{self.live_server_url}/tasks/')
        expect(page.get_by_text('Read chapter 4').first).to_be_visible()
        self.assertEqual(Task.objects.get(title='Read chapter 4').course, self.course)

    def test_task_without_a_title_is_not_saved(self):
        page = self.open_page()
        self.log_in(page)
        expect(page).to_have_url(f'{self.live_server_url}/')
        page.goto(f'{self.live_server_url}/courses/{self.course.pk}/tasks/new/')
        page.fill('input[name=due_date]', timezone.localdate().isoformat())
        page.get_by_role('button', name='Save task').click()
        expect(page.get_by_text('This field is required').first).to_be_visible()
        self.assertFalse(Task.objects.filter(course=self.course).exists())

    def test_ticking_a_task_marks_it_done(self):
        task = self.add_task()
        page = self.open_page()
        self.log_in(page)
        expect(page).to_have_url(f'{self.live_server_url}/')
        page.goto(f'{self.live_server_url}/tasks/')
        page.get_by_role('button', name=f'Mark {task.title} as done').click()
        expect(page.locator(f'#task-{task.pk}')).to_have_count(0)  # it leaves the open list
        task.refresh_from_db()
        self.assertTrue(task.is_done)

    # --- privacy ---

    def test_one_student_cannot_open_another_students_course_or_task(self):
        task = self.add_task('Private task')
        page = self.open_page()
        self.log_in(page, 'bola')
        expect(page).to_have_url(f'{self.live_server_url}/')
        for path in (f'/courses/{self.course.pk}/', f'/tasks/{task.pk}/edit/', f'/tasks/{task.pk}/delete/'):
            with self.subTest(path=path):
                self.assertEqual(page.goto(self.live_server_url + path).status, 404)
                expect(page.get_by_text('Private task')).to_have_count(0)

    # --- phones ---

    def test_main_pages_fit_a_small_phone_without_script_errors(self):
        self.add_task()
        page = self.open_page(PHONE)
        self.log_in(page)
        expect(page).to_have_url(f'{self.live_server_url}/')
        for path in ('/', '/today/', '/tasks/', '/courses/', '/search/', '/messages/', '/resources/notes/'):
            with self.subTest(path=path):
                self.assertEqual(page.goto(self.live_server_url + path).status, 200)
                extra = page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
                self.assertLessEqual(extra, 1, f'{path} is {extra}px wider than the phone screen')
        self.assertEqual(self.page_errors, [])

    def test_a_long_pasted_link_does_not_stretch_the_page(self):
        link = 'https://example.com/' + 'week-four-notes-' * 10
        Course.objects.filter(pk=self.course.pk).update(name=link[:100])
        self.add_task(link)
        page = self.open_page(PHONE)
        self.log_in(page)
        expect(page).to_have_url(f'{self.live_server_url}/')
        for path in ('/', '/tasks/', f'/courses/{self.course.pk}/', '/weekly-plan/'):
            with self.subTest(path=path):
                page.goto(self.live_server_url + path)
                extra = page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
                self.assertLessEqual(extra, 1, f'{path} is {extra}px wider than the phone screen')

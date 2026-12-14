import os
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.core.management import call_command, CommandError
from django.test import TestCase, override_settings
from django.urls import reverse

User = get_user_model()


class AuthTests(TestCase):
    def test_healthz_is_public_cheap_and_uncached(self):
        response = self.client.get(reverse('healthz'))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content, b'ok')
        self.assertIn('no-cache', response['Cache-Control'])

    def test_public_admin_setup_route_is_not_exposed(self):
        self.assertEqual(self.client.get('/setup-admin-777/').status_code, 404)

    @override_settings(EMAIL_VERIFICATION_REQUIRED=False)
    def test_signup_creates_user_redirects_to_login_without_logging_in(self):
        response = self.client.post(reverse('signup'), {
            'username': 'newstudent', 'email': 'New@Example.com',
            'password1': 'S7rong-pass-99', 'password2': 'S7rong-pass-99',
        }, follow=True)
        self.assertEqual(response.redirect_chain, [(reverse('login'), 302)])
        self.assertEqual(User.objects.get(username='newstudent').email, 'new@example.com')
        self.assertNotIn('_auth_user_id', self.client.session)
        self.assertContains(response, 'You&#x27;ve signed up successfully! We&#x27;ve sent a welcome email. Please log in.')
        self.assertEqual(self.client.get(reverse('dashboard')).status_code, 302)

    def test_signup_rejects_mismatched_passwords(self):
        response = self.client.post(reverse('signup'), {
            'username': 'x', 'password1': 'S7rong-pass-99', 'password2': 'different-pass-1',
        })
        self.assertEqual(response.status_code, 200)
        self.assertFalse(User.objects.filter(username='x').exists())
        self.assertContains(response, 'Sign-up failed. Check that the username is available')

    def test_signup_requires_unique_email(self):
        User.objects.create_user('taken', email='taken@example.com', password='S7rong-pass-99')
        for email in ('', 'TAKEN@example.com'):
            response = self.client.post(reverse('signup'), {
                'username': 'another', 'email': email,
                'password1': 'S7rong-pass-99', 'password2': 'S7rong-pass-99',
            })
            self.assertEqual(response.status_code, 200, email)
        self.assertFalse(User.objects.filter(username='another').exists())

    def test_login_ignores_external_next(self):
        User.objects.create_user('sam', password='S7rong-pass-99')
        response = self.client.post(
            reverse('login') + '?next=https://evil.example/phish',
            {'username': 'sam', 'password': 'S7rong-pass-99'},
        )
        self.assertRedirects(response, reverse('dashboard'), fetch_redirect_response=False)

    def test_login_is_rate_limited_per_username(self):
        User.objects.create_user('sam', password='S7rong-pass-99')
        for _ in range(10):
            self.client.post(reverse('login'), {'username': 'sam', 'password': 'wrong'})
        response = self.client.post(reverse('login'), {'username': 'sam', 'password': 'S7rong-pass-99'})
        self.assertEqual(response.status_code, 429)
        self.assertNotIn('_auth_user_id', self.client.session)

    def test_login_follows_local_next(self):
        User.objects.create_user('sam', password='S7rong-pass-99')
        response = self.client.post(
            reverse('login') + '?next=/courses/', {'username': 'sam', 'password': 'S7rong-pass-99'},
        )
        self.assertRedirects(response, '/courses/', fetch_redirect_response=False)

    def test_login_and_logout(self):
        User.objects.create_user('sam', password='S7rong-pass-99')
        response = self.client.post(reverse('login'), {
            'username': 'sam', 'password': 'S7rong-pass-99'
        }, follow=True)
        self.assertContains(response, 'Welcome to StudyFlow, sam! Let&#x27;s get started.')
        logout_response = self.client.post(reverse('logout'), follow=True)
        self.assertEqual(
            [str(message) for message in logout_response.context['messages']],
            ["You've been logged out. See you soon!"],
        )
        self.assertContains(logout_response, 'You&#x27;ve been logged out. See you soon!')
        self.assertEqual(self.client.get(reverse('dashboard')).status_code, 302)

    def test_returning_login_shows_welcome_back_once(self):
        User.objects.create_user('sam', password='S7rong-pass-99')
        first_login = self.client.post(reverse('login'), {
            'username': 'sam', 'password': 'S7rong-pass-99'
        }, follow=True)
        self.assertContains(first_login, 'Welcome to StudyFlow, sam!')
        self.client.post(reverse('logout'))
        returning_login = self.client.post(reverse('login'), {
            'username': 'sam', 'password': 'S7rong-pass-99'
        }, follow=True)
        self.assertContains(returning_login, 'Welcome back, sam!')
        self.assertNotContains(returning_login, "Let's get started")

    def test_logout_rejects_get(self):
        User.objects.create_user('sam', password='S7rong-pass-99')
        self.client.login(username='sam', password='S7rong-pass-99')
        self.assertEqual(self.client.get(reverse('logout')).status_code, 405)

    def test_login_with_wrong_password_fails(self):
        User.objects.create_user('sam', password='S7rong-pass-99')
        response = self.client.post(reverse('login'), {'username': 'sam', 'password': 'wrong'})
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Invalid username or password. Please try again.')


class PresenceTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('sam', password='S7rong-pass-99')

    def test_login_marks_user_online_and_active_today(self):
        from .models import DailyActivity
        from .presence import active_user_count, online_users
        self.client.post(reverse('login'), {'username': 'sam', 'password': 'S7rong-pass-99'})
        self.assertIn(self.user.pk, [p.user_id for p in online_users()])
        self.assertTrue(DailyActivity.objects.filter(user=self.user).exists())
        self.assertEqual(active_user_count(1), 1)

    def test_browsing_records_one_activity_row_per_day(self):
        from .models import DailyActivity
        self.client.login(username='sam', password='S7rong-pass-99')
        for _ in range(3):
            self.client.get(reverse('profile'))
        self.assertEqual(DailyActivity.objects.filter(user=self.user).count(), 1)

    def test_logout_marks_user_offline_immediately(self):
        from .presence import online_users
        self.client.post(reverse('login'), {'username': 'sam', 'password': 'S7rong-pass-99'})
        self.client.post(reverse('logout'))
        self.assertNotIn(self.user.pk, [p.user_id for p in online_users()])

    def test_presence_ping_requires_login_and_post(self):
        url = reverse('presence_ping')
        self.assertEqual(self.client.post(url).status_code, 302)
        self.client.login(username='sam', password='S7rong-pass-99')
        self.assertEqual(self.client.get(url).status_code, 405)
        self.assertEqual(self.client.post(url).status_code, 200)

    def test_staff_dashboard_shows_activity(self):
        staff = User.objects.create_user('boss', password='S7rong-pass-99', is_staff=True)
        self.client.login(username='boss', password='S7rong-pass-99')
        self.client.get(reverse('profile'))
        response = self.client.get(reverse('admin_dashboard'))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context['active_today'], 1)
        self.assertEqual(len(response.context['dau_series']), 14)
        self.assertIn(staff.pk, [p.user_id for p in response.context['online_users']])


class AdminBootstrapTests(TestCase):
    @patch.dict(os.environ, {
        'DJANGO_SUPERUSER_USERNAME': 'renderadmin',
        'DJANGO_SUPERUSER_EMAIL': 'admin@example.com',
        'DJANGO_SUPERUSER_PASSWORD': 'S7rong-admin-pass-99',
    }, clear=True)
    def test_command_creates_and_updates_admin(self):
        call_command('create_or_update_admin')
        admin = User.objects.get(username='renderadmin')
        self.assertTrue(admin.check_password('S7rong-admin-pass-99'))
        self.assertTrue(admin.is_staff)
        self.assertTrue(admin.is_superuser)
        self.assertTrue(admin.is_active)

        admin.is_staff = False
        admin.is_superuser = False
        admin.is_active = False
        admin.save()
        with patch.dict(os.environ, {'DJANGO_SUPERUSER_PASSWORD': 'N3w-admin-pass-99'}):
            call_command('create_or_update_admin')

        admin.refresh_from_db()
        self.assertTrue(admin.check_password('N3w-admin-pass-99'))
        self.assertTrue(admin.is_staff)
        self.assertTrue(admin.is_superuser)
        self.assertTrue(admin.is_active)

    @patch.dict(os.environ, {}, clear=True)
    def test_command_requires_password(self):
        with self.assertRaises(CommandError):
            call_command('create_or_update_admin')


class PasswordResetFlowTests(TestCase):
    def test_full_reset_flow_sends_email_and_changes_password(self):
        import re
        from django.core import mail
        User.objects.create_user('ada', email='ada@example.com', password='Old-pass-S7rong')

        response = self.client.post(reverse('password_reset'), {'email': 'ADA@example.com'})
        self.assertRedirects(response, reverse('password_reset_done'))
        self.assertEqual(len(mail.outbox), 1)
        email = mail.outbox[0]
        self.assertEqual(email.to, ['ada@example.com'])
        self.assertIn('StudyFlow', email.body)

        link = re.search(r'https?://[^/\s]+(/reset/\S+/)', email.body).group(1)
        form_page = self.client.get(link, follow=True)   # Django swaps the token into the session
        self.assertEqual(form_page.status_code, 200)
        set_password_url = form_page.redirect_chain[-1][0] if form_page.redirect_chain else link
        done = self.client.post(set_password_url, {
            'new_password1': 'Brand-new-S7rong-99', 'new_password2': 'Brand-new-S7rong-99',
        })
        self.assertRedirects(done, reverse('password_reset_complete'))
        self.assertTrue(self.client.login(username='ada', password='Brand-new-S7rong-99'))

        # The link is single-use.
        self.client.logout()
        reused = self.client.get(link, follow=True)
        self.assertNotIn('new_password1', reused.content.decode())
        self.assertContains(reused, 'This reset link has expired')

    def test_unknown_email_sends_nothing_but_looks_the_same(self):
        from django.core import mail
        response = self.client.post(reverse('password_reset'), {'email': 'nobody@example.com'})
        self.assertRedirects(response, reverse('password_reset_done'))  # no account enumeration
        self.assertEqual(len(mail.outbox), 0)


class EmailDeliveryTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('ada', email='ada@example.com', password='Old-pass-S7rong')

    def test_failed_email_send_is_logged_not_a_crash_or_hang(self):
        # Django logs send failures and still shows the generic "check your inbox" page
        # (so the form can't be used to discover which emails have accounts).
        from django.conf import settings
        self.assertEqual(settings.EMAIL_TIMEOUT, 15)  # a blocked mail server can't hang the request
        with patch('django.core.mail.EmailMultiAlternatives.send', side_effect=TimeoutError('blocked')),                 self.assertLogs('django.contrib.auth', level='ERROR'):
            response = self.client.post(reverse('password_reset'), {'email': 'ada@example.com'})
        self.assertRedirects(response, reverse('password_reset_done'))

    def test_reset_button_shows_sending_state(self):
        self.assertContains(self.client.get(reverse('password_reset')), 'Sending…')

    def test_brevo_backend_sends_expected_payload_and_raises_on_rejection(self):
        from django.core.mail import EmailMessage
        from django.test import override_settings
        from studyflow.email_backends import BrevoEmailBackend, EmailSendError
        ok = MagicMock(status_code=201, text='{}')
        with override_settings(BREVO_API_KEY='test-key', DEFAULT_FROM_EMAIL='StudyFlow <me@example.com>'), \
                patch('studyflow.email_backends.requests.post', return_value=ok) as post:
            sent = BrevoEmailBackend().send_messages([EmailMessage('Reset', 'Body text', None, ['ada@example.com'])])
        self.assertEqual(sent, 1)
        payload = post.call_args.kwargs['json']
        self.assertEqual(payload['to'], [{'email': 'ada@example.com'}])
        self.assertEqual(payload['sender'], {'email': 'me@example.com', 'name': 'StudyFlow'})
        self.assertEqual(post.call_args.kwargs['headers']['api-key'], 'test-key')

        rejected = MagicMock(status_code=401, text='unauthorized')
        with override_settings(BREVO_API_KEY='bad'), patch('studyflow.email_backends.requests.post', return_value=rejected):
            with self.assertRaises(EmailSendError):
                BrevoEmailBackend().send_messages([EmailMessage('Reset', 'Body', 'me@example.com', ['ada@example.com'])])


class AccountEmailTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('sam', password='S7rong-pass-99')  # old account: no email
        self.client.login(username='sam', password='S7rong-pass-99')

    def test_dashboard_asks_users_without_email_to_add_one(self):
        self.assertContains(self.client.get(reverse('dashboard')), 'Add your email')
        self.user.email = 'sam@example.com'
        self.user.save()
        self.assertNotContains(self.client.get(reverse('dashboard')), 'Add your email')

    def test_email_can_be_added_in_settings_and_must_be_unique(self):
        User.objects.create_user('other', email='taken@example.com', password='S7rong-pass-99')
        base = {'reading_goal': 12, 'avatar_color': 0, 'weekly_study_goal_hours': 8, 'preferred_study_time': 'flexible'}
        response = self.client.post(reverse('edit_profile'), {**base, 'email': 'TAKEN@example.com'})
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, '')
        response = self.client.post(reverse('edit_profile'), {**base, 'email': 'Sam@Example.com'})
        self.assertRedirects(response, reverse('profile'), fetch_redirect_response=False)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, 'sam@example.com')


class PasswordResetEmailDesignTests(TestCase):
    def test_reset_email_has_branded_html_and_plain_text_versions(self):
        import re
        from django.core import mail
        User.objects.create_user('ada', email='ada@example.com', password='Old-pass-S7rong')
        self.client.post(reverse('password_reset'), {'email': 'ada@example.com'})
        email = mail.outbox[0]
        self.assertEqual(email.subject, 'Reset your StudyFlow password')
        self.assertIn('Your username: ada', email.body)
        self.assertIn('expires in 3 days', email.body)
        html, mimetype = email.alternatives[0]
        self.assertEqual(mimetype, 'text/html')
        self.assertIn('Choose a new password', html)
        self.assertIn('ada', html)
        # The button and the fallback text link both carry the real reset link.
        link = re.search(r'(https?://[^\s<]+/reset/[^\s<]+/)', email.body).group(1)
        self.assertEqual(html.count(f'href="{link}"'), 2)


class GoogleAccountResetTests(TestCase):
    def test_google_signup_without_password_still_gets_reset_email(self):
        from django.core import mail
        user = User.objects.create_user('googler', email='googler@gmail.com')
        user.set_unusable_password()
        user.save()
        response = self.client.post(reverse('password_reset'), {'email': 'Googler@Gmail.com'})
        self.assertRedirects(response, reverse('password_reset_done'))
        self.assertEqual([m.to for m in mail.outbox], [['googler@gmail.com']])

    def test_inactive_accounts_get_nothing(self):
        from django.core import mail
        User.objects.create_user('gone', email='gone@example.com', password='S7rong-pass-99', is_active=False)
        self.client.post(reverse('password_reset'), {'email': 'gone@example.com'})
        self.assertEqual(len(mail.outbox), 0)


class DashboardGreetingTests(TestCase):
    def test_first_login_says_welcome_then_welcome_back(self):
        User.objects.create_user('newbie', password='S7rong-pass-99')
        creds = {'username': 'newbie', 'password': 'S7rong-pass-99'}
        first = self.client.post(reverse('login'), creds, follow=True)
        self.assertContains(first, 'Welcome to StudyFlow, newbie')
        self.assertNotContains(first, 'Welcome back, newbie')
        self.client.post(reverse('logout'))
        second = self.client.post(reverse('login'), creds, follow=True)
        self.assertContains(second, 'Welcome back, newbie')
        self.assertNotContains(second, 'Welcome to StudyFlow, newbie')


@override_settings(EMAIL_VERIFICATION_REQUIRED=False)
class WelcomeEmailTests(TestCase):
    """New students get a welcome email with working links; email trouble never blocks sign-up."""

    def _signup(self, email='ada@example.com'):
        from django.urls import reverse
        return self.client.post(reverse('signup'), {
            'username': 'ada', 'email': email,
            'password1': 'Str0ng-pass-2026!', 'password2': 'Str0ng-pass-2026!',
        })

    def test_signup_sends_one_welcome_email(self):
        from django.core import mail
        self._signup()
        self.assertEqual(len(mail.outbox), 1)
        msg = mail.outbox[0]
        self.assertEqual(msg.to, ['ada@example.com'])
        self.assertIn('Welcome to StudyFlow', msg.subject)
        self.assertIn('Hi ada', msg.body)
        html = msg.alternatives[0][0]
        self.assertIn('Open my dashboard', html)
        self.assertIn('http://testserver/', html)  # absolute links, not relative ones

    def test_email_failure_does_not_break_signup(self):
        from unittest.mock import patch
        from django.contrib.auth import get_user_model
        with patch('django.core.mail.EmailMultiAlternatives.send', side_effect=OSError('mail down')), \
                self.assertLogs('accounts.emails', level='ERROR'):
            response = self._signup()
        self.assertEqual(response.status_code, 302)
        self.assertTrue(get_user_model().objects.filter(username='ada').exists())

    def test_no_email_address_means_no_email(self):
        from django.contrib.auth import get_user_model
        from django.core import mail
        from .emails import send_welcome_email
        user = get_user_model().objects.create_user('noemail', password='x')
        self.assertFalse(send_welcome_email(user))
        self.assertEqual(len(mail.outbox), 0)

    def test_google_signup_also_gets_welcome_email(self):
        from allauth.account.signals import user_signed_up
        from django.contrib.auth import get_user_model
        from django.core import mail
        from django.test import RequestFactory
        user = get_user_model().objects.create_user('gina', email='gina@example.com', password='x')
        user_signed_up.send(sender=None, request=RequestFactory().get('/'), user=user)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['gina@example.com'])


from django.test import override_settings as _override_settings  # noqa: E402


@_override_settings(CRON_SECRET='cron-test-secret')
class DailyDigestTests(TestCase):
    """Morning study email: only when something is due, once a day, easy to stop."""

    def setUp(self):
        from datetime import timedelta
        from django.contrib.auth import get_user_model
        from django.utils import timezone
        from planner.models import Course, Task
        User = get_user_model()
        today = timezone.localdate()
        self.busy = User.objects.create_user('busy', email='busy@example.com', password='x')
        self.idle = User.objects.create_user('idle', email='idle@example.com', password='x')
        self.optout = User.objects.create_user('optout', email='optout@example.com', password='x')
        for u in (self.busy, self.idle, self.optout):
            Course.objects.filter(user=u).delete()  # drop onboarding demo content
        c = Course.objects.create(user=self.busy, name='Signals')
        Task.objects.create(course=c, title='Fourier assignment', due_date=today + timedelta(days=1))
        Task.objects.create(course=c, title='Lab report', due_date=today - timedelta(days=2))
        c2 = Course.objects.create(user=self.optout, name='Maths')
        Task.objects.create(course=c2, title='Quiz', due_date=today)
        self.optout.profile.daily_digest = False
        self.optout.profile.save()

    def test_only_students_with_something_due_get_it(self):
        from django.core import mail
        from .digest import send_daily_digest
        result = send_daily_digest()
        self.assertEqual(result['sent'], 1)
        self.assertEqual([m.to for m in mail.outbox], [['busy@example.com']])
        msg = mail.outbox[0]
        self.assertIn('2 tasks due', msg.subject)
        html = msg.alternatives[0][0]
        self.assertIn('Fourier assignment', html)
        self.assertIn('Lab report', html)
        self.assertIn('Overdue', html)

    def test_never_twice_in_one_day(self):
        from django.core import mail
        from .digest import send_daily_digest
        send_daily_digest()
        self.assertEqual(send_daily_digest()['sent'], 0)
        self.assertEqual(len(mail.outbox), 1)

    def test_one_click_unsubscribe(self):
        from django.core import mail
        from django.urls import reverse
        from .digest import send_daily_digest
        send_daily_digest()
        self.busy.profile.refresh_from_db()
        url = reverse('digest_unsubscribe', args=[self.busy.profile.digest_token])
        self.assertIn(url, mail.outbox[0].alternatives[0][0])
        self.client.post(url)
        self.busy.profile.refresh_from_db()
        self.assertFalse(self.busy.profile.daily_digest)
        self.assertEqual(self.client.get(reverse('digest_unsubscribe', args=['nope'])).status_code, 404)

    def test_cron_endpoint_needs_the_secret(self):
        from django.urls import reverse
        url = reverse('cron_daily_digest')
        self.assertEqual(self.client.get(url).status_code, 401)
        self.assertEqual(self.client.get(url, HTTP_AUTHORIZATION='Bearer wrong').status_code, 401)
        ok = self.client.get(url, HTTP_AUTHORIZATION='Bearer cron-test-secret')
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()['sent'], 1)

    def test_students_can_turn_it_off_in_their_profile(self):
        from accounts.forms import ProfileForm
        self.assertIn('daily_digest', ProfileForm.Meta.fields)



@override_settings(EMAIL_VERIFICATION_REQUIRED=True)
class EmailVerificationTests(TestCase):
    """Email sign-ups must confirm their address before they can log in."""

    def _signup(self):
        return self.client.post(reverse('signup'), {
            'username': 'tolu', 'email': 'tolu@example.com',
            'password1': 'S7rong-pass-99', 'password2': 'S7rong-pass-99',
        })

    def _link_path(self):
        import re
        from django.core import mail
        body = mail.outbox[-1].body
        return re.search(r'https?://[^/\s]+(/verify-email/[^\s]+/)', body).group(1)

    def test_signup_sends_verification_not_welcome(self):
        from django.core import mail
        response = self._signup()
        self.assertRedirects(response, reverse('verify_email_sent'))
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('is your StudyFlow confirmation code', mail.outbox[0].subject)
        self.assertFalse(User.objects.get(username='tolu').profile.email_verified)
        self.assertContains(self.client.get(reverse('verify_email_sent')), 'tolu@example.com')

    def test_cannot_log_in_until_verified(self):
        self._signup()
        response = self.client.post(reverse('login'), {'username': 'tolu', 'password': 'S7rong-pass-99'})
        self.assertRedirects(response, reverse('verify_email_sent'))
        self.assertNotIn('_auth_user_id', self.client.session)

    def test_link_verifies_logs_in_and_sends_welcome(self):
        from django.core import mail
        self._signup()
        response = self.client.get(self._link_path())
        self.assertRedirects(response, reverse('dashboard'), fetch_redirect_response=False)
        self.assertTrue(User.objects.get(username='tolu').profile.email_verified)
        self.assertIn('_auth_user_id', self.client.session)
        self.assertIn('Welcome to StudyFlow', mail.outbox[-1].subject)
        # the same link can't be used twice
        self.client.logout()
        self.assertEqual(self.client.get(self._link_path_from(mail.outbox[0])).status_code, 400)

    def _link_path_from(self, msg):
        import re
        return re.search(r'https?://[^/\s]+(/verify-email/[^\s]+/)', msg.body).group(1)

    def test_bad_link_is_rejected(self):
        self._signup()
        self.assertEqual(self.client.get(reverse('verify_email', args=['MQ', 'bad-token'])).status_code, 400)
        self.assertFalse(User.objects.get(username='tolu').profile.email_verified)

    def test_resend_sends_a_new_link_without_revealing_accounts(self):
        from django.core import mail
        from django.core.cache import cache
        cache.clear()
        self._signup()
        r1 = self.client.post(reverse('resend_verification'), {'login': 'tolu@example.com'}, follow=True)
        self.assertEqual(len(mail.outbox), 2)
        r2 = self.client.post(reverse('resend_verification'), {'login': 'nobody@example.com'}, follow=True)
        self.assertEqual(len(mail.outbox), 2)
        msg = "If that account is waiting for confirmation, we&#x27;ve sent a new code."
        self.assertContains(r1, msg)
        self.assertContains(r2, msg)

    # ---- 6-digit code ----

    def _code(self, index=-1):
        import re
        from django.core import mail
        return re.search(r'confirmation code is:\s+(\d{6})', mail.outbox[index].body).group(1)

    def _wrong_code(self):
        return '000000' if self._code() != '000000' else '111111'

    def _submit(self, code, follow=False, **extra):
        return self.client.post(reverse('verify_code'), {'code': code, **extra}, follow=follow)

    def test_email_has_a_six_digit_code_in_subject_and_body(self):
        from django.core import mail
        self._signup()
        code = self._code()
        self.assertRegex(code, r'^\d{6}$')
        self.assertIn(code, mail.outbox[0].subject)
        html = mail.outbox[0].alternatives[0][0]
        self.assertIn(code, html)

    def test_correct_code_verifies_logs_in_and_sends_welcome(self):
        from django.core import mail
        self._signup()
        response = self._submit(self._code())
        self.assertRedirects(response, reverse('dashboard'), fetch_redirect_response=False)
        self.assertTrue(User.objects.get(username='tolu').profile.email_verified)
        self.assertIn('_auth_user_id', self.client.session)
        self.assertIn('Welcome to StudyFlow', mail.outbox[-1].subject)

    def test_code_with_spaces_is_accepted(self):
        self._signup()
        code = self._code()
        response = self._submit(f'{code[:3]} {code[3:]}')
        self.assertRedirects(response, reverse('dashboard'), fetch_redirect_response=False)

    def test_wrong_code_is_rejected(self):
        self._signup()
        response = self._submit(self._wrong_code(), follow=True)
        self.assertContains(response, 'That code is wrong or has expired')
        self.assertFalse(User.objects.get(username='tolu').profile.email_verified)
        self.assertNotIn('_auth_user_id', self.client.session)

    def test_code_works_only_once(self):
        self._signup()
        code = self._code()
        self.assertEqual(self._submit(code).status_code, 302)
        self.client.logout()
        response = self._submit(code, login='tolu@example.com', follow=True)
        self.assertNotIn('_auth_user_id', self.client.session)
        self.assertContains(response, 'That code is wrong or has expired')

    def test_code_locks_after_five_wrong_tries(self):
        from django.core.cache import cache
        cache.clear()
        self._signup()
        code = self._code()
        bad = self._wrong_code()
        for _ in range(5):
            self._submit(bad)
        response = self._submit(code, follow=True)
        self.assertContains(response, 'That code is wrong or has expired')
        self.assertFalse(User.objects.get(username='tolu').profile.email_verified)

    def test_expired_code_is_rejected(self):
        import time
        from unittest import mock
        self._signup()
        code = self._code()
        with mock.patch('accounts.verification.time.time', return_value=time.time() + 601):
            response = self._submit(code, follow=True)
        self.assertContains(response, 'That code is wrong or has expired')
        self.assertFalse(User.objects.get(username='tolu').profile.email_verified)

    def test_new_code_replaces_the_old_one(self):
        from django.core.cache import cache
        cache.clear()
        self._signup()
        old = self._code()
        self.client.post(reverse('resend_verification'), {'login': 'tolu'})
        new = self._code()
        if new == old:  # 1 in a million: ask again so the test stays honest
            self.client.post(reverse('resend_verification'), {'login': 'tolu'})
            new = self._code()
        if new != old:
            self.assertContains(self._submit(old, follow=True), 'That code is wrong or has expired')
        self.assertRedirects(self._submit(new), reverse('dashboard'), fetch_redirect_response=False)

    def test_someone_elses_code_does_not_work(self):
        self._signup()
        mine = self._code()
        User.objects.create_user('other', email='other@example.com', password='S7rong-pass-99')
        other = User.objects.get(username='other')
        other.profile.email_verified = False
        other.profile.save()
        client = self.client_class()
        response = client.post(reverse('verify_code'), {'code': mine, 'login': 'other@example.com'}, follow=True)
        self.assertContains(response, 'That code is wrong or has expired')
        self.assertFalse(User.objects.get(username='other').profile.email_verified)

    def test_verify_page_shows_the_code_form(self):
        self._signup()
        page = self.client.get(reverse('verify_email_sent'))
        self.assertContains(page, 'name="code"')
        self.assertContains(page, 'autocomplete="one-time-code"')
        self.assertContains(page, 'tolu@example.com')

    def test_code_needs_an_account_to_check(self):
        response = self.client.post(reverse('verify_code'), {'code': '123456'}, follow=True)
        self.assertContains(response, 'Enter your username or email')

    def test_existing_and_google_accounts_are_not_blocked(self):
        User.objects.create_user('old', email='old@example.com', password='S7rong-pass-99')
        response = self.client.post(reverse('login'), {'username': 'old', 'password': 'S7rong-pass-99'})
        self.assertRedirects(response, reverse('dashboard'), fetch_redirect_response=False)


class HealthzDbTests(TestCase):
    def test_db_check_answers_ok(self):
        response = self.client.get(reverse('healthz_db'))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content, b'ok')


class InviteLinkTests(TestCase):
    """Invite links: capture, attribution, anti-abuse, badge."""

    def setUp(self):
        self.inviter = User.objects.create_user('ada', 'ada@example.com', 'S7rong-pass-99')
        self.code = self.inviter.profile.ensure_referral_code()

    def _signup(self, name, **extra):
        return self.client.post(reverse('signup'), {
            'username': name, 'email': f'{name}@example.com',
            'password1': 'S7rong-pass-99', 'password2': 'S7rong-pass-99', **extra,
        })

    def test_code_is_random_unique_and_stable(self):
        self.assertRegex(self.code, r'^[a-z0-9]{4,16}$')
        self.assertEqual(self.inviter.profile.ensure_referral_code(), self.code)
        other = User.objects.create_user('bola', 'b@example.com', 'S7rong-pass-99')
        self.assertNotEqual(other.profile.ensure_referral_code(), self.code)

    @override_settings(EMAIL_VERIFICATION_REQUIRED=False)
    def test_signup_via_link_records_inviter(self):
        self.client.get(reverse('signup') + f'?ref={self.code}')
        self._signup('tolu')
        self.assertEqual(User.objects.get(username='tolu').profile.referred_by, self.inviter)

    @override_settings(EMAIL_VERIFICATION_REQUIRED=False)
    def test_ref_captured_on_login_page_too(self):
        self.client.get(reverse('login') + f'?ref={self.code}')
        self._signup('tolu')
        self.assertEqual(User.objects.get(username='tolu').profile.referred_by, self.inviter)

    @override_settings(EMAIL_VERIFICATION_REQUIRED=False)
    def test_bad_or_unknown_code_is_ignored(self):
        for bad in ('nope1234', '../../etc', 'A' * 40, '<script>'):
            self.client.get(reverse('signup') + f'?ref={bad}')
        self._signup('tolu')
        self.assertIsNone(User.objects.get(username='tolu').profile.referred_by)

    @override_settings(EMAIL_VERIFICATION_REQUIRED=False)
    def test_no_ref_means_no_inviter(self):
        self._signup('tolu')
        self.assertIsNone(User.objects.get(username='tolu').profile.referred_by)

    def test_cannot_refer_yourself(self):
        from accounts.referrals import attach_referrer
        request = MagicMock()
        request.session = {'referral_code': self.code}
        self.assertIsNone(attach_referrer(request, self.inviter))
        self.assertIsNone(self.inviter.profile.referred_by)

    def test_invite_page_needs_login(self):
        self.assertEqual(self.client.get(reverse('invite')).status_code, 302)

    def test_invite_page_shows_link_whatsapp_and_count(self):
        self.client.force_login(self.inviter)
        response = self.client.get(reverse('invite'))
        self.assertContains(response, f'/signup/?ref={self.code}')
        self.assertContains(response, 'https://wa.me/?text=')
        self.assertEqual(response.context['joined'], 0)
        self.assertEqual(response.context['remaining'], 3)

    def _friend(self, name, verified):
        friend = User.objects.create_user(name, f'{name}@example.com', 'S7rong-pass-99')
        friend.profile.referred_by = self.inviter
        friend.profile.email_verified = verified
        friend.profile.save()
        return friend

    def test_only_verified_friends_count_and_badge_is_idempotent(self):
        from planner.models import UserBadge
        for name in ('f1', 'f2'):
            self._friend(name, True)
        self._friend('f3', False)
        self.client.force_login(self.inviter)
        self.assertEqual(self.client.get(reverse('invite')).context['joined'], 2)
        self.assertFalse(UserBadge.objects.filter(user=self.inviter, badge__slug='invite-3').exists())
        friend = User.objects.get(username='f3')
        friend.profile.email_verified = True
        friend.profile.save()
        self.client.get(reverse('invite'))
        self.client.get(reverse('invite'))
        self.assertEqual(UserBadge.objects.filter(user=self.inviter, badge__slug='invite-3').count(), 1)

    @override_settings(EMAIL_VERIFICATION_REQUIRED=True)
    def test_verifying_the_third_friend_awards_badge(self):
        from planner.models import UserBadge
        from accounts.referrals import award_referral_badge
        self._friend('f1', True)
        self._friend('f2', True)
        third = self._friend('f3', False)
        self.assertFalse(award_referral_badge(self.inviter))
        third.profile.email_verified = True
        third.profile.save()
        self.assertTrue(award_referral_badge(self.inviter))
        self.assertTrue(UserBadge.objects.filter(user=self.inviter, badge__slug='invite-3').exists())

    def test_deleting_inviter_keeps_friend(self):
        friend = self._friend('f1', True)
        self.inviter.delete()
        friend.profile.refresh_from_db()
        self.assertIsNone(friend.profile.referred_by)


class GrowthPublicPageTests(TestCase):
    def test_share_meta_tags_on_public_pages(self):
        html = self.client.get(reverse('login')).content.decode()
        for needle in ('og:title', 'og:image', 'twitter:card', 'summary_large_image', '/static/img/og-image.png'):
            self.assertIn(needle, html)

    def test_og_image_exists_at_1200_by_630(self):
        from PIL import Image
        from django.conf import settings
        with Image.open(settings.BASE_DIR / 'static' / 'img' / 'og-image.png') as im:
            self.assertEqual(im.size, (1200, 630))

    def test_robots_only_allows_public_entry_pages(self):
        body = self.client.get('/robots.txt').content.decode()
        self.assertIn('Allow: /login/', body)
        self.assertIn('Disallow: /', body)
        self.assertIn('Sitemap: http://testserver/sitemap.xml', body)

    def test_sitemap_lists_only_public_pages(self):
        body = self.client.get('/sitemap.xml').content.decode()
        self.assertIn('/login/', body)
        self.assertIn('/signup/', body)
        for private in ('/resources', '/dashboard', '/admin'):
            self.assertNotIn(private, body)

    def test_install_banner_is_dismissible_and_skips_installed_app(self):
        html = self.client.get(reverse('login')).content.decode()
        self.assertIn('beforeinstallprompt', html)
        self.assertIn('display-mode: standalone', html)
        self.assertIn('studyflow-install-dismissed', html)


class SocialLoginErrorPageTests(TestCase):
    """Google callback problems show a friendly page with a way forward, not allauth's bare error."""

    def test_cancelled_google_callback_shows_friendly_page(self):
        response = self.client.get('/accounts/google/login/callback/', {'error': 'access_denied'})
        # allauth answers an auth error with HTTP 401 and renders our template
        self.assertContains(response, "Google sign-in didn't finish", status_code=401)
        self.assertContains(response, 'Try signing in again', status_code=401)


class LastUsedLoginBadgeTests(TestCase):
    def test_login_page_marks_methods_and_loads_badge_script(self):
        r = self.client.get(reverse('login'))
        self.assertContains(r, 'data-login-method="google"')
        self.assertContains(r, 'data-login-method="password"')
        self.assertContains(r, 'data-login-record="password"')
        self.assertContains(r, 'studyflow_last_login')

    def test_signed_in_pages_promote_pending_method_without_badges(self):
        from django.contrib.auth import get_user_model
        get_user_model().objects.create_user('li', password='S7rong-pass-99')
        self.client.login(username='li', password='S7rong-pass-99')
        r = self.client.get(reverse('dashboard'))
        self.assertContains(r, 'studyflow_pending_login')
        self.assertNotContains(r, "createElement('span'); b.className")


class DeleteAccountTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('leaver', 'l@example.com', 'pass12345!')
        self.client.force_login(self.user)

    def test_wrong_password_keeps_account(self):
        resp = self.client.post(reverse('delete_account'), {'password': 'nope'})
        self.assertEqual(resp.status_code, 400)
        self.assertTrue(User.objects.filter(username='leaver').exists())

    def test_correct_password_deletes_account(self):
        resp = self.client.post(reverse('delete_account'), {'password': 'pass12345!'})
        self.assertEqual(resp.status_code, 302)
        self.assertFalse(User.objects.filter(username='leaver').exists())

    def test_staff_cannot_delete_here(self):
        self.user.is_staff = True
        self.user.save()
        self.client.post(reverse('delete_account'), {'password': 'pass12345!'})
        self.assertTrue(User.objects.filter(username='leaver').exists())

    def test_login_required(self):
        self.client.logout()
        resp = self.client.get(reverse('delete_account'))
        self.assertEqual(resp.status_code, 302)


class GrowthFoundationTests(TestCase):
    def test_login_and_signup_include_in_app_browser_warning_hidden_by_default(self):
        for name in ('login', 'signup'):
            html = self.client.get(reverse(name)).content.decode()
            tag = html[html.index('id="inapp-warning"'):].split('>', 1)[0]
            self.assertIn('display:none', tag)

    def test_activation_funnel_counts_real_steps(self):
        from datetime import date
        from accounts.funnel import activation_funnel, week_one_retention
        from planner.models import Course, Task
        U = get_user_model()
        a = U.objects.create_user('fa', 'fa@example.com', 'pw12345!x')
        b = U.objects.create_user('fb', 'fb@example.com', 'pw12345!x')
        Course.objects.create(user=a, name='Demo', code='DEMO 101')      # demo course does not count
        real = Course.objects.create(user=b, name='Maths', code='MTH 101')
        Task.objects.create(course=real, title='T', due_date=date.today())
        steps = {s['label']: s['count'] for s in activation_funnel(30)}
        self.assertEqual(steps['Signed up'], 2)
        self.assertEqual(steps['Added a real course'], 1)
        self.assertEqual(steps['Added a task'], 1)
        self.assertEqual(steps['Came back on another day'], 0)
        self.assertIsNone(week_one_retention(30)['pct'])  # nobody is 8+ days old yet

    def test_week_one_retention_counts_return_visits(self):
        from datetime import timedelta
        from django.utils import timezone
        from accounts.funnel import week_one_retention
        from accounts.models import DailyActivity
        U = get_user_model()
        old = timezone.now() - timedelta(days=12)
        a = U.objects.create_user('ra', 'ra@example.com', 'pw12345!x')
        b = U.objects.create_user('rb', 'rb@example.com', 'pw12345!x')
        U.objects.filter(pk__in=[a.pk, b.pk]).update(date_joined=old)
        DailyActivity.objects.create(user=a, date=(old + timedelta(days=3)).date())
        r = week_one_retention(30)
        self.assertEqual((r['total'], r['returned'], r['pct']), (2, 1, 50))

    def test_admin_dashboard_shows_funnel_to_staff_only(self):
        U = get_user_model()
        staff = U.objects.create_user('boss', 'boss@example.com', 'pw12345!x', is_staff=True)
        staff.profile.email_verified = True
        staff.profile.save()
        self.client.force_login(staff)
        self.assertContains(self.client.get(reverse('admin_dashboard')), 'Activation funnel')

    def test_requirements_are_pinned(self):
        import pathlib
        lines = [l.strip() for l in pathlib.Path(__file__).resolve().parent.parent.joinpath('requirements.txt').read_text().splitlines()
                 if l.strip() and not l.startswith('#')]
        unpinned = [l for l in lines if '==' not in l]
        self.assertEqual(unpinned, [])


class EngagementFeatureTests(TestCase):
    def setUp(self):
        from datetime import date, timedelta
        from planner.models import Course, StudySession, Task
        U = get_user_model()
        self.user = U.objects.create_user('weeka', 'weeka@example.com', 'pw12345!x', first_name='Weeka')
        self.user.profile.email_verified = True
        self.user.profile.save()
        self.course = Course.objects.create(user=self.user, name='Maths', code='MTH 101')
        Task.objects.create(course=self.course, title='Problem set', due_date=date.today() + timedelta(days=2))
        StudySession.objects.create(user=self.user, duration_minutes=120)

    def test_share_card_is_a_real_png_of_the_right_size_and_login_only(self):
        import io
        from PIL import Image
        self.assertEqual(self.client.get(reverse('week_card_png')).status_code, 302)
        self.client.force_login(self.user)
        r = self.client.get(reverse('week_card_png'))
        self.assertEqual(r['Content-Type'], 'image/png')
        self.assertEqual(Image.open(io.BytesIO(r.content)).size, (1080, 1350))
        self.assertIn('no-store', r['Cache-Control'])
        page = self.client.get(reverse('share_week'))
        self.assertContains(page, 'wa.me')
        self.assertIn('2h studied', page.context['share_text'])

    def test_share_card_handles_long_names_and_zero_week(self):
        from accounts.share import render_week_card
        png = render_week_card('A' * 80, {'hours': 0, 'goal_hours': 8, 'tasks_done': 0, 'streak': 0, 'percent': 0}, 'x.example')
        self.assertTrue(png.startswith(b'\x89PNG'))

    def test_weekly_summary_sends_once_to_opted_in_students_with_something_to_report(self):
        from django.core import mail
        from accounts.weekly import send_weekly_summary
        U = get_user_model()
        quiet = U.objects.create_user('quiet', 'quiet@example.com', 'pw12345!x')
        optout = U.objects.create_user('optout', 'optout@example.com', 'pw12345!x')
        optout.profile.daily_digest = False
        optout.profile.save()
        result = send_weekly_summary()
        self.assertEqual(result['sent'], 1)
        self.assertEqual([m.to for m in mail.outbox], [['weeka@example.com']])
        msg = mail.outbox[0]
        self.assertIn('2h studied', msg.subject)
        self.assertIn('Problem set', msg.body)
        self.assertIn('List-Unsubscribe', msg.extra_headers)
        self.assertEqual(send_weekly_summary()['sent'], 0)   # not twice in one week
        quiet.profile.refresh_from_db()
        self.assertIsNotNone(quiet.profile.last_weekly_at)   # checked, nothing to report

    def test_weekly_cron_endpoint_needs_the_secret(self):
        from django.test import override_settings
        with override_settings(CRON_SECRET=''):
            self.assertEqual(self.client.get(reverse('cron_weekly_summary')).status_code, 503)
        with override_settings(CRON_SECRET='s3cret-value'):
            self.assertEqual(self.client.get(reverse('cron_weekly_summary')).status_code, 401)
            r = self.client.get(reverse('cron_weekly_summary'), HTTP_AUTHORIZATION='Bearer s3cret-value')
            self.assertEqual(r.status_code, 200)
            self.assertIn('sent', r.json())

    def test_coach_context_mentions_weakest_topics(self):
        from unittest import mock
        from planner.coach.context import student_context
        fake = [{'title': 'Digital Logic CBT', 'percent': 35, 'detail': '7 of 20 answers right'}]
        with mock.patch('planner.study_insights.weak_topics', return_value=fake):
            self.assertIn('Weakest topics', student_context(self.user))
            self.assertIn('Digital Logic CBT 35%', student_context(self.user))
        with mock.patch('planner.study_insights.weak_topics', side_effect=RuntimeError('boom')):
            self.assertIn('Courses:', student_context(self.user))  # a failure never breaks the coach


class ShareCardLegibilityTests(TestCase):
    def test_stat_panels_are_translucent_not_solid_white(self):
        import io
        from PIL import Image
        from accounts.share import render_week_card
        png = render_week_card('Ada', {'hours': 3, 'goal_hours': 8, 'tasks_done': 2, 'streak': 1, 'percent': 40}, 'x.example')
        img = Image.open(io.BytesIO(png)).convert('RGB')
        r, g, b = img.getpixel((900, 520))      # empty area inside the first stat panel
        self.assertLess(r + g + b, 600, 'panel must stay dark so the white numbers are readable')


class DigestExamTests(TestCase):
    def test_exam_in_digest(self):
        from datetime import timedelta
        from django.utils import timezone
        from django.template.loader import render_to_string
        from accounts.digest import build_digest_context, has_something
        from planner.models import Course
        u = User.objects.create_user('dig', password='pw12345!x')
        Course.objects.create(user=u, name='Chem', code='CHM 101', exam_date=timezone.localdate() + timedelta(days=4))
        ctx = build_digest_context(u)
        self.assertTrue(has_something(ctx))
        ctx.update(flashcards_url='x', tasks_url='y', unsubscribe_url='z')
        self.assertIn('CHM 101: in 4 days', render_to_string('accounts/daily_digest.txt', ctx))
        self.assertIn('Exam countdown', render_to_string('accounts/daily_digest.html', ctx))


class WrappedTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('wrap', password='pw12345!x')
        self.client.login(username='wrap', password='pw12345!x')

    def test_empty_state_and_png_still_work(self):
        self.assertContains(self.client.get(reverse('wrapped')), 'Nothing to wrap yet')
        r = self.client.get(reverse('wrapped_png'))
        self.assertEqual(r['Content-Type'], 'image/png')
        self.assertTrue(r.content.startswith(b'\x89PNG'))

    def test_stats_and_slides(self):
        from planner.models import Course, StudySession, XPLog
        c = Course.objects.create(user=self.user, name='Calculus', code='MTH 101')
        StudySession.objects.create(user=self.user, course=c, duration_minutes=90)
        for _ in range(3):
            XPLog.objects.create(user=self.user, reason='task_done', points=15)
        from accounts.wrapped import wrapped_stats
        s = wrapped_stats(self.user)
        self.assertEqual((s['hours'], s['tasks'], s['top_course'], s['active_days']), (1.5, 3, 'MTH 101', 1))
        r = self.client.get(reverse('wrapped'))
        self.assertContains(r, 'hours of focused study')
        self.assertContains(r, 'MTH 101')

    def test_login_required(self):
        self.client.logout()
        self.assertEqual(self.client.get(reverse('wrapped')).status_code, 302)

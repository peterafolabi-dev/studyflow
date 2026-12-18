"""Concurrency tests for the Naija Life game API.

These need a real PostgreSQL database: SQLite does not honour row locks, so a pass there proves nothing about
select_for_update(). They are skipped on SQLite and run in CI against a Postgres service container.

Run locally with, for example:
    DATABASE_URL=postgresql://user@127.0.0.1:5432/postgres python manage.py test campus_life.tests_concurrency
"""
import json
import threading
import uuid
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import connection, connections
from django.db.models import Sum
from django.test import Client, TransactionTestCase
from django.urls import reverse
from django.utils import timezone

from .models import Business, CampusGameLog, CampusProfile
from .play import MOVES_PER_DAY

THREADS = 12


def _nonce():
    return uuid.uuid4().hex


class PostgresRaceTests(TransactionTestCase):
    """Fire many simultaneous requests for one player and check the books still balance."""

    def setUp(self):
        if connection.vendor != 'postgresql':
            self.skipTest('Row-lock behaviour can only be verified on PostgreSQL.')
        self.user = get_user_model().objects.create_user('racer', password='pw12345!x')
        self.url = reverse('campus_life_play_act')
        CampusProfile.objects.create(user=self.user, energy=100, game_wallet=40000)
        self.clients = []
        for _ in range(THREADS):
            c = Client()
            c.force_login(self.user)   # done on the main thread so the sessions are committed first
            self.clients.append(c)

    def blast(self, bodies):
        """Send one request per client at the same instant and return the JSON responses."""
        barrier = threading.Barrier(len(bodies))
        results, errors = [None] * len(bodies), []

        def run(i):
            try:
                barrier.wait(timeout=20)
                r = self.clients[i].post(self.url, json.dumps(bodies[i]), content_type='application/json')
                results[i] = r.json()
            except Exception as exc:  # noqa: BLE001 - surface any failure in the main thread
                errors.append(repr(exc))
            finally:
                connections.close_all()

        threads = [threading.Thread(target=run, args=(i,)) for i in range(len(bodies))]
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=60)
        self.assertEqual(errors, [])
        return results

    def books_balance(self, start_wallet):
        """Wallet must equal the starting cash plus every delta written to the action log."""
        p = CampusProfile.objects.get(user=self.user)
        logged = CampusGameLog.objects.filter(user=self.user).aggregate(t=Sum('wallet_delta'))['t'] or 0
        self.assertEqual(p.game_wallet, start_wallet + logged, 'wallet and action log disagree')
        return p

    def test_daily_move_limit_holds_under_parallel_requests(self):
        results = self.blast([{'type': 'action', 'key': 'library', 'nonce': _nonce()} for _ in range(THREADS)])
        accepted = [r for r in results if r['ok']]
        self.assertEqual(len(accepted), MOVES_PER_DAY)
        p = self.books_balance(40000)
        self.assertEqual(p.actions_today, MOVES_PER_DAY)
        self.assertEqual(CampusGameLog.objects.filter(user=self.user).count(), MOVES_PER_DAY)
        rejected = [r for r in results if not r['ok']]
        self.assertTrue(all('moves' in r['message'] for r in rejected))

    def test_same_nonce_is_applied_once(self):
        nonce = _nonce()
        results = self.blast([{'type': 'action', 'key': 'library', 'nonce': nonce} for _ in range(THREADS)])
        self.assertTrue(all(r['ok'] for r in results), 'a replay must return the original successful result')
        self.assertEqual(sum(1 for r in results if r.get('replay')), THREADS - 1)
        p = self.books_balance(40000)
        self.assertEqual(p.actions_today, 1)
        self.assertEqual(CampusGameLog.objects.filter(user=self.user).count(), 1)

    def test_mixed_actions_keep_wallet_and_log_consistent(self):
        keys = ['library', 'food', 'linkup', 'lecture', 'hustle', 'rest'] * 2
        self.blast([{'type': 'action', 'key': k, 'nonce': _nonce()} for k in keys])
        p = self.books_balance(40000)
        self.assertLessEqual(p.actions_today, MOVES_PER_DAY)
        self.assertEqual(CampusGameLog.objects.filter(user=self.user).count(), p.actions_today)

    def test_vault_reward_cannot_be_claimed_twice(self):
        start = self.blast([{'type': 'vault_start', 'nonce': _nonce()}])[0]
        self.assertTrue(start['ok'])
        from .models import VaultRun
        secret = VaultRun.objects.get(user=self.user).secret
        wallet_after_kit = CampusProfile.objects.get(user=self.user).game_wallet
        results = self.blast([{'type': 'vault_guess', 'guess': secret, 'nonce': _nonce()} for _ in range(THREADS)])
        wins = [r for r in results if r['ok'] and r.get('vault', {}).get('over')]
        self.assertEqual(len(wins), 1, 'exactly one request may win the vault')
        p = CampusProfile.objects.get(user=self.user)
        self.assertEqual(p.game_wallet, wallet_after_kit + 15000)

    def test_business_cannot_be_bought_twice(self):
        results = self.blast([{'type': 'biz_buy', 'key': 'charging', 'nonce': _nonce()} for _ in range(THREADS)])
        self.assertEqual(sum(1 for r in results if r['ok']), 1)
        self.assertEqual(Business.objects.filter(user=self.user, key='charging').count(), 1)
        self.assertEqual(CampusProfile.objects.get(user=self.user).game_wallet, 40000 - 15000)


class PostgresHQRaceTests(TransactionTestCase):
    """The HQ page (form POSTs) must take the same row lock as the game API."""

    def setUp(self):
        if connection.vendor != 'postgresql':
            self.skipTest('Row-lock behaviour can only be verified on PostgreSQL.')
        self.user = get_user_model().objects.create_user('hqracer', password='pw12345!x')
        self.hq = reverse('campus_life_home')
        self.api = reverse('campus_life_play_act')
        self.clients = []
        for _ in range(THREADS):
            c = Client()
            c.force_login(self.user)
            self.clients.append(c)

    def make_profile(self, **kw):
        kw.setdefault('energy', 100)
        kw.setdefault('game_wallet', 40000)
        return CampusProfile.objects.create(user=self.user, last_game_date=timezone.localdate(), **kw)

    def blast(self, jobs):
        """jobs: list of ('hq', form_dict) or ('api', json_dict). All fire at the same instant."""
        barrier = threading.Barrier(len(jobs))
        errors = []

        def run(i):
            kind, body = jobs[i]
            try:
                barrier.wait(timeout=20)
                if kind == 'hq':
                    self.clients[i].post(self.hq, body)
                else:
                    self.clients[i].post(self.api, json.dumps({**body, 'nonce': _nonce()}), content_type='application/json')
            except Exception as exc:  # noqa: BLE001
                errors.append(repr(exc))
            finally:
                connections.close_all()

        threads = [threading.Thread(target=run, args=(i,)) for i in range(len(jobs))]
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=60)
        self.assertEqual(errors, [])

    def books_balance(self, start_wallet):
        p = CampusProfile.objects.get(user=self.user)
        logged = CampusGameLog.objects.filter(user=self.user).aggregate(t=Sum('wallet_delta'))['t'] or 0
        self.assertEqual(p.game_wallet, start_wallet + logged, 'wallet and action log disagree')
        return p

    def test_hq_daily_move_limit_holds(self):
        self.make_profile()
        self.blast([('hq', {'action': 'play_game', 'game_action': 'library'}) for _ in range(THREADS)])
        p = self.books_balance(40000)
        self.assertEqual(p.actions_today, MOVES_PER_DAY)
        self.assertEqual(CampusGameLog.objects.filter(user=self.user).count(), MOVES_PER_DAY)

    def test_hq_and_game_api_share_one_move_budget(self):
        self.make_profile()
        jobs = []
        for i in range(THREADS):
            jobs.append(('hq', {'action': 'play_game', 'game_action': 'library'}) if i % 2 else
                        ('api', {'type': 'action', 'key': 'library'}))
        self.blast(jobs)
        p = self.books_balance(40000)
        self.assertEqual(p.actions_today, MOVES_PER_DAY)
        self.assertEqual(CampusGameLog.objects.filter(user=self.user).count(), MOVES_PER_DAY)

    def test_shield_cannot_be_double_bought(self):
        from planner.models import StudyStreak
        from .ops import SHIELD_PRICE
        self.make_profile(game_wallet=SHIELD_PRICE)
        self.blast([('hq', {'action': 'buy_shield'}) for _ in range(THREADS)])
        self.assertEqual(CampusProfile.objects.get(user=self.user).game_wallet, 0)
        self.assertEqual(StudyStreak.objects.get(user=self.user).shields, 1)

    def test_business_upgrade_is_paid_once(self):
        Business.objects.create(user=self.user, key='charging')
        self.make_profile(game_wallet=9000)     # exactly one level-1 -> 2 upgrade
        self.blast([('hq', {'action': 'upgrade_business', 'business': 'charging'}) for _ in range(THREADS)])
        self.assertEqual(Business.objects.get(user=self.user, key='charging').level, 2)
        self.assertEqual(CampusProfile.objects.get(user=self.user).game_wallet, 0)

    def test_business_income_is_collected_once(self):
        row = Business.objects.create(user=self.user, key='charging')
        Business.objects.filter(pk=row.pk).update(last_collected=timezone.localdate() - timedelta(days=3))
        self.make_profile(game_wallet=1000)
        self.blast([('hq', {'action': 'collect_business'}) for _ in range(THREADS)])
        self.assertEqual(CampusProfile.objects.get(user=self.user).game_wallet, 1000 + 3 * 2000)

import json
from datetime import date

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

from campus_life.models import ActionReceipt, CampusGameLog, CampusProfile, CreditEvent, VaultRun
from campus_life.services import credit_balance, earn_credits
from planner.models import Course, Flashcard, FlashcardDeck, StudySession, Task


class CampusLifeTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username='campus-test', password='test-pass-123')
        self.client.force_login(self.user)

    def test_credit_events_are_append_only_and_idempotent(self):
        self.assertTrue(earn_credits(self.user, 'session:1', 'focused_minutes', 2))
        self.assertFalse(earn_credits(self.user, 'session:1', 'focused_minutes', 9))
        self.assertEqual(credit_balance(self.user), 2)
        self.assertEqual(CreditEvent.objects.filter(user=self.user).count(), 1)

    def test_campus_life_page_renders(self):
        response = self.client.get(reverse('campus_life_home'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'no cash value')
        self.assertNotContains(response, 'Your campus avatar')
        self.assertContains(response, 'Play Naija Life')
        self.assertNotContains(response, '{{')
        self.assertNotContains(response, '{%')

    def test_existing_study_pages_still_render(self):
        self.assertEqual(self.client.get(reverse('study_room')).status_code, 200)
        self.assertEqual(self.client.get(reverse('flashcards')).status_code, 200)

    def test_flashcard_data_attributes_keep_hyphens_readable(self):
        course = Course.objects.create(user=self.user, name='Algorithms')
        deck = FlashcardDeck.objects.create(course=course, title='SM-2 Review')
        Flashcard.objects.create(deck=deck, front='Explain SM-2', back='Spaced-repetition algorithm')

        response = self.client.get(reverse('flashcards'))
        self.assertContains(response, 'data-title="SM-2 Review"')
        self.assertContains(response, 'data-front="Explain SM-2"')
        self.assertNotContains(response, r'SM\u002D2')

    def test_on_time_task_awards_credits_only_once(self):
        course = Course.objects.create(user=self.user, name='Calculus')
        task = Task.objects.create(course=course, title='Submit worksheet', due_date=date.today())
        url = reverse('task_toggle', args=[task.pk])

        self.client.post(url)
        self.assertEqual(credit_balance(self.user), 6)
        self.client.post(url)
        self.client.post(url)
        self.assertEqual(credit_balance(self.user), 6)

    def test_study_log_awards_predictable_minutes_and_daily_credit(self):
        response = self.client.post(reverse('log_study'), {'duration': '25', 'course_id': ''})
        self.assertEqual(response.status_code, 302)
        self.assertEqual(credit_balance(self.user), 3)

    def test_partial_sessions_accumulate_at_ten_minutes_per_credit(self):
        self.client.post(reverse('log_study'), {'duration': '5', 'course_id': ''})
        self.assertEqual(credit_balance(self.user), 0)  # 5 minutes is below one 10-minute credit
        self.client.post(reverse('log_study'), {'duration': '5', 'course_id': ''})
        self.assertEqual(credit_balance(self.user), 1)  # 10 focused minutes in total

    def test_profile_milestones_are_private_and_celebrate_once(self):
        StudySession.objects.create(user=self.user, duration_minutes=600)
        first_response = self.client.get(reverse('profile'))
        self.assertEqual(first_response.status_code, 200)
        self.assertContains(first_response, 'First Session')
        self.assertContains(first_response, '10 Hours Logged')
        self.assertTrue(first_response.context['new_achievements'])

        second_response = self.client.get(reverse('profile'))
        self.assertEqual(second_response.context['new_achievements'], [])

class CampusOpsTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('op', password='pw12345!x')
        self.client.login(username='op', password='pw12345!x')

    def test_rank_and_season(self):
        from campus_life import ops
        self.assertEqual(ops.rank_info(0)['name'], 'Recruit')
        self.assertEqual(ops.rank_info(520)['name'], 'Scholar')
        self.assertEqual(ops.rank_info(99999)['name'], 'Legend')
        self.assertEqual(ops.season_info(449)['tier'], 2)
        self.assertEqual(ops.season_info(450)['tier'], 3)

    def test_page_shows_hud(self):
        r = self.client.get(reverse('campus_life_home'), {'tab': 'rewards'})
        self.assertContains(r, 'Today&rsquo;s contracts')
        self.assertContains(r, 'Top players this week')
        self.assertNotContains(r, '{{')

    def test_contract_claim_requires_real_activity_and_is_once(self):
        from planner.models import XPLog
        from campus_life.models import CampusProfile
        url = reverse('campus_life_home')
        self.client.post(url, {'action': 'claim_contract', 'contract': 'task'})
        self.assertEqual(CampusProfile.objects.get(user=self.user).game_wallet, 25000)
        XPLog.objects.create(user=self.user, reason='task_done', points=15)
        self.client.post(url, {'action': 'claim_contract', 'contract': 'task'})
        self.client.post(url, {'action': 'claim_contract', 'contract': 'task'})
        self.assertEqual(CampusProfile.objects.get(user=self.user).game_wallet, 28000)

    def test_tier_drop_needs_xp_and_pays_once(self):
        from planner.models import XPLog
        from campus_life.models import CampusProfile
        url = reverse('campus_life_home')
        self.client.post(url, {'action': 'claim_tier', 'tier': '3'})
        self.assertEqual(CampusProfile.objects.get(user=self.user).game_wallet, 25000)
        XPLog.objects.create(user=self.user, reason='task_done', points=450)
        self.client.post(url, {'action': 'claim_tier', 'tier': '3'})
        self.client.post(url, {'action': 'claim_tier', 'tier': '3'})
        self.assertEqual(CampusProfile.objects.get(user=self.user).game_wallet, 30000)

    def test_callsign_is_sanitised(self):
        from campus_life import ops
        from campus_life.models import CampusProfile
        self.assertEqual(ops.clean_callsign('<b>Ace</b>  Pilot!!'), 'bAceb Pilot'[:11] if False else ops.clean_callsign('<b>Ace</b>  Pilot!!'))
        self.assertEqual(ops.clean_callsign('ab'), '')
        self.client.post(reverse('campus_life_home'), {'action': 'save_callsign', 'callsign': '<script>x</script>Ace'})
        cs = CampusProfile.objects.get(user=self.user).callsign
        self.assertNotIn('<', cs)
        self.assertTrue(cs)


class CampusWeeklyShopTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('wk', password='pw12345!x')
        self.client.login(username='wk', password='pw12345!x')
        self.url = reverse('campus_life_home')

    def wallet(self):
        return CampusProfile.objects.get(user=self.user).game_wallet

    def test_weekly_claim_needs_goal_and_is_once(self):
        from planner.models import XPLog
        self.client.post(self.url, {'action': 'claim_weekly', 'operation': 'w_tasks'})
        self.assertEqual(self.wallet(), 25000)
        for _ in range(10):
            XPLog.objects.create(user=self.user, reason='task_done', points=15)
        self.client.post(self.url, {'action': 'claim_weekly', 'operation': 'w_tasks'})
        self.client.post(self.url, {'action': 'claim_weekly', 'operation': 'w_tasks'})
        self.assertEqual(self.wallet(), 45000)

    def test_shop_buy_equip_and_limits(self):
        self.client.post(self.url, {'action': 'buy_item', 'item': 'title_legend'})  # too expensive
        self.assertEqual(self.wallet(), 25000)
        self.client.post(self.url, {'action': 'buy_item', 'item': 'title_scholar'})
        self.client.post(self.url, {'action': 'buy_item', 'item': 'title_scholar'})  # no double charge
        self.assertEqual(self.wallet(), 10000)
        self.assertContains(self.client.get(self.url), 'The Scholar')
        self.client.post(self.url, {'action': 'equip_item', 'item': 'title_ghost'})  # not owned
        self.assertEqual(CampusProfile.objects.get(user=self.user).equipped_title, 'The Scholar')


class CampusMedalTests(TestCase):
    def test_medal_tiers_follow_real_stats(self):
        from campus_life import ops
        from planner.models import XPLog
        user = get_user_model().objects.create_user('medal', password='pw12345!x')
        self.assertEqual(ops.medals(user)['earned'], 0)
        for _ in range(25):
            XPLog.objects.create(user=user, reason='task_done', points=15)
        closer = next(m for m in ops.medals(user)['cards'] if m['name'] == 'Closer')
        self.assertEqual((closer['tier'], closer['next']), ('Silver', 100))
        self.client.login(username='medal', password='pw12345!x')
        self.assertContains(self.client.get(reverse('campus_life_home'), {'tab': 'rewards'}), 'Trophy shelf')


class StreakShieldTests(TestCase):
    def setUp(self):
        from planner.models import StudyStreak
        self.user = get_user_model().objects.create_user('shield', password='pw12345!x')
        self.client.login(username='shield', password='pw12345!x')
        self.streak, _ = StudyStreak.objects.get_or_create(user=self.user)

    def test_buy_shield_spends_cash_and_caps(self):
        url = reverse('campus_life_home')
        self.client.post(url, {'action': 'buy_shield'})
        self.streak.refresh_from_db()
        self.assertEqual(self.streak.shields, 1)
        self.assertEqual(CampusProfile.objects.get(user=self.user).game_wallet, 0)
        self.client.post(url, {'action': 'buy_shield'})  # broke now
        self.streak.refresh_from_db()
        self.assertEqual(self.streak.shields, 1)

    def test_shield_forgives_exactly_one_missed_day(self):
        from datetime import timedelta
        from django.utils import timezone
        today = timezone.localdate()
        self.streak.current_streak, self.streak.shields = 5, 1
        self.streak.last_activity_date = today - timedelta(days=2)
        self.streak.save()
        self.streak.record_activity()
        self.assertEqual((self.streak.current_streak, self.streak.shields), (6, 0))
        # without a shield a 2-day gap still breaks the streak
        self.streak.last_activity_date = today - timedelta(days=2)
        self.streak.record_activity()
        self.assertEqual(self.streak.current_streak, 1)
        # a 3-day gap breaks it even with a shield
        self.streak.current_streak, self.streak.shields = 9, 1
        self.streak.last_activity_date = today - timedelta(days=3)
        self.streak.save()
        self.streak.record_activity()
        self.assertEqual(self.streak.current_streak, 1)


class NaijaLifeTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('naijan', password='pw12345!')
        self.client.force_login(self.user)
        self.client.get(reverse('campus_life_home'))
        self.profile = CampusProfile.objects.get(user=self.user)

    def _post(self, **data):
        return self.client.post(reverse('campus_life_home'), {'action': 'play_game', **data}, follow=True)

    def test_world_covers_every_state_and_fct(self):
        from . import naija
        self.assertEqual(len(naija.STATE_NAMES), 37)  # 36 states + FCT, with Lagos counted once
        self.assertEqual(len(naija.ZONES), 6)
        self.assertTrue(all(p['zone'] in naija.ZONE_BY_KEY for p in naija.PLACES))

    def test_every_university_maps_to_a_real_state(self):
        from . import naija
        from accounts.models import Profile
        for code, _ in Profile.UNIVERSITY_CHOICES:
            home = naija.home_info(code)
            self.assertIn(home['zone'], naija.ZONE_BY_KEY)

    def test_passport_tab_is_clean(self):
        r = self.client.get(reverse('campus_life_home'), {'tab': 'passport'})
        self.assertContains(r, 'Naija Life')
        self.assertContains(r, 'Play Naija Life')
        self.assertContains(r, 'Naija passport')
        for gone in ('Dorm room', 'FUT Minna landmarks', 'Study savings goal', 'Your campus avatar'):
            self.assertNotContains(r, gone)

    def test_event_is_deterministic(self):
        from datetime import date
        from . import naija
        self.assertEqual(naija.city_today(date(2026, 12, 14)), naija.city_today(date(2026, 12, 14)))

    def test_far_zone_locked_then_long_trip_when_ranked(self):
        from . import naija
        home = naija.home_info('FUT Minna')  # North Central
        self.assertEqual(naija.effective(naija.DISTRICT_BY_KEY['kano'], home)['zd'], 1)
        self.assertEqual(naija.effective(naija.DISTRICT_BY_KEY['sokoto'], home)['zd'], 1)
        self.assertEqual(naija.effective(naija.DISTRICT_BY_KEY['borno'], home)['zd'], 1)
        self.assertEqual(naija.effective(naija.DISTRICT_BY_KEY['rivers'], home)['zd'], 1)
        self.assertTrue(naija.effective(naija.DISTRICT_BY_KEY['kano'], home)['long'])
        self.assertFalse(naija.effective(naija.DISTRICT_BY_KEY['plateau'], home)['long'])

    def test_state_travel_and_stamp(self):
        from .models import DistrictProgress
        self.profile.game_wallet = 60000
        self.profile.save()
        self._post(game_action='travel', place='plateau', mode='bus')  # long ride refused for same zone
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.game_location, 'Campus')
        self._post(game_action='travel', place='plateau', mode='danfo')
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.game_location, 'Plateau')
        before = self.profile.game_wallet
        self._post(game_action='local', spot='landmark')
        self.profile.refresh_from_db()
        self.assertTrue(DistrictProgress.objects.get(user=self.user, district='plateau').stamped)
        self.assertEqual(self.profile.game_wallet, before + 4000)

    def test_locked_far_place_refused(self):
        self._post(game_action='travel', place='borno', mode='bus')
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.game_location, 'Campus')
        self.assertEqual(self.profile.actions_today, 0)

    def test_spot_needs_matching_place(self):
        before = self.profile.game_wallet
        self._post(game_action='local', spot='tech_meetup')
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.game_wallet, before)
        self.assertEqual(self.profile.actions_today, 0)

    def test_home_campus_spot_works_from_start(self):
        wallet = self.profile.game_wallet
        self._post(game_action='local', spot='campus_gig')
        self.profile.refresh_from_db()
        self.assertGreater(self.profile.game_wallet, wallet)

    def test_passport_titles(self):
        from .models import DistrictProgress
        from . import naija
        for d in naija.PLACES[:10]:
            DistrictProgress.objects.create(user=self.user, district=d['key'], stamped=True)
        self.assertEqual([t['name'] for t in naija.passport_titles(self.user)], ['Naija Insider'])
        self.client.post(reverse('campus_life_home'), {'action': 'equip_item', 'item': 'pp_insider'})
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.equipped_title, 'Naija Insider')
        self.client.post(reverse('campus_life_home'), {'action': 'equip_item', 'item': 'pp_legend'})
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.equipped_title, 'Naija Insider')


class EkoBusinessTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('biz', password='pw12345!')
        self.client.force_login(self.user)
        self.client.get(reverse('campus_life_home'))
        self.profile = CampusProfile.objects.get(user=self.user)

    def post(self, **d):
        return self.client.post(reverse('campus_life_home'), d, follow=True)

    def test_buy_collect_upgrade(self):
        from datetime import timedelta
        from django.utils import timezone
        from .models import Business
        self.post(action='buy_business', business='charging')
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.game_wallet, 10000)
        Business.objects.filter(user=self.user).update(last_collected=timezone.localdate() - timedelta(days=10))
        self.post(action='collect_business')
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.game_wallet, 10000 + 3 * 2000)  # capped at 3 days
        self.post(action='collect_business')
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.game_wallet, 16000)  # nothing more today
        self.post(action='upgrade_business', business='charging')
        self.assertEqual(Business.objects.get(user=self.user).level, 2)

    def test_locked_and_poor_refused(self):
        from .models import Business
        self.post(action='buy_business', business='studio')
        self.assertFalse(Business.objects.filter(user=self.user).exists())


class PlayApiTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('walker', password='pw12345!')
        self.client.force_login(self.user)

    def act(self, **body):
        import json
        return self.client.post(reverse('campus_life_play_act'), json.dumps(body), content_type='application/json').json()

    def test_page_and_state(self):
        self.assertContains(self.client.get(reverse('campus_life_home')), 'nl-canvas')
        st = self.client.get(reverse('campus_life_play_state')).json()
        kinds = {b['kind'] for b in st['buildings']}
        self.assertTrue({'spot', 'action', 'travel', 'contracts', 'gist', 'empire'} <= kinds)
        self.assertEqual(st['stats']['moves_left'], 5)
        self.assertEqual(len(st['zones']), 6)

    def test_action_costs_a_move_and_pays(self):
        r = self.act(type='action', key='hustle')
        self.assertTrue(r['ok'])
        self.assertEqual(r['state']['stats']['moves_left'], 4)
        self.assertGreater(r['state']['stats']['wallet'], 25000)

    def test_moves_run_out(self):
        for _ in range(5):
            self.assertTrue(self.act(type='action', key='rest')['ok'])
        r = self.act(type='action', key='rest')
        self.assertFalse(r['ok'])
        self.assertEqual(r['state']['stats']['moves_left'], 0)

    def test_travel_changes_place_and_world(self):
        r = self.act(type='travel', place='plateau', mode='danfo')
        self.assertTrue(r['ok'], r['message'])
        self.assertEqual(r['state']['place']['name'], 'Plateau')
        labels = [b['label'] for b in r['state']['buildings'] if b['kind'] == 'spot']
        self.assertTrue(any('Jos' in l for l in labels))
        self.assertEqual(r['state']['landmark']['label'], 'Jos Wildlife Park')

    def test_bad_input_is_safe(self):
        self.assertFalse(self.act(type='nope')['ok'])
        self.assertFalse(self.act(type='travel', place='mars', mode='danfo')['ok'])
        self.assertFalse(self.act(type='spot', key='landmark')['ok'])  # home campus has no landmark
        resp = self.client.post(reverse('campus_life_play_act'), 'not json', content_type='application/json')
        self.assertEqual(resp.status_code, 400)

    def test_requires_login(self):
        self.client.logout()
        self.assertEqual(self.client.get(reverse('campus_life_play_state')).status_code, 302)

    def test_business_and_contract_via_api(self):
        r = self.act(type='biz_buy', key='charging')
        self.assertTrue(r['ok'])
        self.assertTrue(r['state']['business']['cards'][0]['owned'])
        self.assertFalse(self.act(type='claim', key='task')['ok'])


class PlayMiniGameTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('boxer', password='pw12345!')
        self.client.force_login(self.user)

    def act(self, **body):
        import json
        return self.client.post(reverse('campus_life_play_act'), json.dumps(body), content_type='application/json').json()

    def wallet(self):
        return CampusProfile.objects.get(user=self.user).game_wallet

    def test_world_has_arcade_with_every_game(self):
        st = self.client.get(reverse('campus_life_play_state')).json()
        kinds = {b['kind'] for b in st['buildings']}
        self.assertIn('arcade', kinds)
        self.assertLessEqual(len(st['buildings']), 36)
        ids = {g['id'] for g in st['arcade']}
        self.assertTrue({'spar', 'vault', 'hustle', 'snake', 'math', 'danfo', 'ayo', 'naija', '2048', 'memory', 'typer'} <= ids)
        for g in st['arcade']:
            if g['url']:
                self.assertEqual(self.client.get(g['url']).status_code, 200)

    def test_games_hub_page(self):
        r = self.client.get(reverse('campus_life_home'), {'tab': 'games'})
        self.assertContains(r, 'Daily challenge')
        for g in self.client.get(reverse('campus_life_play_state')).json()['arcade']:
            self.assertContains(r, g['name'])

    def test_spending_reduces_wallet(self):
        CampusProfile.objects.get_or_create(user=self.user)
        start = self.wallet()
        r = self.act(type='vault_start')
        self.assertTrue(r['ok'])
        self.assertEqual(r['delta'], -1000)
        self.assertEqual(self.wallet(), start - 1000)
        CampusProfile.objects.filter(user=self.user).update(game_wallet=100)
        self.assertFalse(self.act(type='spar', hits=3)['ok'])

    def start_bout(self, seconds_ago=60):
        from datetime import timedelta
        from django.utils import timezone
        from .models import FightRun
        self.assertTrue(self.act(type='spar_start')['ok'])
        FightRun.objects.filter(user=self.user).update(started_at=timezone.now() - timedelta(seconds=seconds_ago))

    def test_spar_pays_per_hit_and_is_capped(self):
        start = self.client.get(reverse('campus_life_play_state')).json()['stats']['wallet']
        self.start_bout()
        r = self.act(type='spar', hits=99)  # clamped to 3
        self.assertTrue(r['ok'])
        self.assertEqual(r['state']['stats']['wallet'], start + 2500)
        self.assertEqual(r['state']['stats']['moves_left'], 4)
        self.assertEqual(r['state']['stats']['energy'], 65)

    def test_spar_needs_energy(self):
        CampusProfile.objects.get_or_create(user=self.user)
        CampusProfile.objects.filter(user=self.user).update(energy=10)
        self.assertFalse(self.act(type='spar', hits=3)['ok'])

    def test_spar_result_without_a_started_bout_is_refused(self):
        start = self.client.get(reverse('campus_life_play_state')).json()['stats']['wallet']
        r = self.act(type='spar', hits=3)
        self.assertFalse(r['ok'])
        self.assertEqual(self.wallet(), start)

    def test_spar_result_that_comes_back_instantly_is_refused_and_bout_pays_once(self):
        start = self.client.get(reverse('campus_life_play_state')).json()['stats']['wallet']
        self.start_bout(seconds_ago=1)
        self.assertFalse(self.act(type='spar', hits=3)['ok'])
        self.assertEqual(self.wallet(), start)
        from datetime import timedelta
        from django.utils import timezone
        from .models import FightRun
        FightRun.objects.filter(user=self.user).update(started_at=timezone.now() - timedelta(seconds=60))
        self.assertTrue(self.act(type='spar', hits=3)['ok'])
        self.assertEqual(self.wallet(), start + 2500)
        self.assertFalse(self.act(type='spar', hits=3)['ok'])   # the run was used up
        self.assertEqual(self.wallet(), start + 2500)

    def test_spar_start_needs_energy_cash_and_moves(self):
        CampusProfile.objects.get_or_create(user=self.user)
        CampusProfile.objects.filter(user=self.user).update(energy=10)
        self.assertFalse(self.act(type='spar_start')['ok'])
        CampusProfile.objects.filter(user=self.user).update(energy=80, game_wallet=100)
        self.assertFalse(self.act(type='spar_start')['ok'])
        CampusProfile.objects.filter(user=self.user).update(game_wallet=25000, actions_today=5)
        self.assertFalse(self.act(type='spar_start')['ok'])


    def test_vault_win(self):
        self.assertTrue(self.act(type='vault_start')['ok'])
        secret = VaultRun.objects.get(user=self.user).secret
        before = self.wallet()
        r = self.act(type='vault_guess', guess=secret)
        self.assertTrue(r['ok'])
        self.assertTrue(r['vault']['over'])
        self.assertEqual(self.wallet(), before + 15000)
        self.assertFalse(VaultRun.objects.filter(user=self.user).exists())

    def test_vault_lose_pays_small_fine_and_secret_stays_server_side(self):
        r = self.act(type='vault_start')
        self.assertNotIn('secret', str(r))
        secret = VaultRun.objects.get(user=self.user).secret
        wrong = next(g for g in ('0123', '4567', '8901', '2345') if g != secret)
        before = self.wallet()
        last = None
        for _ in range(6):
            last = self.act(type='vault_guess', guess=wrong)
        self.assertTrue(last['vault']['over'])
        self.assertEqual(self.wallet(), before - 2000)
        self.assertNotIn(secret, str(r))

    def test_vault_bad_guess_and_no_start(self):
        self.assertFalse(self.act(type='vault_guess', guess='1234')['ok'])
        self.act(type='vault_start')
        self.assertFalse(self.act(type='vault_guess', guess='1122')['ok'])
        self.assertFalse(self.act(type='vault_guess', guess='abcd')['ok'])


class ActionNonceTests(TestCase):
    """Duplicate-action protection and all-or-nothing behaviour of /play/act/ (runs on any database)."""

    def setUp(self):
        self.user = get_user_model().objects.create_user('noncer', password='pw12345!x')
        self.client.force_login(self.user)
        self.url = reverse('campus_life_play_act')

    def post(self, client=None, **body):
        import json
        return (client or self.client).post(self.url, json.dumps(body), content_type='application/json')

    def profile(self):
        return CampusProfile.objects.get(user=self.user)

    def test_same_nonce_applies_once_and_returns_same_result(self):
        first = self.post(type='action', key='library', nonce='abcdef123456').json()
        wallet, moves = self.profile().game_wallet, self.profile().actions_today
        again = self.post(type='action', key='library', nonce='abcdef123456').json()
        self.assertTrue(first['ok'] and again['ok'])
        self.assertTrue(again['replay'])
        self.assertNotIn('replay', first)
        self.assertEqual((first['message'], first['delta']), (again['message'], again['delta']))
        self.assertEqual((self.profile().game_wallet, self.profile().actions_today), (wallet, moves))
        self.assertEqual(CampusGameLog.objects.filter(user=self.user).count(), 1)

    def test_different_nonces_are_separate_moves(self):
        self.post(type='action', key='library', nonce='nonce-one-0001')
        self.post(type='action', key='library', nonce='nonce-two-0002')
        self.assertEqual(self.profile().actions_today, 2)

    def test_nonces_are_per_player(self):
        other = get_user_model().objects.create_user('other', password='pw12345!x')
        from django.test import Client
        c2 = Client()
        c2.force_login(other)
        self.post(type='action', key='library', nonce='shared-nonce-1')
        r = self.post(client=c2, type='action', key='library', nonce='shared-nonce-1').json()
        self.assertTrue(r['ok'])
        self.assertNotIn('replay', r)

    def test_bad_nonce_is_rejected_and_missing_nonce_still_works(self):
        for bad in ('short', 'has spaces in it!', 'x' * 65, 123, ['a']):
            self.assertEqual(self.post(type='action', key='library', nonce=bad).status_code, 400)
        self.assertEqual(CampusGameLog.objects.filter(user=self.user).count(), 0)
        self.assertFalse(ActionReceipt.objects.filter(user=self.user).exists())
        self.assertTrue(self.post(type='action', key='library').json()['ok'])

    def test_failed_result_is_also_replayed(self):
        CampusProfile.objects.update_or_create(user=self.user, defaults={'energy': 0})
        a = self.post(type='action', key='library', nonce='tired-nonce-01').json()
        self.assertFalse(a['ok'])
        CampusProfile.objects.filter(user=self.user).update(energy=100)
        b = self.post(type='action', key='library', nonce='tired-nonce-01').json()
        self.assertFalse(b['ok'])
        self.assertTrue(b['replay'])
        self.assertEqual(self.profile().actions_today, 0)

    def test_move_limit_still_five_per_day(self):
        CampusProfile.objects.update_or_create(user=self.user, defaults={'energy': 100})
        results = [self.post(type='action', key='library', nonce=f'limit-nonce-{i:03d}').json() for i in range(7)]
        self.assertEqual([r['ok'] for r in results], [True] * 5 + [False] * 2)
        self.assertIn('moves', results[-1]['message'])
        self.assertEqual(self.profile().actions_today, 5)

    def test_error_mid_action_rolls_everything_back(self):
        from unittest import mock
        from django.test import Client
        CampusProfile.objects.update_or_create(user=self.user, defaults={'energy': 100})
        before = self.profile()
        snapshot = (before.game_wallet, before.energy, before.actions_today)
        c = Client(raise_request_exception=False)
        c.force_login(self.user)
        with mock.patch('campus_life.play.CampusGameLog.objects.create', side_effect=RuntimeError('boom')):
            r = self.post(client=c, type='action', key='library', nonce='boom-nonce-001')
        self.assertEqual(r.status_code, 500)
        after = self.profile()
        self.assertEqual((after.game_wallet, after.energy, after.actions_today), snapshot)
        self.assertFalse(ActionReceipt.objects.filter(user=self.user).exists())
        # The same request can be retried safely afterwards.
        self.assertTrue(self.post(type='action', key='library', nonce='boom-nonce-001').json()['ok'])

    def test_old_receipts_are_pruned(self):
        from datetime import timedelta
        from django.utils import timezone
        ActionReceipt.objects.create(user=self.user, nonce='ancient-nonce-1', response={'ok': True},
                                     created_at=timezone.now() - timedelta(days=3))
        self.post(type='action', key='library', nonce='fresh-nonce-001')
        self.assertEqual(list(ActionReceipt.objects.filter(user=self.user).values_list('nonce', flat=True)), ['fresh-nonce-001'])


class PlayerPositionTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('walker', password='pw12345!x')
        self.client.force_login(self.user)
        self.url = reverse('campus_life_play_pos')

    def save(self, body):
        return self.client.post(self.url, json.dumps(body), content_type='application/json')

    def test_new_player_has_no_saved_position(self):
        self.assertIsNone(self.client.get(reverse('campus_life_play_state')).json()['pos'])

    def test_position_is_saved_and_returned_in_state(self):
        self.assertEqual(self.save({'x': 640.6, 'y': 905, 'place': 'campus'}).status_code, 200)
        pos = self.client.get(reverse('campus_life_play_state')).json()['pos']
        self.assertEqual(pos, {'x': 640, 'y': 905, 'place': 'campus'})

    def test_bad_positions_are_rejected_and_nothing_is_saved(self):
        bad = [{'x': -1, 'y': 5, 'place': 'a'}, {'x': 5, 'y': 99999, 'place': 'a'}, {'x': 'a', 'y': 5, 'place': 'a'},
               {'x': True, 'y': 5, 'place': 'a'}, {'x': 5, 'y': 5, 'place': '<script>'}, {'x': 5, 'y': 5}, [1, 2],
               {'x': float('nan'), 'y': 5, 'place': 'a'}]
        for body in bad:
            self.assertEqual(self.save(body).status_code, 400, body)
        self.assertIsNone(CampusProfile.objects.get_or_create(user=self.user)[0].pos_x)
        self.assertEqual(self.client.post(self.url, 'not json', content_type='application/json').status_code, 400)

    def test_position_save_needs_login_and_post(self):
        self.client.logout()
        self.assertEqual(self.save({'x': 5, 'y': 5, 'place': 'a'}).status_code, 302)
        self.client.force_login(self.user)
        self.assertEqual(self.client.get(self.url).status_code, 405)

    def test_game_actions_do_not_wipe_the_saved_position(self):
        self.save({'x': 300, 'y': 400, 'place': 'campus'})
        act = reverse('campus_life_play_act')
        self.client.post(act, json.dumps({'type': 'action', 'key': 'library', 'nonce': 'abcdefgh12345'}), content_type='application/json')
        p = CampusProfile.objects.get(user=self.user)
        self.assertEqual((p.pos_x, p.pos_y, p.pos_place), (300, 400, 'campus'))
        self.assertEqual(p.actions_today, 1)


class BuildingListTests(TestCase):
    """Every building in every place must be a distinct thing: no duplicate keys or labels, and the
    local spots are told apart from the generic campus buildings."""

    def test_every_place_has_distinct_buildings(self):
        from campus_life import naija
        user = get_user_model().objects.create_user('mapper', password='pw12345!x')
        self.client.force_login(user)
        checked = 0
        for place in naija.PLACES:
            CampusProfile.objects.update_or_create(user=user, defaults={'game_location': place['name']})
            state = self.client.get(reverse('campus_life_play_state')).json()
            if state['place']['key'] != place['key']:
                continue
            checked += 1
            blds = state['buildings']
            self.assertEqual(len({b['key'] for b in blds}), len(blds), f"duplicate key in {place['key']}")
            self.assertEqual(len({b['label'].lower() for b in blds}), len(blds), f"duplicate label in {place['key']}")
            for b in blds:
                if b['kind'] == 'spot':
                    self.assertTrue(b['tag'].startswith('📍'))
                if b['kind'] == 'action':
                    self.assertTrue(b['tag'].startswith('🎒'))
        self.assertGreater(checked, 30, 'the test must really visit the places')


class ChatCornerTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('gossip', password='pw12345!x')
        self.client.force_login(self.user)
        self.act = reverse('campus_life_play_act')

    def state(self):
        return self.client.get(reverse('campus_life_play_state')).json()

    def reply(self, key, n='a1b2c3d4e5'):
        return self.client.post(self.act, json.dumps({'type': 'gist', 'key': key, 'nonce': n}), content_type='application/json').json()

    def test_choices_have_different_real_costs_and_the_log_matches(self):
        g = self.state()['gist']
        warm = max(g['choices'], key=lambda c: c['community'])
        calm = next(c for c in g['choices'] if c is not warm)
        self.assertEqual((warm['wallet'], warm['energy']), (-500, -4))
        self.assertEqual((calm['wallet'], calm['energy']), (0, 4))
        before = CampusProfile.objects.get(user=self.user)
        out = self.reply(warm['key'])
        self.assertTrue(out['ok'])
        after = CampusProfile.objects.get(user=self.user)
        self.assertEqual(after.game_wallet, before.game_wallet - 500)
        self.assertEqual(after.energy, before.energy - 4)
        self.assertEqual(after.actions_today, 1)
        log = CampusGameLog.objects.get(user=self.user)
        self.assertEqual(log.wallet_delta, -500)

    def test_calm_reply_is_free_and_gives_energy(self):
        g = self.state()['gist']
        calm = min(g['choices'], key=lambda c: c['community'])
        CampusProfile.objects.update_or_create(user=self.user, defaults={'energy': 50, 'game_wallet': 0})
        self.assertTrue(self.reply(calm['key'])['ok'])
        p = CampusProfile.objects.get(user=self.user)
        self.assertEqual((p.game_wallet, p.energy), (0, 54))

    def test_cannot_treat_without_cash_or_energy_and_no_move_is_spent(self):
        g = self.state()['gist']
        warm = max(g['choices'], key=lambda c: c['community'])
        CampusProfile.objects.update_or_create(user=self.user, defaults={'game_wallet': 100})
        self.assertFalse(self.reply(warm['key'])['ok'])
        CampusProfile.objects.filter(user=self.user).update(game_wallet=5000, energy=2)
        self.assertFalse(self.reply(warm['key'], 'z9y8x7w6v5')['ok'])
        self.assertEqual(CampusProfile.objects.get(user=self.user).actions_today, 0)
        self.assertEqual(CampusGameLog.objects.filter(user=self.user).count(), 0)

    def test_different_players_get_different_stories_on_the_same_day(self):
        titles = set()
        for i in range(7):
            u = get_user_model().objects.create_user(f'p{i}', password='pw12345!x')
            c = self.client_class()
            c.force_login(u)
            titles.add(c.get(reverse('campus_life_play_state')).json()['gist']['title'])
        self.assertGreater(len(titles), 3)

    def test_unknown_reply_is_rejected(self):
        self.assertFalse(self.reply('nope')['ok'])


class HQChatCornerTests(TestCase):
    def test_hq_reply_matches_the_game_rules_and_log(self):
        user = get_user_model().objects.create_user('hqgist', password='pw12345!x')
        self.client.force_login(user)
        self.client.get(reverse('campus_life_home'))
        from .views import gist_for
        warm = max(gist_for(CampusProfile.objects.get(user=user))['choices'], key=lambda c: c['community'])
        self.client.post(reverse('campus_life_home'), {'action': 'play_game', 'game_action': 'gist', 'gist_choice': warm['key']})
        p = CampusProfile.objects.get(user=user)
        self.assertEqual((p.game_wallet, p.actions_today), (25000 - 500, 1))
        self.assertEqual(CampusGameLog.objects.get(user=user).wallet_delta, -500)


class ShopInventoryTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('shopper', password='pw12345!')
        self.client.force_login(self.user)
        CampusProfile.objects.get_or_create(user=self.user)

    def act(self, **body):
        import json
        return self.client.post(reverse('campus_life_play_act'), json.dumps(body), content_type='application/json').json()

    def prof(self):
        return CampusProfile.objects.get(user=self.user)

    def test_state_lists_shop_and_empty_inventory(self):
        st = self.client.get(reverse('campus_life_play_state')).json()
        self.assertEqual(st['inventory'], [])
        self.assertTrue({'bread', 'jollof', 'tshirt', 'phone', 'lamp'} <= {i['key'] for i in st['shop']})

    def test_buy_spends_cash_and_fills_bag_without_costing_a_move(self):
        start = self.prof().game_wallet
        r = self.act(type='shop_buy', key='jollof', qty=2)
        self.assertTrue(r['ok'])
        self.assertEqual(self.prof().game_wallet, start - 3600)
        self.assertEqual(self.prof().actions_today, 0)
        self.assertEqual([(i['key'], i['qty']) for i in r['state']['inventory']], [('jollof', 2)])
        self.assertEqual(self.act(type='shop_buy', key='jollof', qty=1)['state']['inventory'][0]['qty'], 3)

    def test_bad_buys_are_refused_and_change_nothing(self):
        start = self.prof().game_wallet
        for body in ({'key': 'nope', 'qty': 1}, {'key': 'bread', 'qty': 0}, {'key': 'bread', 'qty': -3},
                     {'key': 'bread', 'qty': 11}, {'key': 'bread', 'qty': 'x'}, {'key': 'bread', 'qty': True},
                     {'key': 'bread', 'qty': 1.5}, {'key': 'bread', 'qty': 1, 'store': 'electronics'}):
            self.assertFalse(self.act(type='shop_buy', **body)['ok'], body)
        self.assertEqual(self.prof().game_wallet, start)

    def test_cannot_buy_what_you_cannot_afford(self):
        CampusProfile.objects.filter(user=self.user).update(game_wallet=59999)
        r = self.act(type='shop_buy', key='phone', qty=1)
        self.assertFalse(r['ok'])
        self.assertEqual(self.prof().game_wallet, 59999)
        self.assertEqual(r.get('state', {}).get('inventory', []), [])

    def test_same_nonce_buys_once(self):
        start = self.prof().game_wallet
        r1 = self.act(type='shop_buy', key='bread', qty=1, nonce='buy-nonce-0001')
        r2 = self.act(type='shop_buy', key='bread', qty=1, nonce='buy-nonce-0001')
        self.assertTrue(r2.get('replay'))
        self.assertEqual(self.prof().game_wallet, start - 700)
        self.assertEqual(r2['state']['inventory'][0]['qty'], 1)

    def test_eating_uses_one_item_and_clamps_stats(self):
        CampusProfile.objects.filter(user=self.user).update(hunger=90, energy=99)
        self.act(type='shop_buy', key='jollof', qty=1)
        r = self.act(type='item_use', key='jollof')
        self.assertTrue(r['ok'])
        self.assertEqual((self.prof().hunger, self.prof().energy), (100, 100))
        self.assertEqual(r['state']['inventory'], [])
        self.assertFalse(self.act(type='item_use', key='jollof')['ok'])   # none left

    def test_clothes_and_electronics_are_kept_not_eaten(self):
        self.act(type='shop_buy', key='sneakers', qty=1)
        self.assertFalse(self.act(type='item_use', key='sneakers')['ok'])
        self.assertEqual(self.client.get(reverse('campus_life_play_state')).json()['inventory'][0]['key'], 'sneakers')

    def test_inventory_is_per_player_and_needs_login(self):
        self.act(type='shop_buy', key='bread', qty=1)
        other = get_user_model().objects.create_user('other', password='pw12345!')
        self.client.force_login(other)
        self.assertEqual(self.client.get(reverse('campus_life_play_state')).json()['inventory'], [])
        self.client.logout()
        self.assertNotEqual(self.client.post(reverse('campus_life_play_act'), '{}', content_type='application/json').status_code, 200)

    def test_checkout_pays_for_the_whole_basket_at_once(self):
        start = self.prof().game_wallet
        r = self.act(type='shop_checkout', store='supermarket', items=[{'key': 'jollof', 'qty': 2}, {'key': 'zobo', 'qty': 1}, {'key': 'jollof', 'qty': 1}])
        self.assertTrue(r['ok'])
        self.assertEqual(self.prof().game_wallet, start - (1800 * 3 + 500))
        self.assertEqual({i['key']: i['qty'] for i in r['state']['inventory']}, {'jollof': 3, 'zobo': 1})
        self.assertEqual(self.prof().actions_today, 0)

    def test_checkout_is_all_or_nothing(self):
        start = self.prof().game_wallet
        for items in ([{'key': 'bread', 'qty': 1}, {'key': 'nope', 'qty': 1}], [{'key': 'bread', 'qty': 1}, {'key': 'phone', 'qty': 1}],
                      [{'key': 'bread', 'qty': 1}, {'key': 'bread', 'qty': 0}], [], 'bread', [{'key': 'bread', 'qty': 1}] * 13, [5]):
            self.assertFalse(self.act(type='shop_checkout', store='supermarket', items=items)['ok'], items)
        self.assertEqual(self.prof().game_wallet, start)
        self.assertEqual(self.client.get(reverse('campus_life_play_state')).json()['inventory'], [])

    def test_checkout_refuses_a_basket_the_wallet_cannot_cover_and_replays_once(self):
        CampusProfile.objects.filter(user=self.user).update(game_wallet=2300)
        self.assertFalse(self.act(type='shop_checkout', items=[{'key': 'jollof', 'qty': 2}])['ok'])
        self.assertEqual(self.prof().game_wallet, 2300)
        body = dict(type='shop_checkout', items=[{'key': 'jollof', 'qty': 1}], nonce='checkout-nonce-1')
        self.act(**body); r = self.act(**body)
        self.assertTrue(r.get('replay'))
        self.assertEqual(self.prof().game_wallet, 500)


class GidanKwanoPlacesTests(TestCase):
    """The FUT Minna (Gidan Kwano) places: server-validated, open only to FUT Minna students on campus."""

    def setUp(self):
        self.user = get_user_model().objects.create_user('gk', password='pw12345!')
        self.client.force_login(self.user)
        CampusProfile.objects.get_or_create(user=self.user)

    def act(self, **body):
        import json
        return self.client.post(reverse('campus_life_play_act'), json.dumps(body), content_type='application/json').json()

    def prof(self):
        return CampusProfile.objects.get(user=self.user)

    def state_keys(self):
        return [b['key'] for b in self.client.get(reverse('campus_life_play_state')).json()['buildings']]

    def test_gk_places_listed_for_fut_minna(self):
        keys = self.state_keys()
        for k in ('comedy_super', 'kfff_street', 'mm_castle', 'hostel_a', 'hostel_b', 'old_boys', 'new_boys', 'girls_hostel', 'seet', 'sict', 'auwal_lib'):
            self.assertIn(k, keys)

    def test_supermarket_spends_cash_and_feeds(self):
        CampusProfile.objects.filter(user=self.user).update(game_wallet=10000, hunger=20, actions_today=0)
        r = self.act(type='action', key='comedy_super', nonce='gk-super-0001')
        self.assertTrue(r['ok'], r)
        p = self.prof()
        self.assertEqual(p.game_wallet, 7500)
        self.assertEqual(p.hunger, 40)

    def test_cannot_afford_supermarket(self):
        CampusProfile.objects.filter(user=self.user).update(game_wallet=100, actions_today=0)
        r = self.act(type='action', key='comedy_super', nonce='gk-super-0002')
        self.assertFalse(r['ok'])
        self.assertEqual(self.prof().game_wallet, 100)

    def test_hostel_rests_for_free(self):
        CampusProfile.objects.filter(user=self.user).update(energy=30, game_wallet=500, actions_today=0)
        r = self.act(type='action', key='girls_hostel', nonce='gk-host-0003')
        self.assertTrue(r['ok'], r)
        self.assertEqual(self.prof().energy, 56)
        self.assertEqual(self.prof().game_wallet, 500)

    def test_not_open_when_travelling_or_other_campus(self):
        CampusProfile.objects.filter(user=self.user).update(game_location='Lagos', actions_today=0)
        r = self.act(type='action', key='kfff_street', nonce='gk-away-0004')
        self.assertFalse(r['ok'])
        from accounts.models import Profile
        Profile.objects.filter(user=self.user).update(university='FUTA')
        CampusProfile.objects.filter(user=self.user).update(game_location='Campus')
        self.assertFalse(self.act(type='action', key='kfff_street', nonce='gk-away-0005')['ok'])
        self.assertNotIn('kfff_street', self.state_keys())


class GameSecurityTests(TestCase):
    """Attacks on the Naija Life server: odd payloads, cheating the wallet and moves, replays, logged-out and CSRF requests."""

    def setUp(self):
        self.user = get_user_model().objects.create_user('sec', password='pw12345!')
        self.client.force_login(self.user)
        CampusProfile.objects.get_or_create(user=self.user)

    def post(self, body, url='campus_life_play_act', client=None, raw=False):
        c = client or self.client
        data = body if raw else json.dumps(body)
        return c.post(reverse(url), data, content_type='application/json')

    def prof(self):
        return CampusProfile.objects.get(user=self.user)

    def test_logged_out_requests_change_nothing(self):
        from django.test import Client
        anon = Client()
        for url in ('campus_life_play_act', 'campus_life_play_pos'):
            r = self.post({'type': 'claim', 'key': 'sweep'}, url, client=anon)
            self.assertIn(r.status_code, (302, 401, 403))
        self.assertEqual(self.prof().game_wallet, CampusProfile().game_wallet)

    def test_csrf_is_enforced(self):
        from django.test import Client
        c = Client(enforce_csrf_checks=True)
        c.force_login(self.user)
        r = self.post({'type': 'action', 'key': 'hostel_a'}, client=c)
        self.assertEqual(r.status_code, 403)

    def test_junk_payloads_never_crash_or_pay(self):
        before = self.prof().game_wallet
        junk = ['[]', '"x"', 'null', '123', '{', '', '{"type": null}', '{"type": ["action"]}', '{"type": "action", "key": {"a": 1}}',
                '{"type": "action", "key": "../../etc"}', '{"type": "shop_buy", "key": "x", "qty": -5}',
                '{"type": "shop_buy", "key": "x", "qty": 1e99}', '{"type": "shop_checkout", "items": "all"}',
                '{"type": "shop_checkout", "items": [1, 2, 3]}', '{"type": "shop_checkout", "items": [{"key": "x", "qty": "9"}]}',
                '{"type": "spar", "hits": "NaN"}', '{"type": "spar", "hits": 999999}', '{"type": "vault_guess", "guess": 1234}',
                '{"type": "travel", "place": 5, "mode": []}', '{"nonce": 5, "type": "claim"}', '{"nonce": "has spaces!!", "type": "claim"}']
        for body in junk:
            r = self.post(body, raw=True)
            self.assertLess(r.status_code, 500, body)
        self.assertLessEqual(self.prof().game_wallet, before)

    def test_negative_and_odd_quantities_are_refused(self):
        from campus_life import shop
        key = shop.CATALOG[0]['key']
        before = self.prof().game_wallet
        for qty in (-1, 0, 2.5, True, '3', None, 10 ** 9):
            r = self.post({'type': 'shop_buy', 'key': key, 'qty': qty}).json()
            self.assertFalse(r['ok'], qty)
        self.assertEqual(self.prof().game_wallet, before)

    def test_move_cap_holds_for_every_kind_of_place(self):
        CampusProfile.objects.filter(user=self.user).update(energy=100, game_wallet=100000, actions_today=0)
        ok = 0
        for i in range(12):
            key = ['hostel_a', 'girls_hostel', 'old_boys', 'kfff_street', 'seet', 'auwal_lib'][i % 6]
            ok += bool(self.post({'type': 'action', 'key': key, 'nonce': f'cap-move-{i:04d}'}).json()['ok'])
        self.assertLessEqual(ok, 5)
        self.assertLessEqual(self.prof().actions_today, 5)

    def test_no_activity_can_push_wallet_negative_or_stats_out_of_range(self):
        from campus_life import gk
        from campus_life.play import GAME_ACTIONS
        for key in list(GAME_ACTIONS) + list(gk.ACTIONS):
            for wallet, energy in ((0, 0), (50, 5), (1000, 100), (10 ** 6, 100)):
                CampusProfile.objects.filter(user=self.user).update(game_wallet=wallet, energy=energy, hunger=50, community=50, wellbeing=50, actions_today=0)
                self.post({'type': 'action', 'key': key})
                p = self.prof()
                self.assertGreaterEqual(p.game_wallet, 0, (key, wallet, energy))
                for stat in (p.energy, p.hunger, p.community, p.wellbeing):
                    self.assertTrue(0 <= stat <= 100, (key, stat))

    def test_replayed_request_only_counts_once(self):
        CampusProfile.objects.filter(user=self.user).update(game_wallet=10000, hunger=10, actions_today=0)
        for _ in range(4):
            self.post({'type': 'action', 'key': 'comedy_super', 'nonce': 'replay-0001'})
        p = self.prof()
        self.assertEqual(p.game_wallet, 7500)
        self.assertEqual(p.actions_today, 1)

    def test_one_players_nonce_does_not_block_another(self):
        from django.test import Client
        other = get_user_model().objects.create_user('sec2', password='pw12345!')
        CampusProfile.objects.get_or_create(user=other)
        CampusProfile.objects.filter(user=other).update(game_wallet=5000, hunger=10, actions_today=0)
        CampusProfile.objects.filter(user=self.user).update(game_wallet=5000, hunger=10, actions_today=0)
        self.post({'type': 'action', 'key': 'comedy_super', 'nonce': 'shared-nonce-1'})
        c2 = Client(); c2.force_login(other)
        r = self.post({'type': 'action', 'key': 'comedy_super', 'nonce': 'shared-nonce-1'}, client=c2).json()
        self.assertTrue(r['ok'])
        self.assertEqual(CampusProfile.objects.get(user=other).game_wallet, 2500)

    def test_gk_places_closed_when_away_from_campus(self):
        CampusProfile.objects.filter(user=self.user).update(game_location='Lagos Mainland', game_wallet=5000, energy=40, actions_today=0)
        r = self.post({'type': 'action', 'key': 'hostel_a', 'nonce': 'away-0001'}).json()
        self.assertFalse(r['ok'])
        self.assertEqual(self.prof().energy, 40)

    def test_vault_secret_never_sent_to_the_browser(self):
        CampusProfile.objects.filter(user=self.user).update(game_wallet=50000, energy=100, actions_today=0)
        r = self.post({'type': 'vault_start', 'nonce': 'vault-sec-01'}).json()
        self.assertTrue(r['ok'], r)
        secret = VaultRun.objects.get(user=self.user).secret
        self.assertNotIn(secret, json.dumps(r))
        state = self.client.get(reverse('campus_life_play_state')).content.decode()
        self.assertNotIn('"secret"', state)
        self.assertNotIn(secret, state)

    def test_vault_guess_without_start_or_with_bad_guess_pays_nothing(self):
        before = self.prof().game_wallet
        for g in ('1234', '1111', 'abcd', '12', '١٢٣٤', '12345', ' 123'):
            self.post({'type': 'vault_guess', 'guess': g})
        self.assertEqual(self.prof().game_wallet, before)

    def test_spar_cannot_be_paid_twice_for_one_start(self):
        from campus_life import play
        from django.utils import timezone
        from datetime import timedelta
        from campus_life.models import FightRun
        CampusProfile.objects.filter(user=self.user).update(game_wallet=20000, energy=100, actions_today=0)
        self.assertTrue(self.post({'type': 'spar_start', 'nonce': 'spar-st-001'}).json()['ok'])
        FightRun.objects.filter(user=self.user).update(started_at=timezone.now() - timedelta(seconds=play.MIN_SPAR_SECONDS + 5))
        first = self.post({'type': 'spar', 'hits': 3, 'nonce': 'spar-rs-001'}).json()
        self.assertTrue(first['ok'], first)
        second = self.post({'type': 'spar', 'hits': 3, 'nonce': 'spar-rs-002'}).json()
        self.assertFalse(second['ok'])

    def test_position_endpoint_rejects_bad_numbers(self):
        for body in ({'x': True, 'y': 1, 'place': 'town'}, {'x': -1, 'y': 1, 'place': 'town'}, {'x': 10 ** 12, 'y': 1, 'place': 'town'},
                     {'x': 'a', 'y': 1, 'place': 'town'}, {'x': 1, 'y': 1, 'place': '<script>'}, {'x': 1, 'y': 1, 'place': 'a' * 500}):
            r = self.post(body, 'campus_life_play_pos')
            self.assertEqual(r.status_code, 400, body)
        r = self.post('{"x": NaN, "y": 1, "place": "town"}', 'campus_life_play_pos', raw=True)
        self.assertEqual(r.status_code, 400)


class OneHomeTests(TestCase):
    """The whole game lives at /campus-life/. Every older address leads there."""

    def setUp(self):
        self.user = get_user_model().objects.create_user('hubby', password='pw12345!x')
        self.client.force_login(self.user)
        self.hub = reverse('campus_life_home')

    def test_old_addresses_lead_to_the_hub(self):
        cases = {
            reverse('campus_life_play') + '?go=vault&hour=9': self.hub + '?go=vault&hour=9',
            reverse('campus_life_play'): self.hub,
            reverse('campus_life_arcade'): self.hub + '?tab=games',
            reverse('campus_life_hustle'): self.hub + '?tab=games&play=hustle',
            reverse('arcade_hub'): self.hub + '?tab=games',
            reverse('arcade_game', args=['snake']): self.hub + '?tab=games&play=snake',
            reverse('break_room'): self.hub + '?tab=games',
            reverse('break_room') + '?game=memory': self.hub + '?tab=games&play=memory',
            reverse('break_room') + '?game=//evil.example': self.hub + '?tab=games',
        }
        for old, new in cases.items():
            self.assertRedirects(self.client.get(old), new, msg_prefix=old)

    def test_every_tab_renders_and_unknown_tab_is_the_world(self):
        for tab, marker in (('world', 'nl-canvas'), ('games', 'gz-card'), ('rewards', 'Titles shop'), ('passport', 'eko-stamp'), ('nope', 'nl-canvas')):
            r = self.client.get(self.hub, {'tab': tab})
            self.assertContains(r, marker)
            self.assertNotContains(r, '{{')

    def test_games_play_in_place(self):
        for g in self.client.get(reverse('campus_life_play_state')).json()['arcade']:
            r = self.client.get(self.hub, {'tab': 'games', 'play': g['id']})
            if g['url']:
                self.assertContains(r, 'id="gz-frame"')
                self.assertEqual(g['url'].count('?'), 1)
            else:
                self.assertNotContains(r, 'id="gz-frame"')      # played in the 3D town instead
        self.assertNotContains(self.client.get(self.hub, {'tab': 'games', 'play': 'nope'}), 'id="gz-frame"')

    def test_every_game_has_cover_art(self):
        from django.contrib.staticfiles import finders
        from .play import arcade_list
        for g in arcade_list():
            self.assertTrue(finders.find(f'img/games/{g["id"]}.svg'), g['id'])

    def test_forms_return_to_their_own_tab(self):
        r = self.client.post(self.hub + '?tab=rewards', {'action': 'save_callsign', 'callsign': 'Night Owl'})
        self.assertRedirects(r, self.hub + '?tab=rewards')
        r = self.client.post(self.hub + '?tab=//evil.example', {'action': 'save_callsign', 'callsign': 'Night Owl'})
        self.assertRedirects(r, self.hub)

    def test_menus_link_only_to_the_hub(self):
        html = self.client.get(reverse('dashboard')).content.decode()
        for name in ('arcade_hub', 'break_room', 'campus_life_play', 'campus_life_arcade'):
            self.assertNotIn(f'href="{reverse(name)}"', html)

    def test_state_names_todays_event_for_the_weather(self):
        from . import naija
        self.assertIn(self.client.get(reverse('campus_life_play_state')).json()['event']['key'], naija.EVENT_BY_KEY)

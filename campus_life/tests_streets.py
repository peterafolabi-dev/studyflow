import json
import re
from datetime import timedelta
from pathlib import Path

from django.conf import settings
from django.contrib.auth.models import User
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from resources.models import CBTQuestion, QuestionBank

from . import streets
from .models import StreetsProfile


class StreetsTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('driver', password='pw-Str33ts!')
        self.client.force_login(self.user)
        self.url = reverse('campus_life_streets_api')

    def call(self, action, **data):
        r = self.client.post(self.url, json.dumps({'action': action, **data}), content_type='application/json')
        self.assertEqual(r.status_code, 200, r.content)
        return r.json()

    def profile(self):
        return StreetsProfile.objects.get(user=self.user)

    def back(self, field, seconds):
        StreetsProfile.objects.filter(user=self.user).update(**{field: timezone.now() - timedelta(seconds=seconds)})

    def test_page_opens_and_every_game_file_exists(self):
        r = self.client.get(reverse('campus_life_streets'))
        self.assertContains(r, 'Naija')
        folder = Path(settings.BASE_DIR) / 'static' / 'streets'
        source = (Path(settings.BASE_DIR) / 'static/js/streets/assets.js').read_text()
        for name in ('tunde', 'ada', 'femi', 'kabir', 'police', 'ngozi', 'oga', 'aisha', 'zee', 'tobi', 'bisi', 'uche', 'dayo', 'sedan', 'hatch', 'suv', 'pickup', 'bus', 'dream'):
            self.assertTrue((folder / f'{name}.glb').exists(), name)
            self.assertIn(f"'{name}'" if name not in ('sedan', 'hatch', 'suv', 'pickup', 'bus', 'dream') else name, source)
        for hero in streets.HEROES:
            self.assertTrue((folder / f'face_{hero}.webp').exists())

    def test_login_is_required(self):
        self.client.logout()
        self.assertEqual(self.client.get(reverse('campus_life_streets')).status_code, 302)
        self.assertEqual(self.client.post(self.url, '{}', content_type='application/json').status_code, 302)

    def test_bad_requests_are_refused_without_a_crash(self):
        for body in ('not json', '[]', '{}', '{"action": 5}', '{"action": "steal"}', '{"action": ["hero"]}'):
            self.assertEqual(self.client.post(self.url, body, content_type='application/json').status_code, 400, body)
        for action, data in (('hero', {'hero': ['x']}), ('job_done', {'job': {}}), ('paper', {'id': True}), ('paper', {'id': '1'}), ('buy', {'car': []}),
                             ('eat', {'item': {}}), ('travel', {'city': []}), ('story', {'step': '0'}), ('run_end', {'seconds': 'long'}), ('answer', {'choice': []})):
            self.assertFalse(self.call(action, **data)['ok'], action)
        self.assertEqual(self.profile().cash, 5000)

    def test_job_pays_once_and_only_after_an_honest_time(self):
        self.assertFalse(self.call('job_done', job='exam')['ok'])
        self.call('job_start', job='exam')
        self.assertFalse(self.call('job_done', job='exam')['ok'])
        self.call('job_start', job='exam')
        self.back('job_at', 30)
        r = self.call('job_done', job='exam')
        self.assertEqual((r['ok'], r['pay'], r['state']['cash'], r['state']['xp']), (True, 9000, 14000, 120))
        self.assertFalse(self.call('job_done', job='exam')['ok'])

    def test_run_time_cannot_be_longer_than_real_time(self):
        self.assertFalse(self.call('run_end', seconds=500)['ok'])
        self.call('run_start')
        self.back('run_at', 60)
        r = self.call('run_end', seconds=99999)
        self.assertTrue(r['new_best'])
        self.assertLess(r['seconds'], 60 + streets.RUN_SLACK + 5)
        self.call('run_start')
        self.assertFalse(self.client.post(self.url, '{"action":"run_end","seconds":NaN}', content_type='application/json').json()['ok'])

    def test_papers_cars_food_and_travel(self):
        self.assertTrue(self.call('paper', id=3)['ok'])
        self.assertFalse(self.call('paper', id=3)['ok'])
        self.assertFalse(self.call('paper', id=20)['ok'])
        self.assertFalse(self.call('buy', car='sedan')['ok'])
        StreetsProfile.objects.update(cash=200000)
        self.assertEqual(self.call('buy', car='sedan')['state']['cash'], 50000)
        self.assertFalse(self.call('buy', car='sedan')['ok'])
        self.assertEqual(self.call('eat', item='jollof')['state']['cash'], 48500)
        r = self.call('travel', city='lagos')
        self.assertEqual((r['state']['city'], r['state']['cash']), ('lagos', 46000))
        self.assertFalse(self.call('travel', city='lagos')['ok'])
        StreetsProfile.objects.update(cash=0)
        self.assertEqual(self.call('travel', city='minna')['state']['city'], 'minna')   # never stranded

    def test_main_missions_pay_in_order(self):
        self.assertFalse(self.call('story', step=1)['ok'])
        self.assertTrue(self.call('story', step=0)['ok'])
        self.assertFalse(self.call('story', step=1)['ok'])        # too soon
        for step in range(1, streets.STORY_STEPS):
            self.back('story_at', 60)
            self.assertTrue(self.call('story', step=step)['ok'])
        self.back('story_at', 60)
        self.assertFalse(self.call('story', step=streets.STORY_STEPS)['ok'])

    def test_question_hides_the_answer_and_a_wrong_one_costs_a_fair_fine(self):
        bank = QuestionBank.objects.create(title='PHY 101', is_public=True)
        CBTQuestion.objects.create(bank=bank, text='2 + 2?', option_a='3', option_b='4', option_c='5', option_d='6', correct_option='B')
        q = self.call('question')
        self.assertEqual((q['question'], q['subject']), ('2 + 2?', 'PHY 101'))
        self.assertNotIn('answer', q)
        r = self.call('answer', choice='A')
        self.assertEqual((r['correct'], r['answer'], r['fine'], r['state']['cash']), (False, 'B', 1000, 4000))
        self.assertFalse(self.call('answer', choice='B')['ok'])    # one try only
        self.call('question')
        self.assertTrue(self.call('answer', choice='B')['correct'])
        self.assertEqual(self.profile().cash, 4000)

    def test_private_questions_of_other_students_are_not_shown(self):
        other = User.objects.create_user('other', password='pw-Str33ts!')
        bank = QuestionBank.objects.create(title='Secret', is_public=False, created_by=other)
        CBTQuestion.objects.create(bank=bank, text='Private?', option_a='a', option_b='b', option_c='c', option_d='d', correct_option='A')
        for _ in range(10):
            self.assertNotEqual(self.call('question')['question'], 'Private?')

    def test_fallback_questions_are_well_formed(self):
        for text, options, right, subject in streets.FALLBACK:
            self.assertEqual(len(set(options)), 4, text)
            self.assertIn(right, range(4))
            self.assertTrue(subject)

    def test_fines_never_make_cash_negative(self):
        StreetsProfile.objects.get_or_create(user=self.user)
        StreetsProfile.objects.update(cash=300)
        self.assertEqual(self.call('clinic')['state']['cash'], 0)

    def test_levels_rise_with_xp(self):
        self.assertEqual([streets._level(x)['level'] for x in (0, 59, 60, 239, 240, 540)], [1, 1, 2, 2, 3, 4])

    def test_leaderboard_is_sorted_and_marks_the_player(self):
        other = User.objects.create_user('fast', password='pw-Str33ts!')
        StreetsProfile.objects.create(user=other, best_run=90)
        StreetsProfile.objects.create(user=self.user, best_run=40)
        b = self.call('board')['board']
        self.assertEqual([(x['name'], x['me']) for x in b], [('fast', False), ('driver', True)])

    def test_houses_are_bought_once_at_the_price_for_their_size(self):
        self.assertFalse(self.call('home', id='minna-3')['ok'])            # 5,000 is not enough
        StreetsProfile.objects.update(cash=2_000_000)
        r = self.call('home', id='minna-3')
        self.assertEqual((r['state']['homes'], r['state']['cash']), (['minna-3'], 1_850_000))
        self.assertEqual(self.call('home', id='minna-5')['state']['cash'], 650_000)
        for bad in ('minna-3', 'minna-03', 'lagos-3', 'minna-400', 'minna-x', 'minna-', 'minna-²', '', None, ['minna-6'], {'a': 1}):
            self.assertFalse(self.call('home', id=bad)['ok'], bad)

    def test_pricing_with_a_seller_stays_inside_the_limits(self):
        StreetsProfile.objects.update_or_create(user=self.user, defaults={'cash': 10000})
        self.assertEqual(self.call('eat', item='jollof', qty=2, off=20)['state']['cash'], 7600)
        for bad in ({'off': 21}, {'off': -1}, {'off': 1.5}, {'off': True}, {'qty': 0}, {'qty': 6}, {'qty': '2'}, {'qty': None}):
            self.assertFalse(self.call('eat', item='water', **bad)['ok'], bad)
        self.assertEqual(self.profile().cash, 7600)

    def test_shirts_paint_repairs_and_treatment(self):
        StreetsProfile.objects.update_or_create(user=self.user, defaults={'cash': 30000})
        red = streets.COLOURS[0]
        self.assertEqual(self.call('shirt', colour=red)['state']['cash'], 27000)
        for bad in (red, '#123456', None, 7, ['#c1121f']):
            self.assertFalse(self.call('shirt', colour=bad)['ok'], bad)
        self.assertEqual(self.call('shirt', colour='')['state']['cloth'], '')
        self.assertFalse(self.call('paint', car='sedan', colour=red)['ok'])   # not owned
        StreetsProfile.objects.update(cars=['sedan'])
        r = self.call('paint', car='sedan', colour=red)
        self.assertEqual((r['state']['paint'], r['state']['cash']), ({'sedan': red}, 19000))
        self.assertFalse(self.call('paint', car='sedan', colour=red)['ok'])
        self.assertEqual(self.call('spray')['state']['cash'], 14000)
        self.assertEqual(self.call('treat')['state']['cash'], 12500)
        StreetsProfile.objects.update(cash=100)
        self.assertFalse(self.call('spray')['ok'])
        self.assertFalse(self.call('treat')['ok'])

    def test_a_class_question_never_costs_money(self):
        self.call('question', study=True)
        r = self.call('answer', choice='Z')
        self.assertEqual((r['correct'], r['fine'], r['state']['cash']), (False, 0, 5000))
        self.call('question')                                                 # the police question still does
        self.assertEqual(self.call('answer', choice='Z', study=True)['fine'], 1000)

    def test_shop_prices_match_the_page(self):
        js = Path(settings.BASE_DIR) / 'static/js/streets'
        self.assertIn(f"HOME_PRICE = [{', '.join(map(str, streets.HOME_PRICE))}]", (js / 'rooms.js').read_text())
        self.assertIn('COLOURS = [' + ', '.join(f"'{c}'" for c in streets.COLOURS) + ']', (js / 'game.js').read_text())
        page = (Path(settings.BASE_DIR) / 'templates/campus_life/streets.html').read_text()
        self.assertIn(f'₦{streets.SHIRT:,}', page)
        self.assertIn(f'₦{streets.PAINT:,}', page)
        self.assertIn(f'₦{streets.SPRAY:,}', (js / 'game.js').read_text())
        self.assertIn(f'₦{streets.TREAT:,}', (js / 'rooms.js').read_text())

    def test_prices_match_the_ones_shown_in_the_game(self):
        js = Path(settings.BASE_DIR) / 'static/js/streets'
        shown = {k: int(v) for k, v in re.findall(r"\['(\w+)', '[^']+', (\d+), \d+, \d+\]", (js / 'game.js').read_text())}
        self.assertEqual(shown, streets.FOOD)
        cars = {k: int(v) for k, v in re.findall(r"(\w+): \{ name: [^}]*?price: (\d+)", (js / 'assets.js').read_text())}
        self.assertEqual(cars, streets.CARS)
        pays = {k: int(v) for k, v in re.findall(r"(\w+): \{ at: [^\n]*?pay: (\d+)", (js / 'game.js').read_text())}
        self.assertEqual({k: v for k, v in pays.items() if v}, {k: v[0] for k, v in streets.JOBS.items()})

"""Naija Life open city. The browser runs the driving; this file keeps the money, records and purchases.

The server decides every reward. The browser only says what happened, and claims that are too fast,
repeated or longer than the real time that has passed are refused or cut down.
"""
import json
import math
import random

from django.contrib.auth.decorators import login_required
from django.db import transaction
from django.db.models import Q
from django.http import JsonResponse
from django.shortcuts import render
from django.utils import timezone
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from resources.models import CBTQuestion

from .models import StreetsProfile

HEROES = ('tunde', 'ada', 'femi', 'kabir')
JOBS = {  # job: (pay, fewest seconds it can honestly take)
    'taxi': (15000, 30), 'thief': (17000, 4),
    'exam': (9000, 10), 'jollof': (14000, 25), 'danfo': (18000, 30), 'fuel': (16000, 12), 'race': (22000, 35),
}
CARS = {'hatch': 90000, 'sedan': 150000, 'suv': 450000, 'dream': 1500000}
PAPERS = 20
PAPER_PAY = 2000
RUN_PAY = 150          # naira for each second survived
RUN_PAY_CAP = 45000
RUN_SLACK = 3          # seconds of network delay allowed on a run
MAX_RUN = 3600
FINE_RATE, FINE_MIN, FINE_MAX = 0.10, 1000, 20000
CITIES = ('minna', 'lagos')
TRAVEL_FARE = 2500
FOOD = {'water': 200, 'gala': 500, 'jollof': 1500, 'suya': 2500}
JOB_XP, PAPER_XP, ANSWER_XP, STORY_XP = 120, 60, 40, 150
MAX_QTY, MAX_OFF = 5, 20   # most plates at once, best discount a seller can give
SPRAY, TREAT, SHIRT, PAINT = 5000, 1500, 3000, 8000
COLOURS = ('#c1121f', '#1d4ed8', '#15803d', '#f5b400', '#f4f1e8', '#1b1d22', '#7c3aed', '#ea7317')
HOME_PRICE = (150000, 400000, 1200000)   # a house's size follows its number: small, medium, big
MAX_HOME = 400
STORY_STEPS, STORY_PAY, STORY_GAP = 10, 3000, 5   # main missions, reward each, fewest seconds between two

FALLBACK = [
    ('Which of these stores data when a computer is switched off?', ['RAM', 'Hard disk', 'Cache', 'Register'], 1, 'Computer science'),
    ('What is the SI unit of force?', ['Joule', 'Pascal', 'Newton', 'Watt'], 2, 'Physics'),
    ('What is the derivative of x²?', ['x', '2x', 'x³/3', '2'], 1, 'Mathematics'),
    ('Which gas do plants take in for photosynthesis?', ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Hydrogen'], 2, 'Biology'),
    ('What is the chemical symbol for sodium?', ['S', 'So', 'Na', 'N'], 2, 'Chemistry'),
    ('In what year did Nigeria become independent?', ['1957', '1960', '1963', '1970'], 1, 'General studies'),
    ('Which river meets the Benue at Lokoja?', ['Niger', 'Kaduna', 'Osun', 'Cross'], 0, 'General studies'),
    ('What is 15% of 200?', ['15', '20', '30', '35'], 2, 'Mathematics'),
    ('Which word is a synonym of "rapid"?', ['Slow', 'Quick', 'Heavy', 'Quiet'], 1, 'Use of English'),
    ('What does CPU stand for?', ['Central Processing Unit', 'Computer Power Unit', 'Core Program Utility', 'Central Print Unit'], 0, 'Computer science'),
    ('What is the pH of pure water at 25°C?', ['0', '5', '7', '14'], 2, 'Chemistry'),
    ('If demand rises and supply stays the same, price will usually…', ['Fall', 'Rise', 'Stay the same', 'Become zero'], 1, 'Economics'),
    ('Which part of the cell makes most of its energy?', ['Nucleus', 'Ribosome', 'Mitochondrion', 'Cell wall'], 2, 'Biology'),
    ('What is the binary form of the number 5?', ['100', '101', '110', '111'], 1, 'Computer science'),
    ('Ohm\'s law says V equals…', ['I ÷ R', 'I × R', 'R ÷ I', 'I + R'], 1, 'Physics'),
    ('Which sentence is correct?', ['She don\'t know.', 'She doesn\'t know.', 'She not know.', 'She doesn\'t knows.'], 1, 'Use of English'),
]


def _level(xp):
    """Level n ends at 60 x n x n XP, so each level takes a little longer than the last."""
    level = 1 + math.isqrt(xp // 60)
    return {'level': level, 'level_from': 60 * (level - 1) ** 2, 'level_to': 60 * level ** 2}


def _state(p):
    return {'cash': p.cash, 'best': p.best_run, 'hero': p.hero, 'papers': p.papers, 'cars': p.cars, 'jobs': p.jobs_done,
            'xp': p.xp, **_level(p.xp), 'story': p.story, 'city': p.city,
            'homes': p.homes, 'cloth': p.cloth, 'paint': p.paint, 'name': _name(p.user)}


def _fine(p):
    """Take a fair fine: 10% of cash, between the two limits, and never more than the player has."""
    fine = min(p.cash, max(FINE_MIN, min(FINE_MAX, int(p.cash * FINE_RATE))))
    p.cash -= fine
    return fine


def _name(user):
    camp = getattr(user, 'campus_life_profile', None)
    return (camp.callsign if camp and camp.callsign else '') or user.username


def leaderboard(user, limit=10):
    rows = StreetsProfile.objects.filter(best_run__gt=0).select_related('user', 'user__campus_life_profile').order_by('-best_run', 'pk')[:limit]
    return [{'name': _name(r.user), 'best': r.best_run, 'me': r.user_id == user.id} for r in rows]


@login_required
@require_GET
@ensure_csrf_cookie
def streets(request):
    p, _ = StreetsProfile.objects.get_or_create(user=request.user)
    return render(request, 'campus_life/streets.html', {'state': _state(p)})


def _question(user):
    """A practice question the player may open in CBT, or one from the built-in list."""
    qs = CBTQuestion.objects.filter(Q(bank__is_public=True) | Q(bank__created_by=user))
    n = qs.count()
    if n:
        q = qs.select_related('bank')[random.randrange(n)]
        opts = [(k, q.get_option_text(k).strip()) for k in 'ABCD']
        opts = [(k, v) for k, v in opts if v]
        right = (q.correct_option or '').strip().upper()
        if len(opts) >= 2 and right in dict(opts) and len(q.text) < 400:
            return q.text, opts, right, q.bank.title
    text, options, i, subject = random.choice(FALLBACK)
    return text, list(zip('ABCD', options)), 'ABCD'[i], subject


@login_required
@require_POST
def streets_api(request):
    try:
        data = json.loads(request.body or b'{}')
    except ValueError:
        data = None
    if not isinstance(data, dict):
        return JsonResponse({'ok': False, 'error': 'Bad request.'}, status=400)
    handler = ACTIONS.get(data.get('action')) if isinstance(data.get('action'), str) else None
    if not handler:
        return JsonResponse({'ok': False, 'error': 'Unknown action.'}, status=400)
    StreetsProfile.objects.get_or_create(user=request.user)
    with transaction.atomic():
        p = StreetsProfile.objects.select_for_update().get(user=request.user)
        out = handler(p, data, request)
        p.save()
    return JsonResponse({'ok': True, **out, 'state': _state(p)})


def _no(msg):
    return {'ok': False, 'error': msg}


def _hero(p, data, request):
    if not isinstance(data.get('hero'), str) or data['hero'] not in HEROES:
        return _no('Unknown player.')
    p.hero = data['hero']
    return {}


def _job_start(p, data, request):
    if not isinstance(data.get('job'), str) or data['job'] not in JOBS:
        return {}
    p.job, p.job_at = data['job'], timezone.now()
    return {}


def _job_done(p, data, request):
    job = data.get('job')
    if not isinstance(job, str) or job not in JOBS or p.job != job or not p.job_at:
        return _no('That job was not started.')
    pay, least = JOBS[job]
    took = (timezone.now() - p.job_at).total_seconds()
    p.job, p.job_at = '', None
    if took < least:
        return _no('That was too fast to be real.')
    p.cash += pay
    p.jobs_done += 1
    p.xp += JOB_XP
    return {'pay': pay}


def _paper(p, data, request):
    i = data.get('id')
    if type(i) is not int or not 0 <= i < PAPERS or i in p.papers:
        return _no('No paper there.')
    p.papers = sorted(p.papers + [i])
    p.cash += PAPER_PAY
    p.xp += PAPER_XP
    return {'pay': PAPER_PAY}


def _run_start(p, data, request):
    p.run_at = timezone.now()
    return {}


def _run_end(p, data, request):
    s = data.get('seconds')
    if not p.run_at or isinstance(s, bool) or not isinstance(s, (int, float)) or not 0 <= s < 1e9:   # also refuses NaN
        return _no('No run in progress.')
    real = (timezone.now() - p.run_at).total_seconds() + RUN_SLACK
    p.run_at = None
    s = round(min(float(s), real, MAX_RUN), 1)
    new = s > p.best_run
    if new:
        p.best_run = s
    pay = min(RUN_PAY_CAP, int(s * RUN_PAY))
    p.cash += pay
    p.xp += int(min(s, 300))
    return {'pay': pay, 'new_best': new, 'seconds': s}


def _buy(p, data, request):
    car = data.get('car')
    if not isinstance(car, str) or car not in CARS:
        return _no('That car is not for sale.')
    if car in p.cars:
        return _no('You already own it.')
    if p.cash < CARS[car]:
        return _no('Your money never reach.')
    p.cash -= CARS[car]
    p.cars = p.cars + [car]
    return {}


def _ask(p, data, request):
    text, opts, right, subject = _question(request.user)
    request.session['streets_q'] = right
    request.session['streets_study'] = data.get('study') is True   # a class question never costs money
    return {'question': text, 'options': opts, 'subject': subject}


def _answer(p, data, request):
    right = request.session.pop('streets_q', None)
    study = request.session.pop('streets_study', False)
    if not right:
        return _no('No question is open.')
    correct = data.get('choice') == right
    if correct:
        p.xp += ANSWER_XP
    return {'correct': correct, 'answer': right, 'fine': 0 if correct or study else _fine(p)}


def _clinic(p, data, request):
    return {'fine': _fine(p)}


def _eat(p, data, request):
    item = data.get('item')
    if not isinstance(item, str) or item not in FOOD:
        return _no('They do not sell that here.')
    qty, off = data.get('qty', 1), data.get('off', 0)   # off: percent agreed after pricing with the seller
    if type(qty) is not int or type(off) is not int or not 1 <= qty <= MAX_QTY or not 0 <= off <= MAX_OFF:
        return _no('The seller no agree.')
    if not _pay(p, FOOD[item] * qty * (100 - off) // 100):
        return _no('Your money never reach.')
    return {'item': item, 'qty': qty}


def _pay(p, cost):
    if p.cash < cost:
        return False
    p.cash -= cost
    return True


def _spray(p, data, request):
    return {} if _pay(p, SPRAY) else _no('Your money never reach.')


def _treat(p, data, request):
    return {} if _pay(p, TREAT) else _no('Your money never reach.')


def _shirt(p, data, request):
    c = data.get('colour')
    if c == '':
        p.cloth = ''   # the first shirt is free
        return {}
    if c not in COLOURS or c == p.cloth:
        return _no('We no get that one.')
    if not _pay(p, SHIRT):
        return _no('Your money never reach.')
    p.cloth = c
    return {}


def _paint(p, data, request):
    car, c = data.get('car'), data.get('colour')
    if not isinstance(car, str) or car not in p.cars:
        return _no('Buy the car first.')
    if c not in COLOURS or p.paint.get(car) == c:
        return _no('We no get that paint.')
    if not _pay(p, PAINT):
        return _no('Your money never reach.')
    p.paint = {**p.paint, car: c}
    return {}


def _home(p, data, request):
    city, _, number = str(data.get('id', '')).partition('-')
    if city != p.city or not number.isascii() or not number.isdigit() or len(number) > 3 or int(number) >= MAX_HOME:
        return _no('No house there.')
    key = f'{city}-{int(number)}'
    if key in p.homes:
        return _no('You already own it.')
    if not _pay(p, HOME_PRICE[int(number) % 3]):
        return _no('Your money never reach.')
    p.homes = p.homes + [key]
    return {}


def _travel(p, data, request):
    city = data.get('city')
    if not isinstance(city, str) or city not in CITIES or city == p.city:
        return _no('You are already here.')
    if p.cash < TRAVEL_FARE and city != 'minna':   # the way home is never blocked
        return _no('Your transport money never reach.')
    fare = min(p.cash, TRAVEL_FARE)
    p.cash -= fare
    p.city = city
    return {'fare': fare}


def _story(p, data, request):
    now = timezone.now()
    if type(data.get('step')) is not int or data['step'] != p.story or p.story >= STORY_STEPS:
        return _no('That mission is not open.')
    if p.story_at and (now - p.story_at).total_seconds() < STORY_GAP:
        return _no('Wait small.')
    p.story, p.story_at = p.story + 1, now
    p.cash += STORY_PAY
    p.xp += STORY_XP
    return {'pay': STORY_PAY}


def _board(p, data, request):
    return {'board': leaderboard(request.user)}


ACTIONS = {'hero': _hero, 'job_start': _job_start, 'job_done': _job_done, 'paper': _paper, 'run_start': _run_start,
           'run_end': _run_end, 'buy': _buy, 'question': _ask, 'answer': _answer, 'clinic': _clinic, 'board': _board,
           'spray': _spray, 'treat': _treat, 'shirt': _shirt, 'paint': _paint, 'home': _home,
           'eat': _eat, 'travel': _travel, 'story': _story}

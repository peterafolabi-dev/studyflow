"""Naija Life: the walkable world. A JSON API behind the game on the World tab."""
import json
import random
import re
from datetime import timedelta

from django.contrib.auth.decorators import login_required
from django.db import transaction
from django.http import JsonResponse
from django.shortcuts import redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_GET, require_POST

from accounts.models import Profile

from . import business, naija, ops, shop
from .hub import embedded, to_hub
from .locks import locked_profile
from .models import ActionReceipt, CampusGameLog, CampusProfile, FightRun, VaultRun
from . import gk
from .views import GAME_ACTIONS, MISSIONS, MOVES_PER_DAY, apply_gist, gist_for

SPAR_ENERGY = 15
VAULT_ENERGY = 5
VAULT_TRIES = 6
VAULT_REWARD = 15000
VAULT_FINE = 2000
SPAR_PAY = 1000
SPAR_FEE = 500
MIN_SPAR_SECONDS = 12   # a bout cannot honestly finish faster than this; stops instant replays of the result call
VAULT_FEE = 1000

ACTION_BUILDINGS = [  # (action key, building name, icon)
    ('lecture', 'Lecture hall', '🎓'), ('library', 'Library', '📚'), ('food', 'Mama put', '🍛'),
    ('linkup', 'Hangout', '🫶'), ('rest', 'Hostel', '🛏️'), ('hustle', 'Market stalls', '💼'),
]


NONCE_RE = re.compile(r'^[A-Za-z0-9_-]{8,64}$')
RECEIPT_KEEP = timedelta(days=2)
PLACE_RE = re.compile(r'^[A-Za-z0-9_ :.-]{1,40}$')
MAP_W, MAP_H = 4500, 4300   # keep in step with W and H in static/js/naija_game.js


def _profile(user):
    """Locked profile for the player (see locks.locked_profile). Call inside transaction.atomic()."""
    return locked_profile(user)


def _home(user):
    acct = Profile.objects.filter(user=user).first()
    return naija.home_info(getattr(acct, 'university', 'FUT Minna'))


def _fmt_effect(a):
    bits = []
    if a['wallet']:
        bits.append(('+' if a['wallet'] > 0 else '-') + '₦' + format(abs(a['wallet']), ','))
    if a['energy']:
        bits.append(f"energy {a['energy']:+d}")
    if a['hunger'] > 0:
        bits.append(f"fullness +{a['hunger']}")
    if a['community'] > 0:
        bits.append(f"community +{a['community']}")
    return ' · '.join(bits) or 'Free'


GAME_SECTIONS = [('naija', '🇳🇬 Naija games'), ('zone', '🧠 Study games'), ('classic', '🎲 Classics')]
_SECTION_OF = {'danfo': 'naija', 'ayo': 'naija', 'naija': 'naija', 'snake': 'classic', 'tictactoe': 'classic'}


def arcade_list():
    """Every game in one list, for the Games tab and the arcade building in town.

    `url` is the page shown inside the player; games without one are played in the 3D world."""
    from planner.games import GAMES
    items = [
        {'id': 'spar', 'section': 'naija', 'icon': '🥊', 'name': 'Boxing gym', 'blurb': f'A 3D bout. Entry ₦{SPAR_FEE:,}, win up to ₦{SPAR_PAY * 3:,}. Uses 1 move.', 'url': '', 'xp': False},
        {'id': 'vault', 'section': 'naija', 'icon': '🏦', 'name': 'Vault puzzle', 'blurb': f'Crack a 4-digit code. Kit ₦{VAULT_FEE:,}, prize ₦{VAULT_REWARD:,}. Uses 1 move.', 'url': '', 'xp': False},
        {'id': 'hustle', 'section': 'naija', 'icon': '🌆', 'name': 'Lagos Story', 'blurb': 'Rise from Mushin to Banana Island: pick a class, hustle and survive random events.', 'url': reverse('campus_life_hustle') + '?embed=1', 'xp': False},
    ]
    for slug, g in GAMES.items():
        items.append({'id': slug, 'section': _SECTION_OF.get(slug, 'zone'), 'icon': g['icon'], 'name': g['name'], 'blurb': g['blurb'],
                      'url': reverse('arcade_game', args=[slug]) + '?embed=1', 'xp': True})
    for key, icon, name, blurb in (('2048', '🔢', 'Neon 2048', 'Slide and merge tiles to reach 2048.'),
                                   ('memory', '🃏', 'Memory Match', 'Find every pair in as few moves as you can.'),
                                   ('typer', '⌨️', 'Speed Typer', 'Type study terms before 30 seconds run out.')):
        items.append({'id': key, 'section': 'classic', 'icon': icon, 'name': name, 'blurb': blurb,
                      'url': reverse('break_room') + f'?game={key}&embed=1', 'xp': False})
    order = [k for k, _ in GAME_SECTIONS]
    return sorted(items, key=lambda g: order.index(g['section']))


def build_state(user):
    profile = _profile(user)
    home = _home(user)
    xp = ops.total_xp(user)
    rank = ops.rank_info(xp)
    today = timezone.localdate()
    event = naija.city_today(today)
    city = naija.city_view(user, profile, rank['index'], event, None, None, home)
    here = city['here'] or city['selected']
    moves_left = max(0, MOVES_PER_DAY - profile.actions_today)

    # Re-read the place the student is standing in (city_view's selected may differ from here).
    here_nodes = [n for n in city['nodes'] if n['key'] == here['key']]
    here_node = here_nodes[0] if here_nodes else city['selected']
    spots = [{**sp, 'wallet': naija._spot_pay(sp, event, here_node['visits'])} for sp in here_node['spots']]

    buildings = []
    for sp in spots:
        blocked = ''
        if profile.energy < max(0, -sp['energy']):
            blocked = 'Too tired. Rest first.'
        elif profile.game_wallet + sp['wallet'] < 0:
            blocked = 'Not enough game cash.'
        buildings.append({'kind': 'spot', 'key': sp['key'], 'label': sp['label'], 'icon': sp['icon'],
                          'hint': _fmt_effect(sp), 'blocked': blocked, 'tone': 'spot',
                          'tag': f"📍 Local · {here_node['area']}"})
    for key, name, icon in ACTION_BUILDINGS:
        a = GAME_ACTIONS[key]
        blocked = ''
        if profile.energy < max(0, -a['energy']):
            blocked = 'Too tired. Rest first.'
        elif profile.game_wallet < a['cost']:
            blocked = f"Need ₦{a['cost']:,}."
        buildings.append({'kind': 'action', 'key': key, 'label': name, 'icon': icon, 'hint': _fmt_effect(a),
                          'blocked': blocked, 'tone': 'action', 'tag': '🎒 Campus classic'})
    if gk.open_to(home, profile):
        for key, name, icon in gk.BUILDINGS:
            a = gk.ACTIONS[key]
            blocked = ''
            if profile.energy < max(0, -a['energy']):
                blocked = 'Too tired. Rest first.'
            elif profile.game_wallet < a['cost']:
                blocked = f"Need ₦{a['cost']:,}."
            buildings.append({'kind': 'action', 'key': key, 'label': name, 'icon': icon, 'hint': _fmt_effect(a),
                              'blocked': blocked, 'tone': 'action', 'tag': '🏛️ Gidan Kwano'})
    buildings += [
        {'kind': 'travel', 'key': 'travel', 'label': 'Motor park', 'icon': '🚏', 'hint': 'Travel to any state', 'blocked': '', 'tone': 'hub'},
        {'kind': 'contracts', 'key': 'contracts', 'label': 'Contracts board', 'icon': '📋', 'hint': 'Daily and weekly rewards', 'blocked': '', 'tone': 'hub'},
        {'kind': 'gist', 'key': 'gist', 'label': 'Chat corner', 'icon': '💬', 'hint': "Today's campus story", 'blocked': '', 'tone': 'hub'},
        {'kind': 'empire', 'key': 'empire', 'label': 'My businesses', 'icon': '🏪', 'hint': 'Collect daily income', 'blocked': '', 'tone': 'hub'},
        {'kind': 'lagos', 'key': 'lagos', 'label': 'Lagos Story', 'icon': '🇳🇬', 'hint': 'Rise from Mushin to Banana Island: your Naija Life career', 'blocked': '', 'tone': 'fun', 'tag': '🇳🇬 Naija Life'},
        {'kind': 'arcade', 'key': 'arcade', 'label': 'Naija Arcade', 'icon': '🕹️', 'hint': 'Boxing, vault heist, 2048, Snake, quizzes and more', 'blocked': '', 'tone': 'fun'},
    ]
    lm = here_node.get('landmark')
    landmark = None
    if lm:
        landmark = {'kind': 'spot', 'key': 'landmark', 'label': lm['name'], 'icon': lm['icon'],
                    'hint': 'Visit again for a small boost' if here_node['stamped'] else 'Collect the passport stamp: +₦4,000',
                    'blocked': '', 'stamped': here_node['stamped']}

    travel_places = []
    for n in city['nodes']:
        if n['key'] == 'home' and city['here'] and city['here']['key'] == 'home':
            continue
        t = []
        for tr in naija.transport_for(n, home):
            f = naija.fare(n, tr, event, n['visits'], home)
            t.append({'key': tr['key'], 'name': tr['name'], 'icon': tr['icon'], 'fare': f,
                      'energy': max(0, -(tr['energy'] - event['energy'])), 'affordable': profile.game_wallet >= f})
        travel_places.append({'key': n['key'], 'name': n['name'], 'icon': n['icon'], 'zone': n['zone'],
                              'area': n['area'], 'state': n['state'], 'locked': n['locked'], 'need_rank': n['need_rank'],
                              'stamped': n['stamped'], 'here': n['here'], 'rides': t})

    contracts = ops.todays_contracts(user)
    biz = business.view(user, profile, rank['index'], today)
    gist = gist_for(profile)
    mission = MISSIONS[(profile.game_day - 1) % len(MISSIONS)]
    zone = here_node['zone']
    return {
        'place': {'key': here_node['key'], 'name': here_node['name'], 'icon': here_node['icon'], 'zone': zone,
                  'state': here_node['state'], 'area': here_node['area'], 'vibe': here_node['vibe']},
        'stats': {'energy': profile.energy, 'hunger': profile.hunger, 'community': profile.community,
                  'wellbeing': profile.wellbeing, 'wallet': profile.game_wallet, 'moves_left': moves_left,
                  'moves_total': MOVES_PER_DAY, 'day': profile.game_day, 'rank': rank['name'], 'xp': xp,
                  'callsign': profile.callsign or user.username, 'title': profile.equipped_title},
        'pos': ({'x': profile.pos_x, 'y': profile.pos_y, 'place': profile.pos_place}
                if profile.pos_x is not None and profile.pos_y is not None else None),
        'event': {'key': event['key'], 'name': event['name'], 'icon': event['icon'], 'blurb': event['blurb']},
        'inventory': shop.inventory_view(user), 'shop': shop.catalog_view(),
        'buildings': buildings, 'landmark': landmark, 'arcade': arcade_list(),
        'mission': {**mission, 'done': profile.mission_claim_day == profile.game_day},
        'zones': [{'key': z['key'], 'name': z['name'], 'icon': z['icon']} for z in naija.ZONES],
        'travel': travel_places,
        'contracts': {'items': [{'key': c['key'], 'title': c['title'], 'brief': c['brief'], 'icon': c['icon'],
                                 'value': c['value'], 'goal': c['goal'], 'reward': c['reward'],
                                 'done': c['done'], 'claimed': c['claimed']} for c in contracts['items']],
                      'sweep_ready': contracts['sweep_ready'], 'sweep_claimed': contracts['sweep_claimed'],
                      'sweep_bonus': contracts['sweep_bonus']},
        'business': {'pending': biz['pending_total'], 'daily': biz['daily_total'],
                     'cards': [{k: c[k] for k in ('key', 'name', 'icon', 'cost', 'owned', 'level', 'pending', 'daily', 'locked', 'rank', 'maxed', 'upgrade_cost', 'can_afford')} for c in biz['cards']]},
        'gist': {'title': gist['title'], 'scene': gist['scene'], 'room': gist['room'], 'bubbles': gist['bubbles'],
                 'choices': [{'key': c['key'], 'label': c['label'], 'effect': c['effect'],
                              'community': c['community'], 'wellbeing': c['wellbeing'],
                              'wallet': c['wallet'], 'energy': c['energy']} for c in gist['choices']]},
    }


def _spend_move(profile, user, code, story, delta):
    profile.actions_today += 1
    profile.save(update_fields=['game_wallet', 'game_location', 'energy', 'hunger', 'community',
                                'wellbeing', 'actions_today', 'mission_claim_day'])
    CampusGameLog.objects.create(user=user, action_code=code, message=story[:180], wallet_delta=delta, game_day=profile.game_day)


def _apply_action(profile, key, home=None):
    a = GAME_ACTIONS.get(key)
    if key in gk.ACTIONS:
        if not gk.open_to(home or {}, profile):
            return False, 'That place is only open to FUT Minna students on campus.', 0
        a = gk.ACTIONS[key]
    if not a:
        return False, 'Unknown activity.', 0
    if profile.energy < max(0, -a['energy']):
        return False, 'You are low on energy. Rest first.', 0
    if profile.game_wallet < a['cost']:
        return False, 'Not enough game cash for that.', 0
    profile.game_wallet += a['wallet']
    profile.energy = max(0, min(100, profile.energy + a['energy']))
    profile.hunger = max(0, min(100, profile.hunger + a['hunger']))
    profile.community = max(0, min(100, profile.community + a['community']))
    profile.wellbeing = max(0, min(100, profile.wellbeing + a['wellbeing']))
    story, delta = a['story'], a['wallet']
    mission = MISSIONS[(profile.game_day - 1) % len(MISSIONS)]
    if key == mission['action'] and profile.mission_claim_day != profile.game_day:
        profile.game_wallet += 3000
        delta += 3000
        profile.mission_claim_day = profile.game_day
        story += ' Daily mission complete: +₦3,000 game cash.'
    return True, story, delta


# Chat-corner logic lives in views.py so the HQ page and the game API behave identically.


def _score(secret, guess):
    exact = sum(a == b for a, b in zip(secret, guess))
    partial = len(set(secret) & set(guess)) - exact
    return exact, partial


def _spar_start(profile, user):
    if profile.actions_today >= MOVES_PER_DAY:
        return False, 'That is all your moves for today. A new campus day opens tomorrow.', 0
    if profile.energy < SPAR_ENERGY:
        return False, 'You are too tired to spar. Rest first.', 0
    if profile.game_wallet < SPAR_FEE:
        return False, f'The gym entry fee is ₦{SPAR_FEE:,} game cash.', 0
    FightRun.objects.update_or_create(user=user, defaults={'started_at': timezone.now()})
    return True, 'The bell is about to ring.', 0


def _spar(profile, user, hits):
    try:
        hits = max(0, min(3, int(hits)))
    except (TypeError, ValueError):
        return False, 'Bad result.', 0
    if profile.energy < SPAR_ENERGY:
        return False, 'You are too tired to spar. Rest first.', 0
    if profile.game_wallet < SPAR_FEE:
        return False, f'The gym entry fee is ₦{SPAR_FEE:,} game cash.', 0
    run = FightRun.objects.filter(user=user).first()
    if not run:
        return False, 'Start a bout at the gym first.', 0
    if (timezone.now() - run.started_at).total_seconds() < MIN_SPAR_SECONDS:
        return False, 'That bout was too quick to count. Fight it properly.', 0
    run.delete()   # one start pays out one result
    pay = SPAR_PAY * hits
    profile.energy -= SPAR_ENERGY
    profile.hunger = max(0, profile.hunger - 6)
    profile.community = min(100, profile.community + 3 * hits)
    profile.wellbeing = min(100, profile.wellbeing + 2 * hits)
    profile.game_wallet += pay - SPAR_FEE
    story = ['You swung at the air and the coach laughed kindly. No prize this time.',
             'One clean hit! The padded gloves made a soft thump.',
             'Two hits! The crowd cheered.',
             'Three clean hits! You won on points and the gym clapped for you.'][hits]
    story += f' Entry fee -₦{SPAR_FEE:,}' + (f', prize +₦{pay:,}.' if pay else '.')
    return True, story, pay - SPAR_FEE


def _vault_start(request, profile, user):
    if profile.energy < VAULT_ENERGY:
        return False, 'You are too tired for a heist. Rest first.', 0
    if profile.game_wallet < VAULT_FEE:
        return False, f'The cartoon heist kit costs ₦{VAULT_FEE:,} game cash.', 0
    digits = random.sample('0123456789', 4)
    VaultRun.objects.update_or_create(user=user, defaults={'secret': ''.join(digits), 'left': VAULT_TRIES, 'history': [], 'game_day': profile.game_day})
    profile.energy -= VAULT_ENERGY
    profile.game_wallet -= VAULT_FEE
    return True, f'Heist kit -₦{VAULT_FEE:,}. The vault door hums. You have 6 tries to crack the 4-digit code.', -VAULT_FEE


def _vault_guess(request, profile, user, guess):
    run = VaultRun.objects.filter(user=user).first()
    if not run:
        return None, 'Start a heist first.', 0
    v = {'secret': run.secret, 'left': run.left, 'history': list(run.history)}
    if not (len(guess) == 4 and guess.isdigit() and len(set(guess)) == 4):
        return None, 'Enter 4 different digits.', 0
    exact, partial = _score(v['secret'], guess)
    v['left'] -= 1
    v['history'].append({'guess': guess, 'exact': exact, 'partial': partial})
    over, message, delta = False, f'{exact} in the right place, {partial} in the wrong place.', 0
    if exact == 4:
        over, delta = True, VAULT_REWARD
        message = f'Click! The cartoon vault swings open. +₦{VAULT_REWARD:,} pretend cash.'
        profile.game_wallet += VAULT_REWARD
    elif v['left'] <= 0:
        fine = min(VAULT_FINE, profile.game_wallet)
        over, delta = True, -fine
        message = f'Alarm! The guards spotted you. The code was {v["secret"]}. Pretend fine: ₦{fine:,}.'
        profile.game_wallet -= fine
    result = {'history': v['history'], 'left': max(0, v['left']), 'over': over}
    if over:
        run.delete()
    else:
        run.left, run.history = v['left'], v['history']
        run.save(update_fields=['left', 'history'])
    return result, message, delta


@login_required
def play(request):
    """Old address of the world. Keeps the query string (?go=spar and friends)."""
    query = request.GET.urlencode()
    return redirect(reverse('campus_life_home') + (f'?{query}' if query else ''))


@login_required
@require_GET
def play_state(request):
    return JsonResponse(build_state(request.user))


@login_required
@require_POST
def play_pos(request):
    """Remember where the player is standing. Not a move: it touches only the three position columns."""
    try:
        data = json.loads(request.body or b'{}')
    except ValueError:
        return JsonResponse({'ok': False}, status=400)
    if not isinstance(data, dict):
        return JsonResponse({'ok': False}, status=400)
    x, y, place = data.get('x'), data.get('y'), data.get('place')
    ok_num = lambda v, hi: isinstance(v, (int, float)) and not isinstance(v, bool) and v == v and 0 <= v <= hi
    if not (ok_num(x, MAP_W) and ok_num(y, MAP_H) and isinstance(place, str) and PLACE_RE.match(place)):
        return JsonResponse({'ok': False}, status=400)
    CampusProfile.objects.get_or_create(user=request.user)
    CampusProfile.objects.filter(user=request.user).update(pos_x=int(x), pos_y=int(y), pos_place=place)
    return JsonResponse({'ok': True})


def _run_action(request, user, profile, data):
    """Apply one action to the locked profile. Returns the JSON payload (without the world state)."""
    home = _home(user)
    rank = ops.rank_info(ops.total_xp(user))
    event = naija.city_today(timezone.localdate())
    kind = data.get('type', '')
    ok, msg, delta, code = False, 'Unknown action.', 0, ''

    if kind == 'vault_guess':
        result, msg, delta = _vault_guess(request, profile, user, str(data.get('guess', '')))
        if result is None:
            return {'ok': False, 'message': msg}
        if result['over']:
            profile.save(update_fields=['game_wallet'])
            CampusGameLog.objects.create(user=user, action_code='vault', message=msg[:180], wallet_delta=delta, game_day=profile.game_day)
        return {'ok': True, 'message': msg, 'delta': delta, 'vault': result}

    if kind == 'spar_start':
        ok, msg, delta = _spar_start(profile, user)
        return {'ok': ok, 'message': msg, 'delta': 0}
    if kind == 'shop_buy':
        ok, msg, delta = shop.buy(profile, user, str(data.get('key', '')), data.get('qty', 1), data.get('store'))
        if ok:
            CampusGameLog.objects.create(user=user, action_code='shop', message=msg[:180], wallet_delta=delta, game_day=profile.game_day)
        return {'ok': ok, 'message': msg, 'delta': delta}
    if kind == 'shop_checkout':
        ok, msg, delta = shop.checkout(profile, user, data.get('items'), data.get('store'))
        if ok:
            CampusGameLog.objects.create(user=user, action_code='shop', message=msg[:180], wallet_delta=delta, game_day=profile.game_day)
        return {'ok': ok, 'message': msg, 'delta': delta}
    if kind == 'item_use':
        ok, msg, delta = shop.use(profile, user, str(data.get('key', '')))
        if ok:
            CampusGameLog.objects.create(user=user, action_code='eat', message=msg[:180], wallet_delta=0, game_day=profile.game_day)
        return {'ok': ok, 'message': msg, 'delta': 0}

    if kind in ('spot', 'travel', 'action', 'gist', 'spar', 'vault_start'):
        if profile.actions_today >= MOVES_PER_DAY:
            return {'ok': False, 'message': 'That is all your moves for today. A new campus day opens tomorrow.'}
        if kind == 'spot':
            ok, msg, delta = naija.do_spot(profile, user, str(data.get('key', '')), event, home)
            code = 'local'
        elif kind == 'travel':
            ok, msg, delta = naija.travel(profile, user, str(data.get('place', '')), str(data.get('mode', '')), rank['index'], event, home)
            code = 'travel'
        elif kind == 'action':
            ok, msg, delta = _apply_action(profile, str(data.get('key', '')), home)
            code = str(data.get('key', ''))
        elif kind == 'spar':
            ok, msg, delta = _spar(profile, user, data.get('hits'))
            code = 'spar'
        elif kind == 'vault_start':
            ok, msg, delta = _vault_start(request, profile, user)
            code = 'vault_start'
        else:
            ok, msg, delta = apply_gist(profile, str(data.get('key', '')))
            code = 'gist_' + str(data.get('key', ''))
        if ok:
            _spend_move(profile, user, code, msg, delta)
    elif kind == 'claim':
        ok, msg = ops.claim_contract(profile, str(data.get('key', '')))
    elif kind == 'biz_collect':
        ok, msg = business.collect(profile)
    elif kind == 'biz_buy':
        ok, msg = business.buy(profile, str(data.get('key', '')), rank['index'])
    elif kind == 'biz_upgrade':
        ok, msg = business.upgrade(profile, str(data.get('key', '')))
    payload = {'ok': ok, 'message': msg, 'delta': delta}
    if kind == 'vault_start' and ok:
        payload['vault'] = {'left': VAULT_TRIES, 'history': [], 'over': False}
    return payload


@login_required
@require_POST
def play_act(request):
    """One game action. The whole thing is a single transaction behind a lock on the player's profile row.

    That serialises a player's requests, so the five-moves-a-day limit, the wallet, rewards and the action log
    cannot drift apart when requests overlap. A client-made nonce makes retries and double taps harmless.
    """
    try:
        data = json.loads(request.body or b'{}')
    except ValueError:
        return JsonResponse({'ok': False, 'message': 'Bad request.'}, status=400)
    if not isinstance(data, dict):
        return JsonResponse({'ok': False, 'message': 'Bad request.'}, status=400)
    user = request.user
    nonce = data.get('nonce')
    if nonce is not None and not (isinstance(nonce, str) and NONCE_RE.match(nonce)):
        return JsonResponse({'ok': False, 'message': 'Bad request.'}, status=400)

    replay = False
    with transaction.atomic():
        profile = _profile(user)          # takes the row lock; released when this block commits
        stored = ActionReceipt.objects.filter(user=user, nonce=nonce).first() if nonce else None
        if stored:
            payload, replay = stored.response, True
        else:
            payload = _run_action(request, user, profile, data)
            if nonce:
                ActionReceipt.objects.filter(user=user, created_at__lt=timezone.now() - RECEIPT_KEEP).delete()
                ActionReceipt.objects.create(user=user, nonce=nonce, response=payload)
    body = {**payload, 'state': build_state(user)}
    if replay:
        body['replay'] = True
    return JsonResponse(body)


@login_required
def arcade(request):
    return to_hub('games')


@login_required
def hustle(request):
    """Lagos Story: a self-contained, client-side life sim (no server state)."""
    if not embedded(request):
        return to_hub('games', play='hustle')
    return render(request, 'campus_life/hustle.html')

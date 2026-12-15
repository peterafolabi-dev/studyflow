"""Naija Life: the walkable world. A JSON API behind the canvas game on /campus-life/play/."""
import json

from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.shortcuts import render
from django.utils import timezone
from django.views.decorators.http import require_GET, require_POST

from accounts.models import Profile

from . import business, naija, ops
from .models import CampusGameLog, CampusProfile
from .views import GAME_ACTIONS, GIST_EVENTS, MISSIONS, MOVES_PER_DAY

ACTION_BUILDINGS = [  # (action key, building name, icon)
    ('lecture', 'Lecture hall', '🎓'), ('library', 'Library', '📚'), ('food', 'Mama put', '🍛'),
    ('linkup', 'Hangout', '🫶'), ('rest', 'Hostel', '🛏️'), ('hustle', 'Market stalls', '💼'),
]


def _profile(user):
    profile, _ = CampusProfile.objects.get_or_create(user=user)
    today = timezone.localdate()
    if profile.last_game_date != today:
        if profile.last_game_date:
            profile.game_day += max(1, (today - profile.last_game_date).days)
        profile.actions_today = 0
        profile.last_game_date = today
        profile.save(update_fields=['game_day', 'actions_today', 'last_game_date'])
    return profile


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
                          'hint': _fmt_effect(sp), 'blocked': blocked, 'tone': 'spot'})
    for key, name, icon in ACTION_BUILDINGS:
        a = GAME_ACTIONS[key]
        blocked = ''
        if profile.energy < max(0, -a['energy']):
            blocked = 'Too tired. Rest first.'
        elif profile.game_wallet < a['cost']:
            blocked = f"Need ₦{a['cost']:,}."
        buildings.append({'kind': 'action', 'key': key, 'label': name, 'icon': icon, 'hint': _fmt_effect(a),
                          'blocked': blocked, 'tone': 'action'})
    buildings += [
        {'kind': 'travel', 'key': 'travel', 'label': 'Motor park', 'icon': '🚏', 'hint': 'Travel to any state', 'blocked': '', 'tone': 'hub'},
        {'kind': 'contracts', 'key': 'contracts', 'label': 'Contracts board', 'icon': '📋', 'hint': 'Daily and weekly rewards', 'blocked': '', 'tone': 'hub'},
        {'kind': 'gist', 'key': 'gist', 'label': 'Chat corner', 'icon': '💬', 'hint': "Today's campus story", 'blocked': '', 'tone': 'hub'},
        {'kind': 'empire', 'key': 'empire', 'label': 'My businesses', 'icon': '🏪', 'hint': 'Collect daily income', 'blocked': '', 'tone': 'hub'},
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
    gist = GIST_EVENTS[(profile.game_day - 1) % len(GIST_EVENTS)]
    mission = MISSIONS[(profile.game_day - 1) % len(MISSIONS)]
    zone = here_node['zone']
    return {
        'place': {'key': here_node['key'], 'name': here_node['name'], 'icon': here_node['icon'], 'zone': zone,
                  'state': here_node['state'], 'area': here_node['area'], 'vibe': here_node['vibe']},
        'stats': {'energy': profile.energy, 'hunger': profile.hunger, 'community': profile.community,
                  'wellbeing': profile.wellbeing, 'wallet': profile.game_wallet, 'moves_left': moves_left,
                  'moves_total': MOVES_PER_DAY, 'day': profile.game_day, 'rank': rank['name'], 'xp': xp,
                  'callsign': profile.callsign or user.username, 'title': profile.equipped_title},
        'event': {'name': event['name'], 'icon': event['icon'], 'blurb': event['blurb']},
        'buildings': buildings, 'landmark': landmark,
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
                              'community': c['community'], 'wellbeing': c['wellbeing']} for c in gist['choices']]},
    }


def _spend_move(profile, user, code, story, delta):
    profile.actions_today += 1
    profile.save(update_fields=['game_wallet', 'game_location', 'energy', 'hunger', 'community',
                                'wellbeing', 'actions_today', 'mission_claim_day'])
    CampusGameLog.objects.create(user=user, action_code=code, message=story[:180], wallet_delta=delta, game_day=profile.game_day)


def _apply_action(profile, key):
    a = GAME_ACTIONS.get(key)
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


def _apply_gist(profile, choice_key):
    gist = GIST_EVENTS[(profile.game_day - 1) % len(GIST_EVENTS)]
    c = next((i for i in gist['choices'] if i['key'] == choice_key), None)
    if not c:
        return False, 'Choose one of the replies.', 0
    profile.community = min(100, profile.community + c['community'])
    profile.wellbeing = min(100, profile.wellbeing + c['wellbeing'])
    return True, c['story'], 0


@login_required
def play(request):
    return render(request, 'campus_life/play.html')


@login_required
@require_GET
def play_state(request):
    return JsonResponse(build_state(request.user))


@login_required
@require_POST
def play_act(request):
    try:
        data = json.loads(request.body or b'{}')
    except ValueError:
        return JsonResponse({'ok': False, 'message': 'Bad request.'}, status=400)
    user = request.user
    profile = _profile(user)
    home = _home(user)
    rank = ops.rank_info(ops.total_xp(user))
    event = naija.city_today(timezone.localdate())
    kind = data.get('type', '')
    ok, msg, delta, code = False, 'Unknown action.', 0, ''

    if kind in ('spot', 'travel', 'action', 'gist'):
        if profile.actions_today >= MOVES_PER_DAY:
            return JsonResponse({'ok': False, 'message': 'That is all your moves for today. A new campus day opens tomorrow.', 'state': build_state(user)})
        if kind == 'spot':
            ok, msg, delta = naija.do_spot(profile, user, str(data.get('key', '')), event, home)
            code = 'local'
        elif kind == 'travel':
            ok, msg, delta = naija.travel(profile, user, str(data.get('place', '')), str(data.get('mode', '')), rank['index'], event, home)
            code = 'travel'
        elif kind == 'action':
            ok, msg, delta = _apply_action(profile, str(data.get('key', '')))
            code = str(data.get('key', ''))
        else:
            ok, msg, delta = _apply_gist(profile, str(data.get('key', '')))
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
    return JsonResponse({'ok': ok, 'message': msg, 'delta': delta, 'state': build_state(user)})

"""Lagos Life: the city map, transport, daily city events, district reputation and the Lagos Passport.

Everything here is a story setting with fictional game cash. Fares are not real transit guidance.
"""
from datetime import date

from .models import DistrictProgress


def _s(key, label, icon, energy, hunger, wallet, community, wellbeing, story):
    return {'key': key, 'label': label, 'icon': icon, 'energy': energy, 'hunger': hunger, 'wallet': wallet,
            'community': community, 'wellbeing': wellbeing, 'story': story}


DISTRICTS = [
    {'key': 'akoka', 'name': 'Akoka', 'icon': '🏛️', 'rank': 1, 'dist': 1, 'x': 36, 'y': 40, 'zone': 'Mainland',
     'vibe': 'Lecture halls, lagoon breeze and group reading.',
     'landmark': {'name': 'The lagoon front', 'icon': '🌊', 'fact': 'Study spots along the water where the breeze beats the heat.'},
     'spots': [
         _s('lagoon_read', 'Read by the lagoon', '📖', -10, -5, 0, 0, 8, 'You found a quiet bench by the water and finished a full chapter.'),
         _s('past_questions', 'Past-questions club', '📝', -12, -5, 0, 8, 3, 'You and three course mates tackled past questions and explained answers to each other.'),
         _s('buka_akoka', 'Campus buka lunch', '🍛', 4, 28, -1200, 2, 4, 'Rice, stew and a piece of fish. You are full and ready.'),
     ]},
    {'key': 'yaba', 'name': 'Yaba', 'icon': '💻', 'rank': 1, 'dist': 1, 'x': 47, 'y': 45, 'zone': 'Mainland',
     'vibe': 'Tech hub, cafés and creative energy.',
     'landmark': {'name': 'The Yaba tech corridor', 'icon': '🚀', 'fact': 'Where student founders, devs and designers share a street.'},
     'spots': [
         _s('tech_meetup', 'Tech meetup', '🧑‍💻', -10, -4, 0, 16, 6, 'You joined a free tech meetup, traded contacts and left with two project ideas.'),
         _s('cafe_work', 'Cafe work session', '☕', -12, -4, -1500, 4, 5, 'Wi-Fi, a cold drink and three hours of deep work.'),
         _s('freelance_ui', 'Freelance design gig', '🎨', -18, -8, 9000, 3, -2, 'You delivered a small design gig for a local startup and got paid.'),
     ]},
    {'key': 'surulere', 'name': 'Surulere', 'icon': '⚽', 'rank': 1, 'dist': 1, 'x': 26, 'y': 50, 'zone': 'Mainland',
     'vibe': 'Street football, suya smoke and loud good vibes.',
     'landmark': {'name': 'The national stadium', 'icon': '🏟️', 'fact': 'Big match memories and a lot of Lagos sports pride.'},
     'spots': [
         _s('street_football', 'Street football', '⚽', -20, -10, 0, 16, 10, 'You joined a street match, scored once and made new friends.'),
         _s('suya_night', 'Suya with the guys', '🍢', 2, 24, -1800, 14, 6, 'Spicy suya, onions and the best gist of the week.'),
         _s('tutor_lessons', 'Teach lessons', '🧮', -15, -6, 8000, 4, 0, 'You taught a few secondary school students maths and earned from lessons.'),
     ]},
    {'key': 'ikeja', 'name': 'Ikeja', 'icon': '📱', 'rank': 2, 'dist': 2, 'x': 44, 'y': 16, 'zone': 'Mainland',
     'vibe': 'Gadgets, malls, the airport and the Afrobeat scene.',
     'landmark': {'name': 'The gadget village', 'icon': '🔌', 'fact': 'Phones, laptops and chargers; bargaining is a sport here.'},
     'spots': [
         _s('gadget_haggle', 'Haggle for a charger', '🔋', -12, -5, -2000, 6, 5, 'You haggled hard, got a solid power bank and saved your semester from NEPA.'),
         _s('mall_walk', 'Mall window shopping', '🛍️', -10, -5, 0, 8, 7, 'You walked the mall with friends and only bought a cold drink.'),
         _s('afrobeat_night', 'Afrobeat night', '🎶', -18, -8, -2500, 20, 12, 'Live drums, good people and a night you will retell for weeks.'),
         _s('event_ushering', 'Event ushering job', '🎟️', -20, -10, 10000, 8, -2, 'You ushered at an event, stayed polite for hours and got paid.'),
     ]},
    {'key': 'oshodi', 'name': 'Oshodi', 'icon': '🚌', 'rank': 2, 'dist': 2, 'x': 62, 'y': 28, 'zone': 'Mainland',
     'vibe': 'Transport hub where everything and everyone passes.',
     'landmark': {'name': 'The Oshodi interchange', 'icon': '🛣️', 'fact': 'Buses, bridges and people flowing in every direction.'},
     'spots': [
         _s('market_run', 'Market delivery run', '📦', -22, -10, 9000, 4, -3, 'You carried parcels between stalls and earned your daily bread.'),
         _s('amala_stop', 'Amala and ewedu', '🍲', 3, 32, -1500, 6, 5, 'Hot amala, ewedu and gbegiri. You almost fell asleep happy.'),
         _s('bus_stop_gist', 'Bus-stop gist', '🗣️', -6, -3, 0, 14, 4, 'You waited at the bus stop and swapped gist with strangers.'),
     ]},
    {'key': 'ikorodu', 'name': 'Ikorodu', 'icon': '⛴️', 'rank': 3, 'dist': 3, 'x': 85, 'y': 26, 'zone': 'Mainland',
     'vibe': 'Calm side of town, the ferry and fresh local food.',
     'landmark': {'name': 'The Ikorodu ferry jetty', 'icon': '⛴️', 'fact': 'A water route that can beat road traffic on a bad day.'},
     'spots': [
         _s('ferry_ride', 'Ferry ride', '🚤', -4, -3, -1500, 6, 12, 'You took the ferry and watched the city slide by from the water.'),
         _s('fresh_fish', 'Fresh fish lunch', '🐟', 4, 30, -2000, 4, 6, 'Grilled fish, pepper sauce and a calm afternoon.'),
         _s('home_quiet', 'Quiet study afternoon', '📚', -12, -5, 0, 0, 10, 'No noise, no rush. You made real progress.'),
     ]},
    {'key': 'island', 'name': 'Lagos Island', 'icon': '🏙️', 'rank': 3, 'dist': 2, 'x': 44, 'y': 72, 'zone': 'Island',
     'vibe': 'Old Lagos: markets, museums and history in every street.',
     'landmark': {'name': 'The Freedom Park', 'icon': '🎭', 'fact': 'Once a colonial prison, now a space for art, music and ideas.'},
     'spots': [
         _s('balogun_bargain', 'Balogun market bargain', '🧵', -16, -6, -2500, 8, 6, 'You bargained like a pro and walked out with fabric and a smile.'),
         _s('museum_trip', 'Museum and history walk', '🗿', -10, -4, -500, 8, 9, 'You learned a lot about how Lagos became Lagos.'),
         _s('trader_help', 'Help at a trader’s stall', '🧺', -18, -8, 8500, 6, -1, 'You helped a trader for the day and learned how to speak customer.'),
     ]},
    {'key': 'vi', 'name': 'Victoria Island', 'icon': '🌆', 'rank': 4, 'dist': 3, 'x': 58, 'y': 82, 'zone': 'Island',
     'vibe': 'Corporate towers, networking and ocean views.',
     'landmark': {'name': 'The Eko Atlantic skyline', 'icon': '🏗️', 'fact': 'A new city rising from the Atlantic shoreline.'},
     'spots': [
         _s('network_event', 'Career networking event', '🤝', -12, -5, 0, 20, 5, 'You collected contacts, practised your pitch and met a mentor.'),
         _s('intern_shift', 'Internship shift', '💼', -22, -10, 14000, 6, -4, 'A long day of tasks, a lot of learning and a solid stipend.'),
         _s('rooftop_view', 'Rooftop sunset', '🌇', -4, -2, -3000, 10, 14, 'The skyline lit up gold and the week felt smaller.'),
     ]},
    {'key': 'lekki', 'name': 'Lekki', 'icon': '🌴', 'rank': 4, 'dist': 3, 'x': 82, 'y': 76, 'zone': 'Island',
     'vibe': 'Beaches, art and the long coast road.',
     'landmark': {'name': 'The conservation canopy walk', 'icon': '🌳', 'fact': 'A rope bridge above the trees, right in the middle of the city.'},
     'spots': [
         _s('beach_day', 'Beach day with friends', '🏖️', -12, -6, -2500, 18, 16, 'Sand, laughter and a sea breeze. You came back reset.'),
         _s('art_gallery', 'Art gallery visit', '🖼️', -8, -4, -1000, 8, 12, 'Four floors of Nigerian art made the semester feel bigger.'),
         _s('content_gig', 'Content creation gig', '📸', -18, -8, 12000, 8, -2, 'You shot and edited content for a small brand and got paid well.'),
     ]},
]
DISTRICT_BY_KEY = {d['key']: d for d in DISTRICTS}
DISTRICT_BY_NAME = {d['name']: d for d in DISTRICTS}

LANDMARK_REWARD = 4000

TRANSPORT = [
    {'key': 'danfo', 'name': 'Danfo', 'icon': '🚌', 'base': 500, 'energy': -6, 'wellbeing': -1, 'note': 'Cheap and loud. Hold your change.'},
    {'key': 'brt', 'name': 'BRT', 'icon': '🚍', 'base': 700, 'energy': -2, 'wellbeing': 1, 'note': 'Own lane, fewer surprises.'},
    {'key': 'keke', 'name': 'Keke', 'icon': '🛺', 'base': 900, 'energy': -4, 'wellbeing': 0, 'note': 'Short hops, tight corners.'},
    {'key': 'bolt', 'name': 'Ride-hail', 'icon': '🚗', 'base': 2500, 'energy': 0, 'wellbeing': 3, 'note': 'Costs more, saves energy.'},
]
TRANSPORT_BY_KEY = {t['key']: t for t in TRANSPORT}

# City events change daily. fare/pay are multipliers; energy is an extra travel energy cost.
EVENTS = [
    {'key': 'clear', 'name': 'Clear skies, light moving', 'icon': '☀️', 'fare': 1.0, 'pay': 1.0, 'energy': 0,
     'blurb': 'A smooth Lagos day. Roads flow and light is steady.'},
    {'key': 'goslow', 'name': 'Third Mainland go-slow', 'icon': '🚗', 'fare': 1.3, 'pay': 1.0, 'energy': 4,
     'blurb': 'Traffic is stuck for kilometres. Fares are up and travel costs extra energy.'},
    {'key': 'nepa', 'name': 'NEPA took light', 'icon': '🔌', 'fare': 1.0, 'pay': 1.1, 'energy': 2,
     'blurb': 'Power is out and generators are humming. Gigs pay a little more today.'},
    {'key': 'rain', 'name': 'Rain on the road', 'icon': '🌧️', 'fare': 1.5, 'pay': 1.0, 'energy': 3,
     'blurb': 'Flooded stretches and wet shoes. Fares surge and the walk is harder.'},
    {'key': 'detty', 'name': 'Detty December', 'icon': '🎉', 'fare': 1.25, 'pay': 1.5, 'energy': 2,
     'blurb': 'The city is alive. Event work pays big, and so do fares.'},
    {'key': 'owambe', 'name': 'Owambe weekend', 'icon': '🪘', 'fare': 1.1, 'pay': 1.25, 'energy': 1,
     'blurb': 'Aso ebi everywhere. Event gigs are paying well.'},
    {'key': 'alert', 'name': 'Alert day', 'icon': '💸', 'fare': 1.0, 'pay': 1.2, 'energy': 0,
     'blurb': 'Allowances landed. Everyone is hiring and spending.'},
    {'key': 'harmattan', 'name': 'Harmattan haze', 'icon': '🌫️', 'fare': 1.0, 'pay': 1.0, 'energy': 1,
     'blurb': 'Dry dust in the air. Take it easy and keep water close.'},
]
EVENT_BY_KEY = {e['key']: e for e in EVENTS}


def city_today(today=None):
    today = today or date.today()
    pool = list(EVENTS)
    if today.month == 12:
        pool += [EVENT_BY_KEY['detty']] * 3
    if today.month in (12, 1, 2):
        pool += [EVENT_BY_KEY['harmattan']]
    return pool[(today.toordinal() * 7 + 3) % len(pool)]


REP_TIERS = [(8, 'Local', 'pay +15% here'), (3, 'Regular', 'fares -20% here'), (1, 'Visitor', ''), (0, 'Stranger', '')]


def rep_tier(visits):
    for need, name, perk in REP_TIERS:
        if visits >= need:
            return {'name': name, 'perk': perk, 'visits': visits}
    return {'name': 'Stranger', 'perk': '', 'visits': visits}


def progress_map(user):
    return {p.district: p for p in DistrictProgress.objects.filter(user=user)}


def fare(district, transport, event, visits):
    cost = transport['base'] * district['dist'] * event['fare']
    if visits >= 3:
        cost *= 0.8
    return int(round(cost / 50.0) * 50)


def pay_multiplier(event, visits, wallet):
    if wallet <= 0:
        return 1.0
    mult = event['pay']
    if visits >= 8:
        mult *= 1.15
    return mult


def city_view(user, profile, rank_index, event, selected_key=None):
    prog = progress_map(user)
    here = DISTRICT_BY_NAME.get(profile.game_location)
    selected = DISTRICT_BY_KEY.get(selected_key) or here or DISTRICTS[0]
    nodes = []
    for d in DISTRICTS:
        p = prog.get(d['key'])
        visits = p.visits if p else 0
        nodes.append({**d, 'visits': visits, 'stamped': bool(p and p.stamped), 'locked': rank_index < d['rank'],
                      'here': bool(here and here['key'] == d['key']), 'selected': d['key'] == selected['key'],
                      'rep': rep_tier(visits)})
    sel = next(n for n in nodes if n['key'] == selected['key'])
    transport = []
    for t in TRANSPORT:
        transport.append({**t, 'fare': fare(sel, t, event, sel['visits']),
                          'energy_cost': max(0, -(t['energy'] - event['energy'])),
                          'affordable': profile.game_wallet >= fare(sel, t, event, sel['visits'])})
    spots = []
    for s in sel['spots']:
        wallet = s['wallet']
        if wallet > 0:
            wallet = int(round(wallet * pay_multiplier(event, sel['visits'], wallet) / 50.0) * 50)
        spots.append({**s, 'wallet': wallet})
    return {'nodes': nodes, 'selected': sel, 'here': here, 'transport': transport, 'spots': spots,
            'stamps': sum(1 for n in nodes if n['stamped']), 'total': len(nodes)}


def passport_titles(user):
    stamps = DistrictProgress.objects.filter(user=user, stamped=True).count()
    titles = []
    if stamps >= 5:
        titles.append('Lagos Insider')
    if stamps >= len(DISTRICTS):
        titles.append('Eko Legend')
    return titles


def travel(profile, user, district_key, mode, rank_index, event):
    """Move the student to a district. Returns (ok, story, wallet_delta)."""
    d = DISTRICT_BY_KEY.get(district_key)
    t = TRANSPORT_BY_KEY.get(mode)
    if not d or not t:
        return False, 'Choose a district and a way to get there.', 0
    if rank_index < d['rank']:
        return False, f'{d["name"]} unlocks at a higher operator rank. Keep earning XP.', 0
    if profile.game_location == d['name']:
        return False, f'You are already in {d["name"]}.', 0
    p, _ = DistrictProgress.objects.get_or_create(user=user, district=d['key'])
    cost = fare(d, t, event, p.visits)
    energy_cost = max(0, -(t['energy'] - event['energy']))
    if profile.game_wallet < cost:
        return False, f'You need ₦{cost:,} game cash for that ride. Try a cheaper option.', 0
    if profile.energy < energy_cost:
        return False, 'You are too tired for that trip. Rest first or take a ride that costs less energy.', 0
    profile.game_wallet -= cost
    profile.energy = max(0, profile.energy - energy_cost)
    profile.wellbeing = max(0, min(100, profile.wellbeing + t['wellbeing']))
    profile.community = min(100, profile.community + 2)
    profile.game_location = d['name']
    p.visits += 1
    p.save(update_fields=['visits'])
    story = f'You took a {t["name"].lower()} to {d["name"]} for ₦{cost:,}.'
    if event['key'] in ('goslow', 'rain'):
        story += f' ({event["name"]} made it slow.)'
    return True, story, -cost


def do_spot(profile, user, spot_key, event):
    """Do something at the district you are in. Returns (ok, story, wallet_delta)."""
    d = DISTRICT_BY_NAME.get(profile.game_location)
    if not d:
        return False, 'Travel to a Lagos district first.', 0
    p, _ = DistrictProgress.objects.get_or_create(user=user, district=d['key'])
    if spot_key == 'landmark':
        first = not p.stamped
        lm = d['landmark']
        if profile.energy < 8:
            return False, 'You are too tired to explore. Rest first.', 0
        profile.energy -= 8
        profile.community = min(100, profile.community + (8 if first else 3))
        profile.wellbeing = min(100, profile.wellbeing + (10 if first else 4))
        delta = 0
        if first:
            p.stamped = True
            p.visits += 1
            p.save(update_fields=['stamped', 'visits'])
            profile.game_wallet += LANDMARK_REWARD
            delta = LANDMARK_REWARD
            return True, f'Passport stamped: {lm["name"]}. {lm["fact"]} +₦{LANDMARK_REWARD:,}.', delta
        return True, f'You revisited {lm["name"]}. It never gets old.', 0
    spot = next((s for s in d['spots'] if s['key'] == spot_key), None)
    if not spot:
        return False, 'That spot is not available here.', 0
    wallet = spot['wallet']
    if wallet > 0:
        wallet = int(round(wallet * pay_multiplier(event, p.visits, wallet) / 50.0) * 50)
    if profile.energy < max(0, -spot['energy']):
        return False, 'You are low on energy. Rest first, then take on another activity.', 0
    if profile.game_wallet + wallet < 0:
        return False, 'Not enough game cash for that. Pick a free spot or a gig.', 0
    profile.game_wallet += wallet
    profile.energy = max(0, min(100, profile.energy + spot['energy']))
    profile.hunger = max(0, min(100, profile.hunger + spot['hunger']))
    profile.community = max(0, min(100, profile.community + spot['community']))
    profile.wellbeing = max(0, min(100, profile.wellbeing + spot['wellbeing']))
    p.visits += 1
    p.save(update_fields=['visits'])
    story = spot['story']
    if wallet > 0 and event['pay'] > 1:
        story += f' ({event["name"]} bonus applied.)'
    return True, story, wallet

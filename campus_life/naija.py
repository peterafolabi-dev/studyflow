"""Naija Life: a Nigeria-wide student-life world. 36 states and the FCT in six zones, with Lagos in detail.

Everything here is a story setting with fictional game cash. Fares and places are not real travel guidance.
New universities plug in through UNIVERSITIES: add one line with the school's home state and campus name.
"""
from datetime import date

from .models import DistrictProgress


def _s(key, label, icon, energy, hunger, wallet, community, wellbeing, story):
    return {'key': key, 'label': label, 'icon': icon, 'energy': energy, 'hunger': hunger, 'wallet': wallet,
            'community': community, 'wellbeing': wellbeing, 'story': story}


ZONES = [
    {'key': 'sw', 'name': 'South West', 'icon': '🌅', 'blurb': 'Lagos, Ogun, Oyo, Osun, Ondo and Ekiti'},
    {'key': 'ss', 'name': 'South South', 'icon': '🛢️', 'blurb': 'Edo, Delta, Rivers, Bayelsa, Akwa Ibom and Cross River'},
    {'key': 'se', 'name': 'South East', 'icon': '🏔️', 'blurb': 'Anambra, Enugu, Imo, Abia and Ebonyi'},
    {'key': 'nc', 'name': 'North Central', 'icon': '🏞️', 'blurb': 'FCT, Niger, Kwara, Kogi, Benue, Nasarawa and Plateau'},
    {'key': 'nw', 'name': 'North West', 'icon': '🕌', 'blurb': 'Kaduna, Kano, Katsina, Sokoto, Kebbi, Zamfara and Jigawa'},
    {'key': 'ne', 'name': 'North East', 'icon': '🌾', 'blurb': 'Borno, Adamawa, Taraba, Bauchi, Gombe and Yobe'},
]
ZONE_BY_KEY = {z['key']: z for z in ZONES}
_ZD = {('sw', 'ss'): 1, ('sw', 'se'): 1, ('sw', 'nc'): 1, ('sw', 'nw'): 2, ('sw', 'ne'): 2,
       ('ss', 'se'): 1, ('ss', 'nc'): 1, ('ss', 'nw'): 2, ('ss', 'ne'): 2,
       ('se', 'nc'): 1, ('se', 'nw'): 2, ('se', 'ne'): 2,
       ('nc', 'nw'): 1, ('nc', 'ne'): 1, ('nw', 'ne'): 1}


def zone_distance(a, b):
    if a == b:
        return 0
    return _ZD.get((a, b)) or _ZD.get((b, a)) or 2


# Add a university here to give its students a home campus. state is a key from STATE_ROWS or 'lagos'.
UNIVERSITIES = {
    'FUT Minna': {'state': 'niger', 'campus': 'Gidan Kwano', 'icon': '🏛️'},
    'UNILAG': {'state': 'lagos', 'campus': 'Akoka Campus', 'icon': '🏛️'},
    'UI': {'state': 'oyo', 'campus': 'Ibadan Campus', 'icon': '🏛️'},
    'ABU': {'state': 'kaduna', 'campus': 'Samaru Campus', 'icon': '🏛️'},
    'OAU': {'state': 'osun', 'campus': 'Ile-Ife Campus', 'icon': '🏛️'},
    'FUTA': {'state': 'ondo', 'campus': 'Akure Campus', 'icon': '🏛️'},
    'UNIBEN': {'state': 'edo', 'campus': 'Ugbowo Campus', 'icon': '🏛️'},
    'UNIPORT': {'state': 'rivers', 'campus': 'Choba Campus', 'icon': '🏛️'},
    'BUK': {'state': 'kano', 'campus': 'Kano Campus', 'icon': '🏛️'},
    'LASU': {'state': 'lagos', 'campus': 'Ojo Campus', 'icon': '🏛️'},
    'UNN': {'state': 'enugu', 'campus': 'Nsukka Campus', 'icon': '🏛️'},
    'UNILORIN': {'state': 'kwara', 'campus': 'Ilorin Campus', 'icon': '🏛️'},
    'UNIJOS': {'state': 'plateau', 'campus': 'Jos Campus', 'icon': '🏛️'},
    'UNIZIK': {'state': 'anambra', 'campus': 'Awka Campus', 'icon': '🏛️'},
    'FUTO': {'state': 'imo', 'campus': 'Owerri Campus', 'icon': '🏛️'},
    'UNICAL': {'state': 'cross_river', 'campus': 'Calabar Campus', 'icon': '🏛️'},
    'UNIUYO': {'state': 'akwa_ibom', 'campus': 'Uyo Campus', 'icon': '🏛️'},
    'UDUS': {'state': 'sokoto', 'campus': 'Sokoto Campus', 'icon': '🏛️'},
    'UNIMAID': {'state': 'borno', 'campus': 'Maiduguri Campus', 'icon': '🏛️'},
    'ATBU': {'state': 'bauchi', 'campus': 'Bauchi Campus', 'icon': '🏛️'},
    'FUOYE': {'state': 'ekiti', 'campus': 'Oye-Ekiti Campus', 'icon': '🏛️'},
}
DEFAULT_UNIVERSITY = {'state': 'lagos', 'campus': 'Your Campus', 'icon': '🏛️'}

# (key, name, zone, hub city, icon, vibe, landmark icon, landmark, fact, local dish, dish icon)
STATE_ROWS = [
    ('ogun', 'Ogun', 'sw', 'Abeokuta', '🪨', 'Rock-top views and campus towns.', '🪨', 'Olumo Rock', 'A rocky hill with caves and views over Abeokuta.', 'Ofada rice and stew', '🍛'),
    ('oyo', 'Oyo', 'sw', 'Ibadan', '🏙️', 'A sprawling old city with a big student crowd.', '🗼', 'Bower Tower', 'A viewing tower on a hill above Ibadan.', 'Amala and gbegiri', '🍲'),
    ('osun', 'Osun', 'sw', 'Osogbo', '🌿', 'Culture, art and calm green spaces.', '🌳', 'Osun-Osogbo Sacred Grove', 'A forest shrine recognised as a UNESCO World Heritage Site.', 'Pounded yam and efo', '🍲'),
    ('ondo', 'Ondo', 'sw', 'Akure', '⛰️', 'Hills, rocks and a quick-moving school town.', '⛰️', 'Idanre Hills', 'A hill range with a long staircase and sweeping views.', 'Pounded yam and egusi', '🍲'),
    ('ekiti', 'Ekiti', 'sw', 'Ado-Ekiti', '♨️', 'The land of knowledge, cool air and big learners.', '♨️', 'Ikogosi Warm Springs', 'Where a warm and a cold spring meet.', 'Iyan and efo riro', '🍲'),
    ('edo', 'Edo', 'ss', 'Benin City', '🗿', 'Ancient art, old walls and a lively city.', '🗿', 'Benin art and the old city walls', 'Famous for centuries of bronze and ivory art.', 'Black soup', '🍲'),
    ('delta', 'Delta', 'ss', 'Asaba', '🌉', 'River towns and a busy crossing to the east.', '🌉', 'The Niger bridge', 'A major crossing over the River Niger.', 'Banga soup and starch', '🍲'),
    ('rivers', 'Rivers', 'ss', 'Port Harcourt', '🏭', 'The garden city, busy and ambitious.', '🌆', 'Port Harcourt Pleasure Park', 'A popular hangout with rides and green space.', 'Bole and fish', '🐟'),
    ('bayelsa', 'Bayelsa', 'ss', 'Yenagoa', '🛶', 'Creeks, canoes and calm waterfront.', '🛶', 'The Yenagoa waterfront', 'A creek city where boats are part of daily life.', 'Fisherman soup', '🐟'),
    ('akwa_ibom', 'Akwa Ibom', 'ss', 'Uyo', '🏖️', 'Tidy streets and a long coast.', '🏖️', 'Ibeno Beach', 'One of the longest sandy beaches in West Africa.', 'Afang soup', '🍲'),
    ('cross_river', 'Cross River', 'ss', 'Calabar', '🎭', 'The carnival city of culture and hills.', '🎭', 'The Calabar Carnival', 'A giant December street parade with costumes and music.', 'Edikang ikong', '🍲'),
    ('anambra', 'Anambra', 'se', 'Awka', '🛍️', 'Busy markets and sharp entrepreneurs.', '🛍️', 'Onitsha Main Market', 'One of the biggest open markets in West Africa.', 'Abacha and ugba', '🥗'),
    ('enugu', 'Enugu', 'se', 'Enugu', '⛏️', 'The coal city with cool hills and green parks.', '🌲', 'Nike Lake', 'A lake resort and a popular weekend hangout.', 'Ofe onugbu', '🍲'),
    ('imo', 'Imo', 'se', 'Owerri', '🌇', 'Lively nights and warm hospitality.', '🌊', 'Oguta Lake', 'A calm lake and a favourite weekend getaway.', 'Ofe owerri', '🍲'),
    ('abia', 'Abia', 'se', 'Umuahia', '🧵', 'Made-in-Nigeria craft and heavy trade.', '🧵', 'Ariaria Market', 'A huge market known for locally made shoes and clothes.', 'Ukwa', '🍲'),
    ('ebonyi', 'Ebonyi', 'se', 'Abakaliki', '🌾', 'Rice fields and quiet small-city life.', '🌾', 'The Abakaliki rice mills', 'Known across the country for its local rice.', 'Local rice and stew', '🍚'),
    ('fct', 'FCT Abuja', 'nc', 'Abuja', '🏛️', 'Wide roads, hills and the seat of government.', '🪨', 'Zuma Rock', 'A giant rock at the gateway to the capital.', 'Suya and pepper soup', '🍢'),
    ('niger', 'Niger', 'nc', 'Minna', '🌊', 'Dams, rivers and the biggest state by size.', '💦', 'Gurara Falls', 'A wide waterfall that draws weekend visitors.', 'Tuwo and miyan kuka', '🍲'),
    ('kwara', 'Kwara', 'nc', 'Ilorin', '🏜️', 'A calm university city with a blend of cultures.', '⛰️', 'Sobi Hill', 'A hill that looks over the whole of Ilorin.', 'Yam and egg sauce', '🍳'),
    ('kogi', 'Kogi', 'nc', 'Lokoja', '🌍', 'The meeting point of two great rivers.', '🌍', 'The river confluence', 'Where the Niger and Benue rivers meet at Lokoja.', 'Yam and pepper sauce', '🍠'),
    ('benue', 'Benue', 'nc', 'Makurdi', '🌽', 'Farmland and the food basket of the nation.', '🌉', 'The Benue River bridge', 'A river crossing at the heart of Makurdi.', 'Yam pottage', '🍠'),
    ('nasarawa', 'Nasarawa', 'nc', 'Lafia', '💧', 'Quiet towns close to the capital.', '💧', 'Farin Ruwa Waterfall', 'A tall waterfall tucked in the hills.', 'Tuwo masara', '🍲'),
    ('plateau', 'Plateau', 'nc', 'Jos', '🦁', 'Cool weather, rocks and a student crowd.', '🦁', 'Jos Wildlife Park', 'A green park with animals and a cool breeze.', 'Dambu and vegetables', '🥗'),
    ('kaduna', 'Kaduna', 'nw', 'Kaduna', '🏫', 'A big education and railway hub.', '🏛️', 'Arewa House', 'A museum and research centre on northern history.', 'Tuwo shinkafa and miyan taushe', '🍲'),
    ('kano', 'Kano', 'nw', 'Kano', '🏺', 'An ancient trade city with legendary markets.', '🏺', 'Kurmi Market and the old city', 'One of the oldest markets in West Africa.', 'Kilishi', '🥩'),
    ('katsina', 'Katsina', 'nw', 'Katsina', '🕌', 'A historic city of scholars and rich culture.', '🕌', 'Gobarau Minaret', 'A centuries-old minaret in the old city.', 'Masa', '🥞'),
    ('sokoto', 'Sokoto', 'nw', 'Sokoto', '🌙', 'A city of heritage and deep tradition.', '🕌', 'The Sultan’s Palace', 'The seat of one of the most respected institutions in the country.', 'Fura da nono', '🥛'),
    ('kebbi', 'Kebbi', 'nw', 'Birnin Kebbi', '🎣', 'River life and a famous fishing festival.', '🎣', 'The Argungu Fishing Festival', 'A yearly festival where people fish by hand and net.', 'Grilled river fish', '🐟'),
    ('zamfara', 'Zamfara', 'nw', 'Gusau', '🌾', 'Farmland and long market days.', '🛍️', 'The Gusau market', 'A busy trading centre for grain and cattle.', 'Kunu and masa', '🥛'),
    ('jigawa', 'Jigawa', 'nw', 'Dutse', '🪨', 'Rock formations and wide skies.', '🎨', 'The Birnin Kudu rock paintings', 'Ancient rock art that tells old stories.', 'Dambu', '🍚'),
    ('borno', 'Borno', 'ne', 'Maiduguri', '🌅', 'A resilient city of trade and strong community.', '🛍️', 'The Maiduguri markets', 'A lively trading centre for the whole region.', 'Dambu nama', '🥩'),
    ('adamawa', 'Adamawa', 'ne', 'Yola', '🏞️', 'River views and mountains on the horizon.', '🌅', 'The Yola riverbank', 'Sunsets over the River Benue.', 'Kunu', '🥛'),
    ('taraba', 'Taraba', 'ne', 'Jalingo', '🏔️', 'Highlands, tea country and national parks.', '🏔️', 'The Mambilla Plateau', 'A cool highland known for tea and cattle.', 'Fish pepper soup', '🐟'),
    ('bauchi', 'Bauchi', 'ne', 'Bauchi', '🐘', 'Hills, springs and a famous game reserve.', '🐘', 'Yankari Game Reserve', 'A game reserve with warm springs and wildlife.', 'Tuwo and miyan kuka', '🍲'),
    ('gombe', 'Gombe', 'ne', 'Gombe', '⛰️', 'Quiet hills and a growing university scene.', '⛰️', 'Tangale Peak', 'A rocky peak that draws hikers.', 'Kunun tsamiya', '🥛'),
    ('yobe', 'Yobe', 'ne', 'Damaturu', '🦆', 'Wetlands and wide-open skies.', '🦆', 'The Hadejia-Nguru wetlands', 'A seasonal wetland full of migrating birds.', 'Masa', '🥞'),
]

LAGOS_DISTRICTS = [
    {'key': 'akoka', 'name': 'Akoka', 'icon': '🏛️', 'rank': 1, 'dist': 1, 'x': 36, 'y': 40, 'zone': 'sw', 'state': 'Lagos', 'area': 'Mainland',
     'vibe': 'Lecture halls, lagoon breeze and group reading.',
     'landmark': {'name': 'The lagoon front', 'icon': '🌊', 'fact': 'Study spots along the water where the breeze beats the heat.'},
     'spots': [
         _s('lagoon_read', 'Read by the lagoon', '📖', -10, -5, 0, 0, 8, 'You found a quiet bench by the water and finished a full chapter.'),
         _s('past_questions', 'Past-questions club', '📝', -12, -5, 0, 8, 3, 'You and three course mates tackled past questions and explained answers to each other.'),
         _s('buka_akoka', 'Campus buka lunch', '🍛', 4, 28, -1200, 2, 4, 'Rice, stew and a piece of fish. You are full and ready.'),
     ]},
    {'key': 'yaba', 'name': 'Yaba', 'icon': '💻', 'rank': 1, 'dist': 1, 'x': 47, 'y': 45, 'zone': 'sw', 'state': 'Lagos', 'area': 'Mainland',
     'vibe': 'Tech hub, cafés and creative energy.',
     'landmark': {'name': 'The Yaba tech corridor', 'icon': '🚀', 'fact': 'Where student founders, devs and designers share a street.'},
     'spots': [
         _s('tech_meetup', 'Tech meetup', '🧑‍💻', -10, -4, 0, 16, 6, 'You joined a free tech meetup, traded contacts and left with two project ideas.'),
         _s('cafe_work', 'Cafe work session', '☕', -12, -4, -1500, 4, 5, 'Wi-Fi, a cold drink and three hours of deep work.'),
         _s('freelance_ui', 'Freelance design gig', '🎨', -18, -8, 9000, 3, -2, 'You delivered a small design gig for a local startup and got paid.'),
     ]},
    {'key': 'surulere', 'name': 'Surulere', 'icon': '⚽', 'rank': 1, 'dist': 1, 'x': 26, 'y': 50, 'zone': 'sw', 'state': 'Lagos', 'area': 'Mainland',
     'vibe': 'Street football, suya smoke and loud good vibes.',
     'landmark': {'name': 'The national stadium', 'icon': '🏟️', 'fact': 'Big match memories and a lot of Lagos sports pride.'},
     'spots': [
         _s('street_football', 'Street football', '⚽', -20, -10, 0, 16, 10, 'You joined a street match, scored once and made new friends.'),
         _s('suya_night', 'Suya with the guys', '🍢', 2, 24, -1800, 14, 6, 'Spicy suya, onions and the best gist of the week.'),
         _s('tutor_lessons', 'Teach lessons', '🧮', -15, -6, 8000, 4, 0, 'You taught a few secondary school students maths and earned from lessons.'),
     ]},
    {'key': 'ikeja', 'name': 'Ikeja', 'icon': '📱', 'rank': 2, 'dist': 2, 'x': 44, 'y': 16, 'zone': 'sw', 'state': 'Lagos', 'area': 'Mainland',
     'vibe': 'Gadgets, malls, the airport and the Afrobeat scene.',
     'landmark': {'name': 'The gadget village', 'icon': '🔌', 'fact': 'Phones, laptops and chargers; bargaining is a sport here.'},
     'spots': [
         _s('gadget_haggle', 'Haggle for a charger', '🔋', -12, -5, -2000, 6, 5, 'You haggled hard, got a solid power bank and saved your semester from NEPA.'),
         _s('mall_walk', 'Mall window shopping', '🛍️', -10, -5, 0, 8, 7, 'You walked the mall with friends and only bought a cold drink.'),
         _s('afrobeat_night', 'Afrobeat night', '🎶', -18, -8, -2500, 20, 12, 'Live drums, good people and a night you will retell for weeks.'),
         _s('event_ushering', 'Event ushering job', '🎟️', -20, -10, 10000, 8, -2, 'You ushered at an event, stayed polite for hours and got paid.'),
     ]},
    {'key': 'oshodi', 'name': 'Oshodi', 'icon': '🚌', 'rank': 2, 'dist': 2, 'x': 62, 'y': 28, 'zone': 'sw', 'state': 'Lagos', 'area': 'Mainland',
     'vibe': 'Transport hub where everything and everyone passes.',
     'landmark': {'name': 'The Oshodi interchange', 'icon': '🛣️', 'fact': 'Buses, bridges and people flowing in every direction.'},
     'spots': [
         _s('market_run', 'Market delivery run', '📦', -22, -10, 9000, 4, -3, 'You carried parcels between stalls and earned your daily bread.'),
         _s('amala_stop', 'Amala and ewedu', '🍲', 3, 32, -1500, 6, 5, 'Hot amala, ewedu and gbegiri. You almost fell asleep happy.'),
         _s('bus_stop_gist', 'Bus-stop gist', '🗣️', -6, -3, 0, 14, 4, 'You waited at the bus stop and swapped gist with strangers.'),
     ]},
    {'key': 'ikorodu', 'name': 'Ikorodu', 'icon': '⛴️', 'rank': 3, 'dist': 3, 'x': 85, 'y': 26, 'zone': 'sw', 'state': 'Lagos', 'area': 'Mainland',
     'vibe': 'Calm side of town, the ferry and fresh local food.',
     'landmark': {'name': 'The Ikorodu ferry jetty', 'icon': '⛴️', 'fact': 'A water route that can beat road traffic on a bad day.'},
     'spots': [
         _s('ferry_ride', 'Ferry ride', '🚤', -4, -3, -1500, 6, 12, 'You took the ferry and watched the city slide by from the water.'),
         _s('fresh_fish', 'Fresh fish lunch', '🐟', 4, 30, -2000, 4, 6, 'Grilled fish, pepper sauce and a calm afternoon.'),
         _s('home_quiet', 'Quiet study afternoon', '📚', -12, -5, 0, 0, 10, 'No noise, no rush. You made real progress.'),
     ]},
    {'key': 'island', 'name': 'Lagos Island', 'icon': '🏙️', 'rank': 3, 'dist': 2, 'x': 44, 'y': 72, 'zone': 'sw', 'state': 'Lagos', 'area': 'Island',
     'vibe': 'Old Lagos: markets, museums and history in every street.',
     'landmark': {'name': 'The Freedom Park', 'icon': '🎭', 'fact': 'Once a colonial prison, now a space for art, music and ideas.'},
     'spots': [
         _s('balogun_bargain', 'Balogun market bargain', '🧵', -16, -6, -2500, 8, 6, 'You bargained like a pro and walked out with fabric and a smile.'),
         _s('museum_trip', 'Museum and history walk', '🗿', -10, -4, -500, 8, 9, 'You learned a lot about how Lagos became Lagos.'),
         _s('trader_help', 'Help at a trader’s stall', '🧺', -18, -8, 8500, 6, -1, 'You helped a trader for the day and learned how to speak customer.'),
     ]},
    {'key': 'vi', 'name': 'Victoria Island', 'icon': '🌆', 'rank': 4, 'dist': 3, 'x': 58, 'y': 82, 'zone': 'sw', 'state': 'Lagos', 'area': 'Island',
     'vibe': 'Corporate towers, networking and ocean views.',
     'landmark': {'name': 'The Eko Atlantic skyline', 'icon': '🏗️', 'fact': 'A new city rising from the Atlantic shoreline.'},
     'spots': [
         _s('network_event', 'Career networking event', '🤝', -12, -5, 0, 20, 5, 'You collected contacts, practised your pitch and met a mentor.'),
         _s('intern_shift', 'Internship shift', '💼', -22, -10, 14000, 6, -4, 'A long day of tasks, a lot of learning and a solid stipend.'),
         _s('rooftop_view', 'Rooftop sunset', '🌇', -4, -2, -3000, 10, 14, 'The skyline lit up gold and the week felt smaller.'),
     ]},
    {'key': 'lekki', 'name': 'Lekki', 'icon': '🌴', 'rank': 4, 'dist': 3, 'x': 82, 'y': 76, 'zone': 'sw', 'state': 'Lagos', 'area': 'Island',
     'vibe': 'Beaches, art and the long coast road.',
     'landmark': {'name': 'The conservation canopy walk', 'icon': '🌳', 'fact': 'A rope bridge above the trees, right in the middle of the city.'},
     'spots': [
         _s('beach_day', 'Beach day with friends', '🏖️', -12, -6, -2500, 18, 16, 'Sand, laughter and a sea breeze. You came back reset.'),
         _s('art_gallery', 'Art gallery visit', '🖼️', -8, -4, -1000, 8, 12, 'Four floors of Nigerian art made the semester feel bigger.'),
         _s('content_gig', 'Content creation gig', '📸', -18, -8, 12000, 8, -2, 'You shot and edited content for a small brand and got paid well.'),
     ]},
]


def _state_place(row):
    key, name, zone, hub, icon, vibe, lm_icon, lm_name, lm_fact, dish, dish_icon = row
    return {
        'key': key, 'name': name, 'icon': icon, 'rank': 1, 'dist': 2, 'zone': zone, 'state': name, 'area': hub,
        'vibe': vibe, 'landmark': {'name': lm_name, 'icon': lm_icon, 'fact': lm_fact},
        'spots': [
            _s('eat', f'Try {dish.lower()}', dish_icon, 3, 30, -1500, 3, 5, f'You sat down for {dish.lower()} in {hub}. It hit the spot.'),
            _s('walk', f'Explore {hub}', '🚶', -10, -4, 0, 10, 8, f'You walked around {hub}, met friendly people and picked up local gist.'),
            _s('study', f'Study session in {hub}', '📚', -10, -4, 0, 4, 6, f'You found a quiet spot in {hub} and made real progress.'),
            _s('gig', f'Local gig in {hub}', '💼', -18, -8, 8000, 3, -2, f'You picked up a small gig in {hub} and got paid.'),
        ],
    }


PLACES = LAGOS_DISTRICTS + [_state_place(r) for r in STATE_ROWS]
DISTRICTS = PLACES  # old name kept for imports
DISTRICT_BY_KEY = {d['key']: d for d in PLACES}
DISTRICT_BY_NAME = {d['name']: d for d in PLACES}
STATE_NAMES = sorted({p['state'] for p in PLACES})

LANDMARK_REWARD = 4000


def home_info(university):
    info = UNIVERSITIES.get(university, DEFAULT_UNIVERSITY)
    state_key = info['state']
    if state_key == 'lagos':
        zone, state_name = 'sw', 'Lagos'
    else:
        row = DISTRICT_BY_KEY[state_key]
        zone, state_name = row['zone'], row['state']
    return {'campus': info['campus'], 'icon': info['icon'], 'state_key': state_key, 'zone': zone,
            'state': state_name, 'university': university}


def home_place(home):
    return {'key': 'home', 'name': home['campus'], 'icon': home['icon'], 'rank': 1, 'dist': 1, 'zone': home['zone'],
            'state': home['state'], 'area': 'Home campus',
            'vibe': 'Your lecture halls, hostel and everyday student life.', 'landmark': None,
            'spots': [
                _s('lecture_hall', 'Sit in on a lecture', '🎓', -10, -5, 0, 4, 4, 'You took notes, asked one good question and left with a clearer head.'),
                _s('canteen', 'Canteen plate', '🍛', 4, 30, -1200, 4, 4, 'Rice, stew and a cold drink between classes.'),
                _s('hostel_study', 'Hostel reading hour', '📖', -8, -4, 0, 2, 8, 'You switched off your notifications and read for an hour.'),
                _s('campus_gig', 'Campus errand gig', '🎒', -14, -6, 6000, 4, -1, 'You ran errands for a few course mates and earned some cash.'),
            ]}

LOCAL_TRANSPORT = [
    {'key': 'danfo', 'name': 'Danfo', 'icon': '🚌', 'base': 500, 'energy': -6, 'wellbeing': -1, 'note': 'Cheap and loud. Hold your change.'},
    {'key': 'brt', 'name': 'BRT', 'icon': '🚍', 'base': 700, 'energy': -2, 'wellbeing': 1, 'note': 'Own lane, fewer surprises.'},
    {'key': 'keke', 'name': 'Keke', 'icon': '🛺', 'base': 900, 'energy': -4, 'wellbeing': 0, 'note': 'Short hops, tight corners.'},
    {'key': 'bolt', 'name': 'Ride-hail', 'icon': '🚗', 'base': 2500, 'energy': 0, 'wellbeing': 3, 'note': 'Costs more, saves energy.'},
]
LONG_TRANSPORT = [
    {'key': 'bus', 'name': 'Luxury bus', 'icon': '🚌', 'base': 4000, 'energy': -12, 'wellbeing': -1, 'note': 'Long road, cheap seat.'},
    {'key': 'train', 'name': 'Train', 'icon': '🚆', 'base': 5500, 'energy': -8, 'wellbeing': 1, 'note': 'Steady ride with a window.'},
    {'key': 'car', 'name': 'Private car', 'icon': '🚙', 'base': 9000, 'energy': -5, 'wellbeing': 2, 'note': 'Your pace, your music.'},
    {'key': 'flight', 'name': 'Flight', 'icon': '✈️', 'base': 14000, 'energy': -3, 'wellbeing': 2, 'note': 'Fastest, priciest.'},
]
TRANSPORT = LOCAL_TRANSPORT + LONG_TRANSPORT
TRANSPORT_BY_KEY = {t['key']: t for t in TRANSPORT}

# City events change daily. fare/pay are multipliers; energy is an extra travel energy cost.
EVENTS = [
    {'key': 'clear', 'name': 'Clear skies, light moving', 'icon': '☀️', 'fare': 1.0, 'pay': 1.0, 'energy': 0,
     'blurb': 'A smooth Lagos day. Roads flow and light is steady.'},
    {'key': 'goslow', 'name': 'Go-slow on the express', 'icon': '🚗', 'fare': 1.3, 'pay': 1.0, 'energy': 4,
     'blurb': 'Traffic is stuck for kilometres on the main road. Fares are up and travel costs extra energy.'},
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


def effective(place, home):
    """Rank needed and travel distance for this place, seen from the student's home zone."""
    zd = zone_distance(home['zone'], place['zone'])
    return {'zd': zd, 'rank': min(7, place['rank'] + zd), 'long': zd > 0}


def transport_for(place, home):
    return LONG_TRANSPORT if effective(place, home)['long'] else LOCAL_TRANSPORT


def fare(place, transport, event, visits, home):
    eff = effective(place, home)
    steps = eff['zd'] if eff['long'] else place['dist']
    cost = transport['base'] * steps * event['fare']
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


def _spot_pay(spot, event, visits):
    wallet = spot['wallet']
    if wallet > 0:
        wallet = int(round(wallet * pay_multiplier(event, visits, wallet) / 50.0) * 50)
    return wallet


def _all_places(home):
    return [home_place(home)] + PLACES


def city_view(user, profile, rank_index, event, selected_key=None, zone_key=None, home=None):
    home = home or home_info('')
    prog = progress_map(user)
    places = _all_places(home)
    by_key = {p['key']: p for p in places}
    loc = profile.game_location
    here = by_key['home'] if loc in ('Campus', home['campus']) else DISTRICT_BY_NAME.get(loc)
    selected = by_key.get(selected_key) or here or by_key['home']
    zone_key = zone_key if zone_key in ZONE_BY_KEY else selected['zone']
    nodes = []
    for d in places:
        p = prog.get(d['key'])
        visits = p.visits if p else 0
        eff = effective(d, home)
        nodes.append({**d, 'visits': visits, 'stamped': bool(p and p.stamped), 'need_rank': eff['rank'],
                      'locked': rank_index < eff['rank'], 'here': bool(here and here['key'] == d['key']),
                      'selected': d['key'] == selected['key'], 'rep': rep_tier(visits)})
    sel = next(n for n in nodes if n['key'] == selected['key'])
    transport = []
    for t in transport_for(sel, home):
        f = fare(sel, t, event, sel['visits'], home)
        transport.append({**t, 'fare': f, 'energy_cost': max(0, -(t['energy'] - event['energy'])),
                          'affordable': profile.game_wallet >= f})
    spots = [{**sp, 'wallet': _spot_pay(sp, event, sel['visits'])} for sp in sel['spots']]
    zones = []
    for z in ZONES:
        zn = [n for n in nodes if n['zone'] == z['key'] and n['key'] != 'home']
        zones.append({**z, 'stamped': sum(1 for n in zn if n['stamped']), 'total': len(zn),
                      'active': z['key'] == zone_key, 'home': z['key'] == home['zone'],
                      'distance': zone_distance(home['zone'], z['key'])})
    stampable = [n for n in nodes if n['key'] != 'home']
    return {'nodes': nodes, 'zone_nodes': [n for n in nodes if n['zone'] == zone_key], 'zones': zones,
            'zone': ZONE_BY_KEY[zone_key], 'selected': sel, 'here': here, 'transport': transport, 'spots': spots,
            'stamps': sum(1 for n in stampable if n['stamped']), 'total': len(stampable), 'home': home,
            'long_trip': effective(sel, home)['long']}


PASSPORT_TITLES = [(10, 'insider', 'Naija Insider'), (25, 'road', 'Road Warrior'), (45, 'legend', 'Naija Legend')]


def passport_titles(user):
    stamps = DistrictProgress.objects.filter(user=user, stamped=True).count()
    return [{'key': 'pp_' + k, 'name': name, 'need': need} for need, k, name in PASSPORT_TITLES if stamps >= need]


def _location_name(place):
    return place['name']


def travel(profile, user, place_key, mode, rank_index, event, home=None):
    """Move the student to a place. Returns (ok, story, wallet_delta)."""
    home = home or home_info('')
    d = home_place(home) if place_key == 'home' else DISTRICT_BY_KEY.get(place_key)
    t = TRANSPORT_BY_KEY.get(mode)
    if not d or not t:
        return False, 'Choose a place and a way to get there.', 0
    if t not in transport_for(d, home):
        return False, 'That ride does not go there.', 0
    eff = effective(d, home)
    if rank_index < eff['rank']:
        return False, f'{d["name"]} unlocks at operator rank {eff["rank"]}. Keep earning XP.', 0
    here_home = profile.game_location in ('Campus', home['campus'])
    if profile.game_location == d['name'] or (d['key'] == 'home' and here_home):
        return False, f'You are already in {d["name"]}.', 0
    p, _ = DistrictProgress.objects.get_or_create(user=user, district=d['key'])
    cost = fare(d, t, event, p.visits, home)
    energy_cost = max(0, -(t['energy'] - event['energy']))
    if profile.game_wallet < cost:
        return False, f'You need ₦{cost:,} game cash for that trip. Try a cheaper option.', 0
    if profile.energy < energy_cost:
        return False, 'You are too tired for that trip. Rest first or take a ride that costs less energy.', 0
    profile.game_wallet -= cost
    profile.energy = max(0, profile.energy - energy_cost)
    profile.wellbeing = max(0, min(100, profile.wellbeing + t['wellbeing']))
    profile.community = min(100, profile.community + 2)
    profile.game_location = d['name']
    p.visits += 1
    p.save(update_fields=['visits'])
    story = f'You took the {t["name"].lower()} to {d["name"]} for ₦{cost:,}.'
    if event['key'] in ('goslow', 'rain'):
        story += f' ({event["name"]} made it slow.)'
    return True, story, -cost


def do_spot(profile, user, spot_key, event, home=None):
    """Do something at the place you are in. Returns (ok, story, wallet_delta)."""
    home = home or home_info('')
    loc = profile.game_location
    d = home_place(home) if loc in ('Campus', home['campus']) else DISTRICT_BY_NAME.get(loc)
    if not d:
        return False, 'Travel somewhere first.', 0
    p, _ = DistrictProgress.objects.get_or_create(user=user, district=d['key'])
    if spot_key == 'landmark':
        lm = d.get('landmark')
        if not lm:
            return False, 'There is no landmark stamp at your home campus.', 0
        first = not p.stamped
        if profile.energy < 8:
            return False, 'You are too tired to explore. Rest first.', 0
        profile.energy -= 8
        profile.community = min(100, profile.community + (8 if first else 3))
        profile.wellbeing = min(100, profile.wellbeing + (10 if first else 4))
        if first:
            p.stamped = True
            p.visits += 1
            p.save(update_fields=['stamped', 'visits'])
            profile.game_wallet += LANDMARK_REWARD
            return True, f'Passport stamped: {lm["name"]}. {lm["fact"]} +₦{LANDMARK_REWARD:,}.', LANDMARK_REWARD
        return True, f'You revisited {lm["name"]}. It never gets old.', 0
    spot = next((s for s in d['spots'] if s['key'] == spot_key), None)
    if not spot:
        return False, 'That spot is not available here.', 0
    wallet = _spot_pay(spot, event, p.visits)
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

"""Gidan Kwano (FUT Minna) campus places for Naija Life.

Names come from public pages (schools, library, Senate Building, Bosso mini campus, Search FM) and from the
student's own list (KFFF Street, MM Castle, Comedy Supermarket, hostels). The effects are game design, not
real prices. Every action is validated on the server and is only open to a FUT Minna student on campus.
"""

HOME_CAMPUS = 'Gidan Kwano'


def _a(label, icon, cost, energy, hunger, community, wellbeing, wallet, effect, story):
    return {'label': label, 'icon': icon, 'cost': cost, 'energy': energy, 'hunger': hunger, 'community': community,
            'wellbeing': wellbeing, 'wallet': wallet, 'effect': effect, 'story': story}


_HOSTEL = dict(cost=0, energy=26, hunger=-5, community=3, wellbeing=8, wallet=0, effect='Free · restore energy and wellbeing')

ACTIONS = {
    'comedy_super': _a('Comedy Supermarket', '🛒', 2500, 0, 20, 0, 3, -2500, 'Spend ₦2,500 game cash · stock up and restore fullness', 'You did a quick shop at Comedy Supermarket and ate something filling.'),
    'kfff_street': _a('KFFF Street', '🍢', 1800, -3, 26, 8, 4, -1800, 'Spend ₦1,800 game cash · a filling bite and good company', 'You walked down KFFF Street, ate well and met a few familiar faces.'),
    'mm_castle': _a('MM Castle', '🏰', 3000, -6, -2, 18, 10, -3000, 'Spend ₦3,000 game cash · big boost to community and mood', 'You spent the evening at MM Castle with your people.'),
    'hostel_a': _a('Hostel A', '🛏️', 'x', 'x', 'x', 'x', 'x', 'x', '', 'You rested in Hostel A and reset.'),
    'hostel_b': _a('Hostel B', '🛏️', 'x', 'x', 'x', 'x', 'x', 'x', '', 'You rested in Hostel B and reset.'),
    'old_boys': _a('Old Boys Hostel', '🛏️', 'x', 'x', 'x', 'x', 'x', 'x', '', 'You rested at the Old Boys Hostel and reset.'),
    'new_boys': _a('New Boys Hostel', '🛏️', 'x', 'x', 'x', 'x', 'x', 'x', '', 'You rested at the New Boys Hostel and reset.'),
    'girls_hostel': _a('Girls Hostel', '🛏️', 'x', 'x', 'x', 'x', 'x', 'x', '', 'You rested at the Girls Hostel and reset.'),
    'seet': _a('SEET (Electrical Engineering)', '⚡', 0, -12, -7, 2, 3, 1200, 'Earn ₦1,200 game cash · build your campus routine', 'You sat through a SEET class and picked up the key points.'),
    'sict': _a('SICT (ICT School)', '💻', 0, -12, -7, 2, 3, 1200, 'Earn ₦1,200 game cash · build your campus routine', 'You spent a session at SICT and learned something new.'),
    'sports': _a('Sports Complex', '⚽', 0, -14, -10, 6, 10, 0, 'Free · big wellbeing boost, uses energy', 'You trained at the sports complex and felt great afterwards.'),
    'search_fm': _a('Search FM 92.3', '📻', 0, -8, -3, 10, 4, 1000, 'Earn ₦1,000 game cash · boost community', 'You did a volunteer slot at Search FM 92.3.'),
    'senate': _a('Senate Building', '🏛️', 0, -6, -3, 2, 0, 800, 'Earn ₦800 game cash · run a small admin errand', 'You ran a quick admin errand at the Senate Building.'),
    'bosso_hostel_1': _a('Bosso Hostel 1', '🛏️', 'x', 'x', 'x', 'x', 'x', 'x', '', 'You rested at Bosso Hostel 1 and reset.'),
    'bosso_hostel_2': _a('Bosso Hostel 2', '🛏️', 'x', 'x', 'x', 'x', 'x', 'x', '', 'You rested at Bosso Hostel 2 and reset.'),
    'auwal_lib': _a('Auwal Ibrahim Library (Bosso)', '📚', 0, -14, -8, 0, 5, 1800, 'Earn ₦1,800 game cash · improve wellbeing', 'A quiet session at the Bosso library moved your work forward.'),
    'bosso_campus': _a('Bosso Mini Campus', '🏫', 0, -10, -6, 3, 3, 1200, 'Earn ₦1,200 game cash · build your campus routine', 'You spent the day at the Bosso mini campus.'),
}
for _k in ('hostel_a', 'hostel_b', 'old_boys', 'new_boys', 'girls_hostel', 'bosso_hostel_1', 'bosso_hostel_2'):
    ACTIONS[_k].update(_HOSTEL)

# (action key, building name, icon) in the order they appear on the map
BUILDINGS = [(k, v['label'], v['icon']) for k, v in ACTIONS.items()]


def open_to(home, profile):
    """True when this student is a FUT Minna student standing on their home campus."""
    return home.get('campus') == HOME_CAMPUS and profile.game_location in ('Campus', HOME_CAMPUS)

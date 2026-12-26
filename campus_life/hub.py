"""The one home of Naija Life. Every game on StudyFlow lives at /campus-life/ behind four tabs:

    World     the 3D town
    Games     every mini-game, played in place (?tab=games&play=<id>)
    Rewards   rank, daily contracts, weekly goals, season, shop, medals and the board
    Passport  your student, your stats and the stamps you have collected

Older addresses (Game Zone, Break Room, HQ, Lagos Story) redirect here, so old links and bookmarks still work.
"""
from urllib.parse import urlencode

from django.shortcuts import redirect
from django.urls import reverse

TABS = [('world', '🌍', 'World'), ('games', '🎮', 'Games'), ('rewards', '🎁', 'Rewards'), ('passport', '🛂', 'Passport')]
TAB_KEYS = {t[0] for t in TABS}
CLASSICS = {'2048', 'memory', 'typer'}


def clean_tab(value):
    return value if value in TAB_KEYS else 'world'


def hub_url(tab='world', **params):
    query = ({'tab': tab} if tab != 'world' else {}) | {k: v for k, v in params.items() if v}
    return reverse('campus_life_home') + (f'?{urlencode(query)}' if query else '')


def to_hub(tab='world', **params):
    return redirect(hub_url(tab, **params))


def embedded(request):
    """Game pages render on their own only inside the hub's player."""
    return bool(request.GET.get('embed'))

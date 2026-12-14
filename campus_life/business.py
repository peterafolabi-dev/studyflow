"""Eko Life side businesses: buy, upgrade and collect fictional daily income."""
from django.utils import timezone

from .models import Business

MAX_LEVEL = 5
MAX_STORED_DAYS = 3
BUSINESSES = [
    {'key': 'charging', 'name': 'Phone charging spot', 'icon': '🔋', 'rank': 1, 'cost': 15000, 'income': 2000, 'blurb': 'Power-bank rentals for people stuck without light.'},
    {'key': 'suya', 'name': 'Suya stand', 'icon': '🍢', 'rank': 1, 'cost': 25000, 'income': 3500, 'blurb': 'Night-time queue, pepper and onions.'},
    {'key': 'print', 'name': 'Print and photocopy shop', 'icon': '🖨️', 'rank': 2, 'cost': 60000, 'income': 7000, 'blurb': 'Course handouts and project binding.'},
    {'key': 'logistics', 'name': 'Dispatch bike fleet', 'icon': '🏍️', 'rank': 3, 'cost': 140000, 'income': 15000, 'blurb': 'Deliveries across the mainland.'},
    {'key': 'studio', 'name': 'Content studio', 'icon': '🎬', 'rank': 4, 'cost': 260000, 'income': 28000, 'blurb': 'Brands pay for reels, shoots and edits.'},
]
BY_KEY = {b['key']: b for b in BUSINESSES}


def upgrade_cost(b, level):
    return int(b['cost'] * 0.6 * level)


def _pending(row, b, today):
    days = max(0, min(MAX_STORED_DAYS, (today - row.last_collected).days))
    return days * b['income'] * row.level


def view(user, profile, rank_index, today=None):
    today = today or timezone.localdate()
    rows = {r.key: r for r in Business.objects.filter(user=user)}
    cards, total = [], 0
    for b in BUSINESSES:
        r = rows.get(b['key'])
        pending = _pending(r, b, today) if r else 0
        total += pending
        cards.append({**b, 'owned': bool(r), 'level': r.level if r else 0, 'pending': pending,
                      'daily': b['income'] * (r.level if r else 1), 'locked': rank_index < b['rank'],
                      'maxed': bool(r and r.level >= MAX_LEVEL),
                      'upgrade_cost': upgrade_cost(b, r.level) if r and r.level < MAX_LEVEL else 0,
                      'can_afford': profile.game_wallet >= (upgrade_cost(b, r.level) if r else b['cost'])})
    return {'cards': cards, 'pending_total': total, 'owned': len(rows),
            'daily_total': sum(c['daily'] for c in cards if c['owned'])}


def buy(profile, key, rank_index):
    b = BY_KEY.get(key)
    if not b:
        return False, 'That business does not exist.'
    if rank_index < b['rank']:
        return False, 'Reach a higher operator rank to open this business.'
    if Business.objects.filter(user=profile.user, key=key).exists():
        return False, 'You already own that business.'
    if profile.game_wallet < b['cost']:
        return False, 'Not enough game cash yet.'
    Business.objects.create(user=profile.user, key=key)
    profile.game_wallet -= b['cost']
    profile.save(update_fields=['game_wallet'])
    return True, f'You opened a {b["name"].lower()}. Come back tomorrow to collect.'


def upgrade(profile, key):
    row = Business.objects.filter(user=profile.user, key=key).first()
    b = BY_KEY.get(key)
    if not row or not b:
        return False, 'Open that business first.'
    if row.level >= MAX_LEVEL:
        return False, 'Already at the top level.'
    cost = upgrade_cost(b, row.level)
    if profile.game_wallet < cost:
        return False, 'Not enough game cash for the upgrade.'
    # collect first so upgrading never inflates what was already earned
    today = timezone.localdate()
    paid = _pending(row, b, today)
    row.level += 1
    row.last_collected = today
    row.save(update_fields=['level', 'last_collected'])
    profile.game_wallet += paid - cost
    profile.save(update_fields=['game_wallet'])
    return True, f'{b["name"]} is now level {row.level}.'


def collect(profile, today=None):
    today = today or timezone.localdate()
    total = 0
    for row in Business.objects.filter(user=profile.user):
        b = BY_KEY.get(row.key)
        if not b:
            continue
        total += _pending(row, b, today)
        row.last_collected = today
        row.save(update_fields=['last_collected'])
    if total <= 0:
        return False, 'Nothing to collect yet. Earnings build up each day, for up to 3 days.'
    profile.game_wallet += total
    profile.save(update_fields=['game_wallet'])
    return True, f'You collected ₦{total:,} from your businesses.'

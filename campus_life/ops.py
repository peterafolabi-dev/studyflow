"""Campus Ops: rank, daily contracts, season pass and squad board. All driven by real StudyFlow activity."""
import re
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db.models import Sum
from django.utils import timezone

RANKS = [  # (min XP, name, glyph)
    (0, 'Recruit', '▫'), (200, 'Cadet', '▪'), (500, 'Scholar', '◆'), (1000, 'Specialist', '◈'),
    (2000, 'Veteran', '✦'), (3500, 'Elite', '✪'), (6000, 'Commander', '❖'), (10000, 'Legend', '♛'),
]

SEASON_XP_PER_TIER = 150
TIER_CASH = {3: 5000, 6: 10000, 9: 15000}
TIER_EPOCH = None  # tier rewards are one-time: stored with a fixed sentinel day
SEASON_TIERS = [
    ('Callsign unlocked', '🏷️'), ('Operator badge', '🎖️'), ('Cash drop ₦5,000', '💰'), ('Neon frame', '🟦'),
    ('Operator title: Night Owl', '🦉'), ('Cash drop ₦10,000', '💰'), ('Gold frame', '🟨'), ('Operator title: Top Scholar', '📚'),
    ('Cash drop ₦15,000', '💰'), ('Crimson frame', '🟥'), ('Operator title: Grand Strategist', '🧠'), ('Legend aura', '👑'),
]

CONTRACTS = [
    {'key': 'task', 'title': 'Close a file', 'brief': 'Complete 1 task in your planner.', 'icon': '✅', 'goal': 1, 'reward': 3000, 'link': 'task_list'},
    {'key': 'cards', 'title': 'Memory drill', 'brief': 'Review 5 flashcards.', 'icon': '🃏', 'goal': 5, 'reward': 3000, 'link': 'flashcards'},
    {'key': 'focus', 'title': 'Deep focus', 'brief': 'Study for 25 minutes.', 'icon': '⏱️', 'goal': 25, 'reward': 4000, 'link': 'study_room'},
    {'key': 'quiz', 'title': 'Field test', 'brief': 'Finish a CBT practice test.', 'icon': '🎯', 'goal': 1, 'reward': 4000, 'link': 'catalogue'},
]
SWEEP_BONUS = 10000


def total_xp(user):
    from planner.models import XPLog
    return XPLog.objects.filter(user=user).aggregate(t=Sum('points'))['t'] or 0


def rank_info(xp):
    idx = max(i for i, r in enumerate(RANKS) if xp >= r[0])
    cur = RANKS[idx]
    nxt = RANKS[idx + 1] if idx + 1 < len(RANKS) else None
    pct = 100 if not nxt else int((xp - cur[0]) * 100 / (nxt[0] - cur[0]))
    return {'name': cur[1], 'glyph': cur[2], 'index': idx + 1, 'xp': xp, 'next_name': nxt[1] if nxt else None,
            'xp_to_next': (nxt[0] - xp) if nxt else 0, 'pct': pct,
            'ladder': [{'name': r[1], 'glyph': r[2], 'reached': xp >= r[0], 'xp': r[0]} for r in RANKS]}


def season_info(xp, claimed=()):
    tier = min(len(SEASON_TIERS), xp // SEASON_XP_PER_TIER)
    into = xp % SEASON_XP_PER_TIER if tier < len(SEASON_TIERS) else SEASON_XP_PER_TIER
    return {
        'tier': tier, 'max': len(SEASON_TIERS), 'pct': int(into * 100 / SEASON_XP_PER_TIER),
        'to_next': 0 if tier >= len(SEASON_TIERS) else SEASON_XP_PER_TIER - into,
        'tiers': [{'n': i + 1, 'name': n, 'icon': ic, 'unlocked': tier >= i + 1, 'current': tier == i,
                   'cash': TIER_CASH.get(i + 1), 'claimed': f'tier_{i + 1}' in claimed}
                  for i, (n, ic) in enumerate(SEASON_TIERS)],
    }


def contract_progress(user, today=None):
    """Live progress for each daily contract, from what the student really did today."""
    from planner.models import StudySession, XPLog
    from resources.models import TestAttempt

    today = today or timezone.localdate()
    xp = XPLog.objects.filter(user=user, created_at__date=today)
    minutes = StudySession.objects.filter(user=user, date=today).aggregate(m=Sum('duration_minutes'))['m'] or 0
    values = {
        'task': xp.filter(reason='task_done').count(),
        'cards': xp.filter(reason='flashcard').count(),
        'focus': minutes,
        'quiz': TestAttempt.objects.filter(user=user, is_completed=True, completed_at__date=today).count(),
    }
    return values


def todays_contracts(user, today=None):
    from .models import ContractClaim

    today = today or timezone.localdate()
    values = contract_progress(user, today)
    claimed = set(ContractClaim.objects.filter(user=user, day=today).values_list('contract_key', flat=True))
    out = []
    for c in CONTRACTS:
        v = values[c['key']]
        out.append({**c, 'value': min(v, c['goal']), 'done': v >= c['goal'], 'claimed': c['key'] in claimed,
                    'pct': min(100, int(v * 100 / c['goal']))})
    sweep_claimed = 'sweep' in claimed
    all_claimed = all(c['claimed'] for c in out)
    return {'items': out, 'sweep_bonus': SWEEP_BONUS, 'sweep_ready': all_claimed and not sweep_claimed,
            'sweep_claimed': sweep_claimed, 'done_count': sum(c['done'] for c in out)}


def claim_contract(profile, key, today=None):
    """Returns (ok, message). Idempotent per day thanks to the unique constraint."""
    from django.db import IntegrityError, transaction
    from .models import ContractClaim

    today = today or timezone.localdate()
    if key == 'sweep':
        state = todays_contracts(profile.user, today)
        if not state['sweep_ready']:
            return False, 'Claim all four contracts first to unlock the clean-sweep bonus.'
        reward = SWEEP_BONUS
    else:
        contract = next((c for c in todays_contracts(profile.user, today)['items'] if c['key'] == key), None)
        if not contract:
            return False, 'Unknown contract.'
        if not contract['done']:
            return False, 'Finish the objective in StudyFlow first, then come back to claim it.'
        reward = contract['reward']
    try:
        with transaction.atomic():
            ContractClaim.objects.create(user=profile.user, contract_key=key, day=today, reward=reward)
    except IntegrityError:
        return False, 'You already claimed that one today.'
    profile.game_wallet += reward
    profile.save(update_fields=['game_wallet'])
    return True, f'Contract complete: +₦{reward:,} game cash.'


def clean_callsign(raw):
    value = re.sub(r'[^A-Za-z0-9_ ]', '', (raw or '')).strip()
    value = re.sub(r'\s+', ' ', value)[:20]
    return value if len(value) >= 3 else ''


def squad_board(user, limit=5):
    """Top students by XP this week (opted-out students are hidden), plus the viewer's own place."""
    from planner.models import StudyStreak, XPLog

    User = get_user_model()
    today = timezone.localdate()
    week_start = today - timedelta(days=today.weekday())
    hidden = set(StudyStreak.objects.filter(show_on_leaderboard=False).values_list('user_id', flat=True))
    rows = list(XPLog.objects.filter(created_at__date__gte=week_start).values('user_id')
                .annotate(v=Sum('points')).order_by('-v', 'user_id'))
    visible = [r for r in rows if r['user_id'] not in hidden or r['user_id'] == user.pk]
    names = dict(User.objects.filter(pk__in=[r['user_id'] for r in visible[:limit]] + [user.pk]).values_list('pk', 'username'))
    from .models import CampusProfile
    calls = dict(CampusProfile.objects.filter(user_id__in=names).exclude(callsign='').values_list('user_id', 'callsign'))
    board = [{'rank': i, 'name': calls.get(r['user_id']) or names.get(r['user_id'], '?'), 'xp': r['v'], 'me': r['user_id'] == user.pk}
             for i, r in enumerate(visible[:limit], start=1)]
    mine = next((i for i, r in enumerate(visible, start=1) if r['user_id'] == user.pk), None)
    return {'board': board, 'my_rank': mine, 'participants': len(visible)}


def claim_tier(profile, n):
    """One-time cash drop for season tiers 3, 6 and 9."""
    from datetime import date
    from django.db import IntegrityError, transaction
    from .models import ContractClaim

    cash = TIER_CASH.get(n)
    if not cash:
        return False, 'That tier has no cash drop.'
    if season_info(total_xp(profile.user))['tier'] < n:
        return False, 'Keep earning XP to unlock that tier.'
    try:
        with transaction.atomic():
            ContractClaim.objects.create(user=profile.user, contract_key=f'tier_{n}', day=date(2000, 1, 1), reward=cash)
    except IntegrityError:
        return False, 'You already collected that drop.'
    profile.game_wallet += cash
    profile.save(update_fields=['game_wallet'])
    return True, f'Season drop collected: +₦{cash:,} game cash.'


def claimed_tiers(user):
    from datetime import date
    from .models import ContractClaim
    return set(ContractClaim.objects.filter(user=user, day=date(2000, 1, 1)).values_list('contract_key', flat=True))


# ---- Weekly operations (bigger goals, reset every Monday) ----
WEEKLY = [
    {'key': 'w_days', 'title': 'Show up daily', 'brief': 'Be active on 5 different days this week.', 'icon': '📆', 'goal': 5, 'reward': 15000},
    {'key': 'w_tasks', 'title': 'Clear the board', 'brief': 'Complete 10 tasks this week.', 'icon': '🧹', 'goal': 10, 'reward': 20000},
    {'key': 'w_hours', 'title': 'Marathon', 'brief': 'Study 5 hours this week.', 'icon': '🏃', 'goal': 5, 'reward': 20000},
]


def week_start(today=None):
    today = today or timezone.localdate()
    return today - timedelta(days=today.weekday())


def weekly_operations(user, today=None):
    from accounts.models import DailyActivity
    from planner.models import StudySession, XPLog
    from .models import ContractClaim

    today = today or timezone.localdate()
    ws = week_start(today)
    minutes = StudySession.objects.filter(user=user, date__gte=ws).aggregate(m=Sum('duration_minutes'))['m'] or 0
    values = {
        'w_days': DailyActivity.objects.filter(user=user, date__gte=ws, date__lte=today).count(),
        'w_tasks': XPLog.objects.filter(user=user, reason='task_done', created_at__date__gte=ws).count(),
        'w_hours': round(minutes / 60, 1),
    }
    claimed = set(ContractClaim.objects.filter(user=user, day=ws).values_list('contract_key', flat=True))
    return [{**w, 'value': min(values[w['key']], w['goal']), 'done': values[w['key']] >= w['goal'],
             'claimed': w['key'] in claimed, 'pct': min(100, int(values[w['key']] * 100 / w['goal']))} for w in WEEKLY]


def claim_weekly(profile, key, today=None):
    from django.db import IntegrityError, transaction
    from .models import ContractClaim

    today = today or timezone.localdate()
    op = next((w for w in weekly_operations(profile.user, today) if w['key'] == key), None)
    if not op:
        return False, 'Unknown operation.'
    if not op['done']:
        return False, 'Finish the objective first, then claim it.'
    try:
        with transaction.atomic():
            ContractClaim.objects.create(user=profile.user, contract_key=key, day=week_start(today), reward=op['reward'])
    except IntegrityError:
        return False, 'You already claimed that one this week.'
    profile.game_wallet += op['reward']
    profile.save(update_fields=['game_wallet'])
    return True, f"Operation complete: +\u20a6{op['reward']:,} game cash."


# ---- Loadout shop: spend fictional game cash on cosmetic titles ----
SHOP = [
    {'key': 'title_rookie', 'name': 'Rookie of the Week', 'price': 8000, 'icon': '🌱'},
    {'key': 'title_scholar', 'name': 'The Scholar', 'price': 15000, 'icon': '📖'},
    {'key': 'title_nightowl', 'name': 'Night Owl', 'price': 20000, 'icon': '🦉'},
    {'key': 'title_grind', 'name': 'Grindset', 'price': 30000, 'icon': '⚙️'},
    {'key': 'title_ghost', 'name': 'Exam Ghost', 'price': 45000, 'icon': '👻'},
    {'key': 'title_legend', 'name': 'Campus Legend', 'price': 80000, 'icon': '👑'},
]
SHOP_DAY = None


def owned_items(user):
    from datetime import date
    from .models import ContractClaim
    return set(ContractClaim.objects.filter(user=user, day=date(2001, 1, 1)).values_list('contract_key', flat=True))


def shop_view(profile):
    owned = owned_items(profile.user)
    return [{**i, 'owned': i['key'] in owned, 'equipped': profile.equipped_title == i['name'],
             'affordable': profile.game_wallet >= i['price']} for i in SHOP]


def buy_item(profile, key):
    from datetime import date
    from django.db import IntegrityError, transaction
    from .models import ContractClaim

    item = next((i for i in SHOP if i['key'] == key), None)
    if not item:
        return False, 'That item does not exist.'
    if key in owned_items(profile.user):
        return False, 'You already own that.'
    if profile.game_wallet < item['price']:
        return False, 'Not enough game cash yet. Finish contracts to earn more.'
    try:
        with transaction.atomic():
            ContractClaim.objects.create(user=profile.user, contract_key=key, day=date(2001, 1, 1), reward=0)
    except IntegrityError:
        return False, 'You already own that.'
    profile.game_wallet -= item['price']
    profile.equipped_title = item['name']
    profile.save(update_fields=['game_wallet', 'equipped_title'])
    return True, f"Bought and equipped: {item['name']}."


def equip_item(profile, key):
    from . import lagos
    if key in ('lagos_insider', 'lagos_legend'):
        name = 'Lagos Insider' if key == 'lagos_insider' else 'Eko Legend'
        if name not in lagos.passport_titles(profile.user):
            return False, 'Collect more passport stamps to unlock that title.'
        profile.equipped_title = name
        profile.save(update_fields=['equipped_title'])
        return True, f'Equipped: {name}.'
    item = next((i for i in SHOP if i['key'] == key), None)
    if not item or key not in owned_items(profile.user):
        return False, 'You do not own that title.'
    profile.equipped_title = item['name']
    profile.save(update_fields=['equipped_title'])
    return True, f"Equipped: {item['name']}."


# ---- Calling cards (medals) computed live from real stats ----
def _stats(user):
    from planner.models import StudySession, StudyStreak, XPLog
    from community.models import ChatMessage, Post
    from resources.models import Loan, TestAttempt

    xp = XPLog.objects.filter(user=user)
    minutes = StudySession.objects.filter(user=user).aggregate(m=Sum('duration_minutes'))['m'] or 0
    streak = StudyStreak.objects.filter(user=user).first()
    return {
        'tasks': xp.filter(reason='task_done').count(),
        'cards': xp.filter(reason='flashcard').count(),
        'hours': minutes / 60,
        'sessions': StudySession.objects.filter(user=user).count(),
        'streak': getattr(streak, 'longest_streak', 0) or 0,
        'tests': TestAttempt.objects.filter(user=user, is_completed=True).count(),
        'loans': Loan.objects.filter(user=user).count(),
        'posts': Post.objects.filter(user=user).count(),
        'chat': ChatMessage.objects.filter(user=user, is_deleted=False).count(),
        'games': xp.filter(reason__in=['game', 'game_bonus']).count(),
    }


MEDAL_DEFS = [  # (stat, icon, name, [(bronze, silver, gold) thresholds])
    ('tasks', '✅', 'Closer', (1, 25, 100)),
    ('cards', '🃏', 'Memory Palace', (10, 100, 500)),
    ('hours', '⏱️', 'Deep Work', (1, 20, 100)),
    ('sessions', '🍅', 'Session Veteran', (3, 30, 150)),
    ('streak', '🔥', 'Streak Keeper', (3, 14, 60)),
    ('tests', '🎯', 'CBT Sharpshooter', (1, 10, 50)),
    ('loans', '📖', 'Library Regular', (1, 3, 10)),
    ('chat', '💬', 'Campus Voice', (5, 50, 300)),
    ('posts', '🗣️', 'Forum Contributor', (1, 10, 50)),
    ('games', '🎮', 'Game Zone Regular', (3, 30, 150)),
]
TIER_NAMES = ['Locked', 'Bronze', 'Silver', 'Gold']


def medals(user):
    stats = _stats(user)
    out = []
    for stat, icon, name, thresholds in MEDAL_DEFS:
        val = stats.get(stat, 0)
        level = sum(val >= t for t in thresholds)
        nxt = thresholds[level] if level < 3 else None
        out.append({'icon': icon, 'name': name, 'level': level, 'tier': TIER_NAMES[level],
                    'value': round(val, 1) if isinstance(val, float) else val, 'next': nxt,
                    'pct': 100 if nxt is None else int(min(val, nxt) * 100 / nxt)})
    return {'cards': out, 'earned': sum(m['level'] for m in out), 'max': 3 * len(out)}


# ---- Streak shield: game cash -> real streak protection ----
SHIELD_PRICE = 25000
MAX_SHIELDS = 3


def shield_state(user):
    from planner.models import StudyStreak
    streak = StudyStreak.objects.filter(user=user).first()
    return {'count': getattr(streak, 'shields', 0), 'price': SHIELD_PRICE, 'max': MAX_SHIELDS,
            'streak': getattr(streak, 'current_streak', 0)}


def buy_shield(profile):
    from planner.models import StudyStreak
    streak, _ = StudyStreak.objects.get_or_create(user=profile.user)
    if streak.shields >= MAX_SHIELDS:
        return False, f'You already hold the maximum of {MAX_SHIELDS} shields.'
    if profile.game_wallet < SHIELD_PRICE:
        return False, 'Not enough game cash yet. Finish contracts to earn more.'
    profile.game_wallet -= SHIELD_PRICE
    profile.save(update_fields=['game_wallet'])
    streak.shields += 1
    streak.save(update_fields=['shields'])
    return True, 'Streak shield equipped. It forgives one missed study day.'

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.db.models import Sum
from django.shortcuts import redirect, render
from django.utils import timezone

from accounts.models import Profile
from planner.models import StudySession
from resources.models import Loan

from .models import CampusGameLog, CampusProfile, SavingsGoal
from .services import credit_balance
from . import ops, naija, business

MOVES_PER_DAY = 5


GAME_ACTIONS = {
    'lecture': {'label': 'Make it to class', 'icon': '🎓', 'cost': 0, 'energy': -12, 'hunger': -7, 'community': 2, 'wellbeing': 3, 'wallet': 1500, 'effect': 'Earn ₦1,500 game cash · build your campus routine', 'story': 'You made it to class and caught the important bits.'},
    'library': {'label': 'Lock in at the library', 'icon': '📚', 'cost': 0, 'energy': -16, 'hunger': -8, 'community': 0, 'wellbeing': 5, 'wallet': 2000, 'effect': 'Earn ₦2,000 game cash · improve wellbeing', 'story': 'A focused library session moved your semester forward.'},
    'hustle': {'label': 'Side hustle in the city', 'icon': '💼', 'cost': 0, 'energy': -20, 'hunger': -12, 'community': 2, 'wellbeing': -3, 'wallet': 7000, 'effect': 'Earn ₦7,000 game cash · uses more energy', 'story': 'You finished a small student gig and earned game cash.'},
    'food': {'label': 'Mama put plate (jollof and plantain)', 'icon': '🍛', 'cost': 1500, 'energy': 5, 'hunger': 30, 'community': 0, 'wellbeing': 5, 'wallet': -1500, 'effect': 'Spend ₦1,500 game cash · restore fullness', 'story': 'You stopped for a filling campus meal.'},
    'linkup': {'label': 'Link up with your people', 'icon': '🫶', 'cost': 1000, 'energy': -8, 'hunger': -3, 'community': 22, 'wellbeing': 12, 'wallet': -1000, 'effect': 'Spend ₦1,000 game cash · boost community', 'story': 'A good link-up boosted your community and mood.'},
    'rest': {'label': 'Take a proper breather', 'icon': '🛏️', 'cost': 0, 'energy': 28, 'hunger': -5, 'community': 0, 'wellbeing': 8, 'wallet': 0, 'effect': 'Free · restore energy and wellbeing', 'story': 'You took time to rest and reset.'},
}

MISSIONS = [
    {'title': 'Book smart', 'description': 'Lock in for one library session.', 'action': 'library'},
    {'title': 'Touch base', 'description': 'Make time for your campus community.', 'action': 'linkup'},
    {'title': 'Student hustle', 'description': 'Complete one small student gig.', 'action': 'hustle'},
    {'title': 'Show up', 'description': 'Make it to one class today.', 'action': 'lecture'},
]

GIST_EVENTS = [
    {
        'title': 'The campus chat is getting spicy',
        'scene': 'The campus chat is filling up with mixed-up details about tomorrow’s lecture. A course mate asks what to do before everyone makes plans around it.',
        'choices': [
            {'key': 'check_notice', 'label': 'Check the notice board, then share the facts', 'effect': 'Build trust with your course mates', 'story': 'You checked the official notice before replying. The right details reached the group, and people appreciated the calm check.', 'community': 8, 'wellbeing': 4},
            {'key': 'ask_rep', 'label': 'Ask the class rep to confirm it', 'effect': 'Get a reliable answer together', 'story': 'You asked the class rep to confirm the details. A few people joined in, and the chat got useful again.', 'community': 5, 'wellbeing': 6},
        ],
    },
    {
        'title': 'A new face in your lecture row',
        'scene': 'Someone sits nearby, looking a little lost while people compare notes from last week. There’s a friendly opening to make campus feel smaller.',
        'choices': [
            {'key': 'share_notes', 'label': 'Offer to compare notes after class', 'effect': 'Make a study connection', 'story': 'You offered to compare notes after class. You both caught a detail you had missed, and a new study connection started.', 'community': 9, 'wellbeing': 5},
            {'key': 'say_hello', 'label': 'Say hello and point them to the campus chat', 'effect': 'A small welcome goes a long way', 'story': 'You introduced yourself and pointed them to the campus chat. They felt more settled, and you put a face to another name.', 'community': 6, 'wellbeing': 7},
        ],
    },
    {
        'title': 'Your roommate has had a long day',
        'scene': 'Your roommate gets back from class looking worn out. You have a little time to make the evening feel easier for both of you.',
        'choices': [
            {'key': 'listen_roommate', 'label': 'Put the phone down and listen', 'effect': 'Strengthen your campus community', 'story': 'You gave your roommate space to talk and listened without rushing to fix everything. The evening felt lighter.', 'community': 8, 'wellbeing': 8},
            {'key': 'offer_break', 'label': 'Suggest a short break together', 'effect': 'Share a low-pressure reset', 'story': 'You suggested a short breather together. A simple change of scene helped you both reset before the next task.', 'community': 6, 'wellbeing': 9},
        ],
    },
    {
        'title': 'The danfo conductor is not smiling',
        'scene': 'A conductor and a passenger are arguing about change, and the whole bus is watching. You are two seats away with a ₦200 note in your hand.',
        'choices': [
            {'key': 'sort_change', 'label': 'Calmly help them sort the change', 'effect': 'Be the calm one on the bus', 'story': 'You offered to help count the change. The argument cooled and the bus laughed together.', 'community': 7, 'wellbeing': 5},
            {'key': 'pay_move', 'label': 'Pay your fare and keep the peace', 'effect': 'Protect your energy', 'story': 'You paid exact change, kept your head down and got to class in a good mood.', 'community': 3, 'wellbeing': 8},
        ],
    },
    {
        'title': 'NEPA took light before your deadline',
        'scene': 'The room goes dark with your assignment half done and your laptop at 9%. Generators start humming across the street.',
        'choices': [
            {'key': 'power_bank', 'label': 'Use your power bank and finish the key part', 'effect': 'Stay calm and prepared', 'story': 'The power bank saved you. You finished the key section and saved your work twice.', 'community': 3, 'wellbeing': 7},
            {'key': 'study_friend', 'label': 'Go study with a friend who has a generator', 'effect': 'Turn a bad night into a good one', 'story': 'You carried your notes to a friend’s room and studied together under one bright bulb.', 'community': 9, 'wellbeing': 4},
        ],
    },
    {
        'title': 'An owambe invite lands in your DMs',
        'scene': 'A course mate invites you to a weekend owambe. There is jollof, loud music and a lot of aso ebi, but you also have a test on Monday.',
        'choices': [
            {'key': 'go_hour', 'label': 'Go for one hour, then head back to study', 'effect': 'Balance fun and focus', 'story': 'You greeted everyone, ate good jollof and left early. Monday felt manageable.', 'community': 9, 'wellbeing': 6},
            {'key': 'send_love', 'label': 'Send love and stay in to prepare', 'effect': 'Protect your study time', 'story': 'You sent warm wishes and used the evening well. You still got a plate sent over.', 'community': 3, 'wellbeing': 8},
        ],
    },
    {
        'title': 'Flood on the road to class',
        'scene': 'Heavy rain has turned your usual road into a river. Course mates are stuck on both sides of the water.',
        'choices': [
            {'key': 'wait_group', 'label': 'Wait it out with course mates and revise', 'effect': 'Make a rainy-day study group', 'story': 'You sheltered under a shop awning and quizzed each other until the water went down.', 'community': 8, 'wellbeing': 4},
            {'key': 'long_route', 'label': 'Take the long dry route', 'effect': 'Choose safe over fast', 'story': 'You took the longer dry route, arrived a bit late and stayed safe.', 'community': 3, 'wellbeing': 7},
        ],
    },
]


# What the chat looks like for each story, and which real chat room it happens in.
GIST_SCENES = {
    'The campus chat is getting spicy': ('campus', [('Tola', 'Lecture is moved to 8am tomorrow, abeg confirm'), ('Emeka', 'No o, I heard it is 2pm at the new hall'), ('Zainab', 'Can someone check the notice board?')]),
    'A new face in your lecture row': ('campus', [('Ada', 'Anyone has last week’s slides?'), ('New student', 'Hi, I am new here. Where is the lab?'), ('Bayo', 'Follow me after class')]),
    'Your roommate has had a long day': ('campus', [('Roommate', 'This semester is draining me'), ('Funmi', 'Same here, honestly'), ('Ibrahim', 'Shall we take a break tonight?')]),
    'The danfo conductor is not smiling': ('global', [('Chinedu', 'Conductor and a passenger are fighting over ₦50 change'), ('Sade', 'This Lagos go-slow is testing me'), ('Musa', 'Pay and move, we all have class')]),
    'NEPA took light before your deadline': ('global', [('Kemi', 'Light don go again, my laptop is at 9%'), ('Tunde', 'I have a generator, come over'), ('Halima', 'Deadline is midnight o')]),
    'An owambe invite lands in your DMs': ('global', [('Ngozi', 'Owambe this Saturday! Aso ebi is ready'), ('Dayo', 'Test is Monday sha'), ('Ngozi', 'Come for one hour, jollof is waiting')]),
    'Flood on the road to class': ('global', [('Femi', 'The road is a river o'), ('Amaka', 'Class starts in 20 minutes'), ('Yusuf', 'Let us wait under the shop and revise')]),
}
for _e in GIST_EVENTS:
    _e['room'], _e['bubbles'] = GIST_SCENES.get(_e['title'], ('campus', []))


def _today_actions(profile):
    """Everyday moves with the reason one is blocked, so the cards can explain themselves."""
    cards = []
    for key, a in GAME_ACTIONS.items():
        reason = ''
        if profile.energy < max(0, -a['energy']):
            reason = 'Too tired. Rest first.'
        elif profile.game_wallet < a['cost']:
            reason = f"Need ₦{a['cost']:,}."
        cards.append({**a, 'key': key, 'blocked': reason,
                      'is_mission': False})
    return cards


@login_required
def home(request):
    profile, _ = CampusProfile.objects.get_or_create(user=request.user)
    today = timezone.localdate()
    if profile.last_game_date != today:
        if profile.last_game_date:
            profile.game_day += max(1, (today - profile.last_game_date).days)
        profile.actions_today = 0
        profile.last_game_date = today
        profile.save(update_fields=['game_day', 'actions_today', 'last_game_date'])

    account_profile = Profile.objects.filter(user=request.user).first()
    university = getattr(account_profile, 'university', 'FUT Minna')
    xp_total = ops.total_xp(request.user)
    rank = ops.rank_info(xp_total)
    event = naija.city_today(today)
    home = naija.home_info(university)

    if request.method == 'POST' and request.POST.get('action') in ('claim_contract', 'claim_tier', 'save_callsign', 'claim_weekly', 'buy_item', 'equip_item', 'buy_shield', 'buy_business', 'upgrade_business', 'collect_business'):
        act = request.POST['action']
        if act == 'claim_contract':
            ok, msg = ops.claim_contract(profile, request.POST.get('contract', ''))
        elif act == 'claim_weekly':
            ok, msg = ops.claim_weekly(profile, request.POST.get('operation', ''))
        elif act == 'buy_business':
            ok, msg = business.buy(profile, request.POST.get('business', ''), rank['index'])
        elif act == 'upgrade_business':
            ok, msg = business.upgrade(profile, request.POST.get('business', ''))
        elif act == 'collect_business':
            ok, msg = business.collect(profile)
        elif act == 'buy_shield':
            ok, msg = ops.buy_shield(profile)
        elif act == 'buy_item':
            ok, msg = ops.buy_item(profile, request.POST.get('item', ''))
        elif act == 'equip_item':
            ok, msg = ops.equip_item(profile, request.POST.get('item', ''))
        elif act == 'claim_tier':
            try:
                ok, msg = ops.claim_tier(profile, int(request.POST.get('tier', '0')))
            except ValueError:
                ok, msg = False, 'Unknown tier.'
        else:
            name = ops.clean_callsign(request.POST.get('callsign', ''))
            ok = bool(name)
            if ok:
                profile.callsign = name
                profile.save(update_fields=['callsign'])
                msg = f'Callsign set: {name}.'
            else:
                msg = 'Callsign needs 3 to 20 letters, numbers or spaces.'
        (messages.success if ok else messages.error)(request, msg)
        return redirect('campus_life_home')

    mission = MISSIONS[(profile.game_day - 1) % len(MISSIONS)]
    gist_event = GIST_EVENTS[(profile.game_day - 1) % len(GIST_EVENTS)]
    game_log = CampusGameLog.objects.filter(user=request.user)[:5]
    if request.method == 'POST' and request.POST.get('action') == 'play_game':
        if profile.actions_today >= MOVES_PER_DAY:
            messages.info(request, 'That is all your moves for today. Your next campus day opens tomorrow; nothing decays while you are away.')
            return redirect('campus_life_home')

        game_action = request.POST.get('game_action', '')
        if game_action == 'gist':
            choice_key = request.POST.get('gist_choice', '')
            choice = next((item for item in gist_event['choices'] if item['key'] == choice_key), None)
            if not choice:
                messages.error(request, 'Choose one of today’s campus story options.')
                return redirect('campus_life_home')
            profile.community = min(100, profile.community + choice['community'])
            profile.wellbeing = min(100, profile.wellbeing + choice['wellbeing'])
            story = choice['story']
            wallet_delta = 0
            code = 'gist_' + choice['key']
        elif game_action in ('travel', 'local'):
            if game_action == 'travel':
                ok, story, wallet_delta = naija.travel(profile, request.user, request.POST.get('place', ''), request.POST.get('mode', ''), rank['index'], event, home)
                code = 'travel'
            else:
                ok, story, wallet_delta = naija.do_spot(profile, request.user, request.POST.get('spot', ''), event, home)
                code = 'local'
            if not ok:
                messages.error(request, story)
                return redirect('campus_life_home')
        else:
            action_data = GAME_ACTIONS.get(game_action)
            if not action_data:
                messages.error(request, 'Choose one of the available campus activities.')
                return redirect('campus_life_home')
            if profile.energy < max(0, -action_data['energy']):
                messages.error(request, 'You are low on energy. Rest first, then take on another activity.')
                return redirect('campus_life_home')
            if profile.game_wallet < action_data['cost']:
                messages.error(request, 'Not enough game cash for that activity. Try class, library, a gig, or a rest.')
                return redirect('campus_life_home')
            profile.game_wallet += action_data['wallet']
            profile.energy = max(0, min(100, profile.energy + action_data['energy']))
            profile.hunger = max(0, min(100, profile.hunger + action_data['hunger']))
            profile.community = max(0, min(100, profile.community + action_data['community']))
            profile.wellbeing = max(0, min(100, profile.wellbeing + action_data['wellbeing']))
            story = action_data['story']
            wallet_delta = action_data['wallet']
            code = game_action
            if game_action == mission['action'] and profile.mission_claim_day != profile.game_day:
                profile.game_wallet += 3000
                wallet_delta += 3000
                profile.mission_claim_day = profile.game_day
                story += ' Daily mission complete: +₦3,000 game cash.'

        profile.actions_today += 1
        profile.save(update_fields=[
            'game_wallet', 'game_location', 'energy', 'hunger', 'community',
            'wellbeing', 'actions_today', 'mission_claim_day',
        ])
        CampusGameLog.objects.create(
            user=request.user, action_code=code, message=story,
            wallet_delta=wallet_delta, game_day=profile.game_day,
        )
        messages.success(request, story)
        return redirect('campus_life_home')

    credits = credit_balance(request.user)
    hours = StudySession.objects.filter(user=request.user).aggregate(
        total=Sum('duration_minutes')
    )['total'] or 0
    hours = hours / 60
    title = 'Fresher'
    if hours >= 100:
        title = 'Final Year Finisher'
    elif hours >= 50:
        title = "Dean's List Contender"
    elif hours >= 10:
        title = 'Sophomore Hustler'
    career_levels = ['Fresher', 'Sophomore Hustler', "Dean's List Contender", 'Final Year Finisher']
    if career_levels.index(title) > career_levels.index(profile.career_title):
        profile.career_title = title
        profile.career_celebration_pending = True
        profile.save(update_fields=['career_title', 'career_celebration_pending'])
    title = profile.career_title
    show_career_celebration = profile.career_celebration_pending
    if show_career_celebration:
        profile.career_celebration_pending = False
        profile.save(update_fields=['career_celebration_pending'])

    furniture = [
        {'name': 'Study desk', 'icon': '🪑', 'threshold': 0},
        {'name': 'Lecture notes', 'icon': '📚', 'threshold': 5},
        {'name': 'Wall poster', 'icon': '🖼️', 'threshold': 15},
        {'name': 'Reading lamp', 'icon': '💡', 'threshold': 30},
    ]
    landmarks = [{
        'name': 'IBB Library regular',
        'earned': Loan.objects.filter(user=request.user).count() >= 3,
        'description': 'Borrow from the IBB Library three times.',
    }]
    goal = SavingsGoal.objects.filter(user=request.user).first()
    if request.method == 'POST':
        action = request.POST.get('action')
        if action == 'save_avatar':
            values = {
                'skin_tone': request.POST.get('skin_tone', ''),
                'hairstyle': request.POST.get('hairstyle', ''),
                'outfit_color': request.POST.get('outfit_color', ''),
                'accessory': request.POST.get('accessory', ''),
            }
            allowed = {
                'skin_tone': dict(CampusProfile.SKIN_CHOICES),
                'hairstyle': {'crop': 0, 'coils': 10, 'locs': 25},
                'outfit_color': {'#2f855a': 0, '#2563eb': 10, '#c2410c': 25},
                'accessory': {'none': 0, 'book': 5, 'glasses': 20},
            }
            valid = all(value in allowed[field] for field, value in values.items())
            valid = valid and all(
                isinstance(allowed[field][value], str) or credits >= allowed[field][value]
                for field, value in values.items()
            )
            if valid:
                for field, value in values.items():
                    setattr(profile, field, value)
                profile.save(update_fields=list(values))
                messages.success(request, 'Campus avatar saved. No Credits were deducted.')
            else:
                messages.error(request, 'Some avatar styles are still locked at your current lifetime Credits.')
            return redirect('campus_life_home')
        if action == 'save_goal':
            title_value = request.POST.get('title', '').strip()[:80]
            try:
                target = int(request.POST.get('target_credits', '0'))
            except ValueError:
                target = 0
            if title_value and target > 0:
                SavingsGoal.objects.update_or_create(
                    user=request.user,
                    defaults={'title': title_value, 'target_credits': target},
                )
                messages.success(request, 'Your playful study goal was saved.')
            else:
                messages.error(request, 'Enter a goal name and a positive Credits target.')
            return redirect('campus_life_home')

    return render(request, 'campus_life/home.html', {
        'rank': rank,
        'event': event,
        'biz': business.view(request.user, profile, rank['index'], today),
        'city': naija.city_view(request.user, profile, rank['index'], event, request.GET.get('d'), request.GET.get('z'), home),
        'passport_titles': naija.passport_titles(request.user),
        'season': ops.season_info(xp_total, ops.claimed_tiers(request.user)),
        'contracts': ops.todays_contracts(request.user),
        'weekly_ops': ops.weekly_operations(request.user),
        'medals': ops.medals(request.user),
        'shop': ops.shop_view(profile),
        'shield': ops.shield_state(request.user),
        'squad': ops.squad_board(request.user),
        'profile': profile,
        'credits': credits,
        'career_title': title,
        'show_career_celebration': show_career_celebration,
        'study_hours': round(hours, 1),
        'furniture': [item for item in furniture if credits >= item['threshold']],
        'goal': goal,
        'goal_progress': min(100, int(credits * 100 / goal.target_credits)) if goal else 0,
        'goal_credits': min(credits, goal.target_credits) if goal else 0,
        'landmarks': landmarks,
        'skin_choices': CampusProfile.SKIN_CHOICES,
        'hair_choices': CampusProfile.HAIR_CHOICES,
        'outfit_choices': CampusProfile.OUTFIT_CHOICES,
        'accessory_choices': CampusProfile.ACCESSORY_CHOICES,
        'game_profile': profile,
        'game_actions': GAME_ACTIONS,
        'today_actions': _today_actions(profile),
        'game_log': game_log,
        'mission': mission,
        'gist_event': gist_event,
        'mission_complete': profile.mission_claim_day == profile.game_day,
        'moves_left': max(0, MOVES_PER_DAY - profile.actions_today),
        'moves_total': MOVES_PER_DAY,
        'game_university': university,
    })

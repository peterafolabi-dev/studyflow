"""Study squads: join with a code, share a weekly hours goal, see each other's week."""
import secrets
from datetime import timedelta

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.db.models import Sum
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.http import require_POST

from planner.models import StudySession, XPLog

from .models import Squad, SquadMember

MAX_MEMBERS = 12
MAX_SQUADS_PER_USER = 3
ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'


def new_code():
    for _ in range(20):
        code = ''.join(secrets.choice(ALPHABET) for _ in range(6))
        if not Squad.objects.filter(code=code).exists():
            return code
    raise RuntimeError('could not allocate a squad code')


def squad_stats(squad, today=None):
    today = today or timezone.localdate()
    week_start = today - timedelta(days=today.weekday())
    members = list(squad.members.select_related('user'))
    ids = [m.user_id for m in members]
    minutes = dict(StudySession.objects.filter(user_id__in=ids, date__gte=week_start)
                   .values('user_id').annotate(m=Sum('duration_minutes')).values_list('user_id', 'm'))
    xp = dict(XPLog.objects.filter(user_id__in=ids, created_at__date__gte=week_start)
              .values('user_id').annotate(x=Sum('points')).values_list('user_id', 'x'))
    rows = [{'username': m.user.username, 'me_id': m.user_id, 'hours': round((minutes.get(m.user_id, 0) or 0) / 60, 1),
             'xp': xp.get(m.user_id, 0) or 0, 'owner': m.user_id == squad.owner_id} for m in members]
    rows.sort(key=lambda r: (-r['hours'], -r['xp'], r['username']))
    total = round(sum(r['hours'] for r in rows), 1)
    goal = squad.weekly_goal_hours
    top = max([r['hours'] for r in rows] + [0.1])
    for r in rows:
        r['pct'] = int(r['hours'] * 100 / top)
    return {'rows': rows, 'total_hours': total, 'goal': goal, 'goal_pct': min(100, int(total * 100 / goal)) if goal else 0,
            'count': len(rows)}


@login_required
def squad_home(request):
    mine = [m.squad for m in SquadMember.objects.filter(user=request.user).select_related('squad')]
    cards = [{'squad': s, **squad_stats(s)} for s in mine]
    return render(request, 'community/squads.html', {'cards': cards, 'can_create': len(mine) < MAX_SQUADS_PER_USER})


@login_required
@require_POST
def squad_create(request):
    if SquadMember.objects.filter(user=request.user).count() >= MAX_SQUADS_PER_USER:
        messages.error(request, f'You can be in up to {MAX_SQUADS_PER_USER} squads.')
        return redirect('squad_home')
    name = ' '.join(request.POST.get('name', '').split())[:40]
    if len(name) < 3:
        messages.error(request, 'Give your squad a name (at least 3 characters).')
        return redirect('squad_home')
    try:
        goal = min(200, max(1, int(request.POST.get('goal', '20'))))
    except ValueError:
        goal = 20
    squad = Squad.objects.create(name=name, code=new_code(), owner=request.user, weekly_goal_hours=goal)
    SquadMember.objects.create(squad=squad, user=request.user)
    messages.success(request, f'Squad created. Share the code {squad.code} with your friends.')
    return redirect('squad_home')


@login_required
@require_POST
def squad_join(request):
    code = request.POST.get('code', '').strip().upper()
    squad = Squad.objects.filter(code=code).first()
    if not squad:
        messages.error(request, 'No squad has that code. Check it with your friend.')
    elif SquadMember.objects.filter(squad=squad, user=request.user).exists():
        messages.info(request, 'You are already in that squad.')
    elif SquadMember.objects.filter(user=request.user).count() >= MAX_SQUADS_PER_USER:
        messages.error(request, f'You can be in up to {MAX_SQUADS_PER_USER} squads.')
    elif squad.members.count() >= MAX_MEMBERS:
        messages.error(request, 'That squad is full.')
    else:
        SquadMember.objects.create(squad=squad, user=request.user)
        messages.success(request, f'Welcome to {squad.name}!')
    return redirect('squad_home')


@login_required
@require_POST
def squad_leave(request, pk):
    squad = get_object_or_404(Squad, pk=pk, members__user=request.user)
    SquadMember.objects.filter(squad=squad, user=request.user).delete()
    if not squad.members.exists():
        squad.delete()
    elif squad.owner_id == request.user.pk:
        squad.owner = squad.members.order_by('joined_at').first().user
        squad.save(update_fields=['owner'])
    messages.success(request, 'You left the squad.')
    return redirect('squad_home')

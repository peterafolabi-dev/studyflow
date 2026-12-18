"""One place that locks a player's CampusProfile row, shared by the HQ page and the game API."""
from django.db import transaction
from django.utils import timezone

from .models import CampusProfile


def locked_profile(user):
    """Return the player's profile with its row locked until the surrounding transaction ends.

    The day rollover happens under the same lock, so two requests arriving at midnight cannot both
    advance the game day. Called inside a transaction (the game API and every HQ POST do this), the lock
    covers the whole action: the move check, wallet changes and log writes.
    """
    CampusProfile.objects.get_or_create(user=user)
    with transaction.atomic():
        profile = CampusProfile.objects.select_for_update().get(user=user)
        today = timezone.localdate()
        if profile.last_game_date != today:
            if profile.last_game_date:
                profile.game_day += max(1, (today - profile.last_game_date).days)
            profile.actions_today = 0
            profile.last_game_date = today
            profile.save(update_fields=['game_day', 'actions_today', 'last_game_date'])
        return profile

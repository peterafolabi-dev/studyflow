from django.conf import settings
from django.db import models
from django.utils import timezone


class CreditEvent(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='campus_credit_events')
    source_key = models.CharField(max_length=100)
    reason = models.CharField(max_length=40)
    credits = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(fields=['user', 'source_key'], name='unique_user_credit_source'),
        ]


class CampusProfile(models.Model):
    SKIN_CHOICES = [('#8d5524', 'Deep'), ('#c68642', 'Warm'), ('#e0ac69', 'Golden'), ('#f1c27d', 'Light')]
    HAIR_CHOICES = [('crop', 'Short crop'), ('coils', 'Coils'), ('locs', 'Locs')]
    OUTFIT_CHOICES = [('#2f855a', 'Green'), ('#2563eb', 'Blue'), ('#c2410c', 'Terracotta')]
    ACCESSORY_CHOICES = [('none', 'None'), ('book', 'Book'), ('glasses', 'Glasses')]

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='campus_life_profile')
    skin_tone = models.CharField(max_length=12, choices=SKIN_CHOICES, default='#c68642')
    hairstyle = models.CharField(max_length=12, choices=HAIR_CHOICES, default='crop')
    outfit_color = models.CharField(max_length=12, choices=OUTFIT_CHOICES, default='#2f855a')
    accessory = models.CharField(max_length=12, choices=ACCESSORY_CHOICES, default='none')
    career_title = models.CharField(max_length=40, default='Fresher')
    career_celebration_pending = models.BooleanField(default=False)
    game_wallet = models.PositiveIntegerField(default=25000)
    energy = models.PositiveSmallIntegerField(default=80)
    hunger = models.PositiveSmallIntegerField(default=75)
    community = models.PositiveSmallIntegerField(default=45)
    wellbeing = models.PositiveSmallIntegerField(default=70)
    game_day = models.PositiveIntegerField(default=1)
    actions_today = models.PositiveSmallIntegerField(default=0)
    last_game_date = models.DateField(null=True, blank=True)
    game_location = models.CharField(max_length=40, default='Campus')
    # Last walking position in the 2D town, so a reload puts the player back where they stood.
    pos_place = models.CharField(max_length=40, blank=True, default='')
    pos_x = models.PositiveSmallIntegerField(null=True, blank=True)
    pos_y = models.PositiveSmallIntegerField(null=True, blank=True)
    mission_claim_day = models.PositiveIntegerField(default=0)
    callsign = models.CharField(max_length=20, blank=True, default='')
    equipped_title = models.CharField(max_length=30, blank=True, default='')


class SavingsGoal(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='campus_credit_goal')
    title = models.CharField(max_length=80)
    target_credits = models.PositiveIntegerField()
    updated_at = models.DateTimeField(auto_now=True)


class CampusGameLog(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='campus_game_logs')
    action_code = models.CharField(max_length=24)
    message = models.CharField(max_length=180)
    wallet_delta = models.IntegerField(default=0)
    game_day = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ['-created_at']


class ContractClaim(models.Model):
    """A daily contract reward the student has already collected (one per contract per day)."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='campus_contract_claims')
    contract_key = models.CharField(max_length=30)
    day = models.DateField(default=timezone.localdate)
    reward = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'contract_key', 'day'], name='unique_contract_claim_per_day')]


class DistrictProgress(models.Model):
    """How well a student knows one Lagos district: visits build reputation, the landmark stamps the passport."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='campus_district_progress')
    district = models.CharField(max_length=30)
    visits = models.PositiveIntegerField(default=0)
    stamped = models.BooleanField(default=False)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'district'], name='unique_district_progress')]


class Business(models.Model):
    """A fictional side business that earns game cash while the student studies."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='campus_businesses')
    key = models.CharField(max_length=30)
    level = models.PositiveSmallIntegerField(default=1)
    last_collected = models.DateField(default=timezone.localdate)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'key'], name='unique_business_per_user')]


class ActionReceipt(models.Model):
    """One row per game action the client sent, keyed by a client-made nonce.

    A repeated nonce (double tap, retry after a dropped connection) returns the stored result
    instead of applying the action a second time.
    """
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='campus_action_receipts')
    nonce = models.CharField(max_length=64)
    response = models.JSONField(default=dict)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'nonce'], name='unique_action_nonce_per_user')]


class VaultRun(models.Model):
    """The secret code of a player's current vault heist. Never sent to the browser.

    Kept in the database (not the session) so it is covered by the same row lock as the wallet.
    """
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='campus_vault_run')
    secret = models.CharField(max_length=4)
    left = models.PositiveSmallIntegerField(default=6)
    history = models.JSONField(default=list)
    game_day = models.PositiveIntegerField(default=1)


class InventoryItem(models.Model):
    """One kind of thing a player owns and how many. The item key is checked against shop.CATALOG on the server."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='campus_inventory')
    item_key = models.CharField(max_length=30)
    qty = models.PositiveSmallIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'item_key'], name='unique_inventory_item_per_user')]


class FightRun(models.Model):
    """A boxing bout the server knows has started. A result is only accepted for a run that exists and has lasted a real while."""
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='campus_fight_run')
    started_at = models.DateTimeField(default=timezone.now)


class StreetsProfile(models.Model):
    """A player's money, level, record and garage in the Naija Life open city."""
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='streets_profile')
    hero = models.CharField(max_length=12, default='tunde')
    cash = models.PositiveIntegerField(default=5000)
    best_run = models.FloatField(default=0, db_index=True)   # seconds survived in Run Am
    papers = models.JSONField(default=list, blank=True)
    cars = models.JSONField(default=list, blank=True)
    homes = models.JSONField(default=list, blank=True)    # houses bought, like "minna-12"
    paint = models.JSONField(default=dict, blank=True)    # car: colour
    cloth = models.CharField(max_length=9, blank=True, default='')
    jobs_done = models.PositiveIntegerField(default=0)
    xp = models.PositiveIntegerField(default=0)
    story = models.PositiveSmallIntegerField(default=0)   # main missions finished
    story_at = models.DateTimeField(null=True, blank=True)
    city = models.CharField(max_length=12, default='minna')
    job = models.CharField(max_length=12, blank=True, default='')
    job_at = models.DateTimeField(null=True, blank=True)
    run_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f'{self.user} · ₦{self.cash:,}'

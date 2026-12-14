from datetime import timedelta
from django.conf import settings
from django.db import models
from django.utils import timezone


class Course(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='courses'
    )
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=20, blank=True)
    exam_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']

    @property
    def days_to_exam(self):
        if not self.exam_date:
            return None
        return (self.exam_date - timezone.localdate()).days

    def __str__(self):
        return f'{self.code} {self.name}'.strip()

    @property
    def color_index(self):
        """Picks one of 6 accent colours so each course looks different."""
        return self.pk % 6


class Task(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='tasks')
    title = models.CharField(max_length=200)
    due_date = models.DateField()
    is_done = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    # XP is granted once per task, so ticking done/undone repeatedly can't farm points.
    xp_awarded = models.BooleanField(default=False)

    class Meta:
        # Open tasks first, soonest deadline first.
        ordering = ['is_done', 'due_date', 'title']

    def __str__(self):
        return self.title

    @property
    def is_overdue(self):
        return not self.is_done and self.due_date < timezone.localdate()

    @property
    def days_left(self):
        return (self.due_date - timezone.localdate()).days


class TimetableEntry(models.Model):
    DAY_CHOICES = [
        (0, 'Monday'), (1, 'Tuesday'), (2, 'Wednesday'), (3, 'Thursday'),
        (4, 'Friday'), (5, 'Saturday'), (6, 'Sunday'),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='timetable_entries'
    )
    course = models.ForeignKey(
        Course, on_delete=models.SET_NULL, null=True, blank=True, related_name='timetable_entries'
    )
    title = models.CharField(max_length=100)
    day_of_week = models.PositiveSmallIntegerField(choices=DAY_CHOICES)
    start_time = models.TimeField()
    end_time = models.TimeField()
    location = models.CharField(max_length=100, blank=True)

    class Meta:
        ordering = ['day_of_week', 'start_time']

    def __str__(self):
        return f'{self.title} ({self.get_day_of_week_display()})'


class StudySession(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='study_sessions')
    course = models.ForeignKey(Course, on_delete=models.SET_NULL, null=True, blank=True, related_name='study_sessions')
    task = models.ForeignKey(Task, on_delete=models.SET_NULL, null=True, blank=True, related_name='study_sessions')
    duration_minutes = models.PositiveIntegerField()
    date = models.DateField(auto_now_add=True)
    ENDED_CHOICES = [
        ('completed', 'Completed'),       # countdown timer reached zero
        ('stopped', 'Stopped early'),     # countdown ended by the student before zero
        ('stopwatch', 'Stopwatch'),       # open-ended count-up session
    ]
    ended = models.CharField(max_length=10, choices=ENDED_CHOICES, default='completed')
    planned_minutes = models.PositiveSmallIntegerField(null=True, blank=True)  # countdown length; empty for stopwatch
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ['-created_at']


class FlashcardDeck(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='flashcard_decks')
    title = models.CharField(max_length=200)

    def __str__(self):
        return self.title

    @property
    def due_cards_count(self):
        return self.cards.filter(next_review_date__lte=timezone.localdate()).count()


class Flashcard(models.Model):
    deck = models.ForeignKey(FlashcardDeck, on_delete=models.CASCADE, related_name='cards')
    front = models.TextField()
    back = models.TextField()
    repetitions = models.PositiveIntegerField(default=0)
    interval_days = models.PositiveIntegerField(default=1)
    ease_factor = models.FloatField(default=2.5)
    next_review_date = models.DateField(default=timezone.localdate)
    last_reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['next_review_date', 'id']

    def __str__(self):
        return f"{self.front[:30]} ({self.deck.title})"

    @property
    def is_due(self):
        return self.next_review_date <= timezone.localdate()

    def process_review(self, rating):
        """
        Applies SM-2 spaced repetition algorithm.
        rating: 'hard', 'medium', or 'easy'
        """
        today = timezone.localdate()
        self.last_reviewed_at = timezone.now()

        rating = str(rating).lower().strip()
        if rating == 'hard':
            self.repetitions = 0
            self.interval_days = 1
            self.ease_factor = max(1.3, self.ease_factor - 0.2)
        elif rating == 'medium':
            self.repetitions += 1
            if self.repetitions == 1:
                self.interval_days = 1
            elif self.repetitions == 2:
                self.interval_days = 3
            else:
                self.interval_days = max(1, round(self.interval_days * self.ease_factor))
        elif rating == 'easy':
            self.repetitions += 1
            self.ease_factor = min(3.0, self.ease_factor + 0.15)
            if self.repetitions == 1:
                self.interval_days = 2
            elif self.repetitions == 2:
                self.interval_days = 6
            else:
                self.interval_days = max(1, round(self.interval_days * self.ease_factor * 1.2))

        self.next_review_date = today + timedelta(days=self.interval_days)
        self.save(update_fields=['repetitions', 'interval_days', 'ease_factor', 'next_review_date', 'last_reviewed_at'])
        return self.next_review_date


# ── Phase 5: Gamification ────────────────────────────────────────────────────

class StudyStreak(models.Model):
    """Tracks the user's current and longest daily-activity streak."""
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='streak')
    current_streak = models.PositiveIntegerField(default=0)
    longest_streak = models.PositiveIntegerField(default=0)
    last_activity_date = models.DateField(null=True, blank=True)
    # Weekly leaderboard shows usernames only; students can opt out at any time.
    show_on_leaderboard = models.BooleanField(default=True)
    # Streak shields (bought with Campus Ops game cash) forgive ONE missed day each.
    shields = models.PositiveSmallIntegerField(default=0)

    def __str__(self):
        return f"{self.user.username}: {self.current_streak} day streak"

    def record_activity(self):
        """Call whenever the user does something (task, Pomodoro, flashcard)."""
        today = timezone.localdate()
        if self.last_activity_date == today:
            return  # already recorded today
        yesterday = today - timedelta(days=1)
        if self.last_activity_date == yesterday:
            self.current_streak += 1
        elif (self.shields and self.current_streak
              and self.last_activity_date == today - timedelta(days=2)):
            self.shields -= 1  # a shield covers the single missed day
            self.current_streak += 1
        else:
            self.current_streak = 1  # streak broken
        self.last_activity_date = today
        self.longest_streak = max(self.longest_streak, self.current_streak)
        self.save(update_fields=['current_streak', 'longest_streak', 'last_activity_date', 'shields'])


class XPLog(models.Model):
    """One row per XP-earning event."""
    REASONS = [
        ('task_done', 'Task completed'),
        ('pomodoro', 'Pomodoro session'),
        ('flashcard', 'Flashcard reviewed'),
        ('quiz_done', 'Quiz completed'),
        ('streak_bonus', 'Streak bonus'),
        ('game', 'Game played'),
        ('game_bonus', 'Game bonus'),
    ]
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='xp_logs')
    reason = models.CharField(max_length=30, choices=REASONS)
    points = models.PositiveIntegerField(default=10)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.user.username} +{self.points}XP ({self.reason})"

    @classmethod
    def total_xp(cls, user):
        from django.db.models import Sum
        return cls.objects.filter(user=user).aggregate(total=Sum('points'))['total'] or 0


class Badge(models.Model):
    """A badge definition — seeded once via a data migration or Django admin."""
    ICONS = '🏆🥇🔥📚⏱️🃏🎯💡🌟🚀'
    slug = models.SlugField(unique=True)
    name = models.CharField(max_length=60)
    description = models.CharField(max_length=200)
    icon = models.CharField(max_length=4, default='🏆')
    xp_reward = models.PositiveIntegerField(default=50)

    def __str__(self):
        return f"{self.icon} {self.name}"


class UserBadge(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='badges')
    badge = models.ForeignKey(Badge, on_delete=models.CASCADE)
    awarded_at = models.DateTimeField(auto_now_add=True)
    celebration_seen = models.BooleanField(default=False)

    class Meta:
        unique_together = ('user', 'badge')

    def __str__(self):
        return f"{self.user.username} earned {self.badge.name}"



# ── StudyFlow Coach: memory and feedback ─────────────────────────────────────

class CoachMemory(models.Model):
    """A short fact the coach chose to remember about a student (the student can wipe these)."""
    MAX_PER_USER = 12

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='coach_memories')
    note = models.CharField(max_length=200)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.user.username}: {self.note}'


class CoachFeedback(models.Model):
    """A thumbs up/down on one coach reply. This is the coach's training data:
    review it in the admin, and export it with `manage.py export_coach_feedback`."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='coach_feedback')
    helpful = models.BooleanField()
    mode = models.CharField(max_length=20, blank=True)
    question = models.TextField()
    reply = models.TextField()
    comment = models.CharField(max_length=300, blank=True)
    playbook_version = models.CharField(max_length=30, blank=True)
    model_name = models.CharField(max_length=80, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{"👍" if self.helpful else "👎"} {self.question[:50]}'


# ── CGPA tracker ─────────────────────────────────────────────────────────────

GRADE_POINTS = {'A': 5, 'B': 4, 'C': 3, 'D': 2, 'E': 1, 'F': 0}


class Semester(models.Model):
    """One semester of results, e.g. '100 Level · First Semester'."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='semesters')
    name = models.CharField(max_length=80)
    order = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['order', 'created_at']

    def __str__(self):
        return self.name

    def totals(self):
        units = points = 0
        for r in self.results.all():
            units += r.units
            points += r.units * r.grade_point
        return units, points

    @property
    def gpa(self):
        units, points = self.totals()
        return round(points / units, 2) if units else None


class CourseResult(models.Model):
    GRADE_CHOICES = [(g, f'{g} ({p})') for g, p in GRADE_POINTS.items()]

    semester = models.ForeignKey(Semester, on_delete=models.CASCADE, related_name='results')
    code = models.CharField(max_length=20)
    units = models.PositiveSmallIntegerField()
    grade = models.CharField(max_length=1, choices=GRADE_CHOICES)

    class Meta:
        ordering = ['code']

    def __str__(self):
        return f'{self.code} {self.grade}'

    @property
    def grade_point(self):
        return GRADE_POINTS.get(self.grade, 0)


# ── Attendance tracker ───────────────────────────────────────────────────────

class AttendanceRecord(models.Model):
    """Did the student attend this course's class on this day? Most Nigerian
    universities need 75% attendance before a student can sit the exam."""
    REQUIRED_PERCENT = 75

    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='attendance')
    date = models.DateField(default=timezone.localdate)
    attended = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-date', '-created_at']
        constraints = [models.UniqueConstraint(fields=['course', 'date'], name='one_attendance_mark_per_course_per_day')]

    def __str__(self):
        return f'{self.course} {self.date} {"✓" if self.attended else "✗"}'


class GameScore(models.Model):
    """One finished play of a Game Zone game."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='game_scores')
    game = models.CharField(max_length=20)
    score = models.PositiveIntegerField()
    is_daily = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [models.Index(fields=['game', 'created_at'])]

    def __str__(self):
        return f"{self.user} {self.game} {self.score}"


class CourseTopic(models.Model):
    """A syllabus topic the student wants to cover before the exam."""
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='topics')
    title = models.CharField(max_length=120)
    done = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['done', 'created_at']
        constraints = [models.UniqueConstraint(fields=['course', 'title'], name='unique_topic_per_course')]

    def __str__(self):
        return self.title

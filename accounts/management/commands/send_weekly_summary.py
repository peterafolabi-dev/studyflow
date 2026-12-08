from django.core.management.base import BaseCommand

from accounts.weekly import send_weekly_summary


class Command(BaseCommand):
    help = "Send the Sunday weekly summary email to opted-in students."

    def handle(self, *args, **options):
        self.stdout.write(str(send_weekly_summary()))

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

from community.models import Squad, SquadMember
from planner.models import StudySession


class SquadTests(TestCase):
    def setUp(self):
        U = get_user_model()
        self.a = U.objects.create_user('amina', password='pw12345!x')
        self.b = U.objects.create_user('bayo', password='pw12345!x')
        self.client.login(username='amina', password='pw12345!x')

    def make(self):
        self.client.post(reverse('squad_create'), {'name': 'Night Owls', 'goal': '10'})
        return Squad.objects.get()

    def test_create_join_and_shared_progress(self):
        squad = self.make()
        self.assertEqual(len(squad.code), 6)
        StudySession.objects.create(user=self.a, duration_minutes=120)
        self.client.logout()
        self.client.login(username='bayo', password='pw12345!x')
        StudySession.objects.create(user=self.b, duration_minutes=180)
        self.client.post(reverse('squad_join'), {'code': squad.code.lower()})
        self.assertEqual(squad.members.count(), 2)
        r = self.client.get(reverse('squad_home'))
        card = r.context['cards'][0]
        self.assertEqual(card['total_hours'], 5.0)
        self.assertEqual(card['goal_pct'], 50)
        self.assertEqual(card['rows'][0]['username'], 'bayo')  # most hours first
        self.assertContains(r, 'Night Owls')

    def test_bad_inputs_and_limits(self):
        self.client.post(reverse('squad_create'), {'name': 'x'})
        self.assertEqual(Squad.objects.count(), 0)
        self.client.post(reverse('squad_join'), {'code': 'NOPE12'})
        for i in range(3):
            self.client.post(reverse('squad_create'), {'name': f'Squad {i}'})
        self.client.post(reverse('squad_create'), {'name': 'Squad four'})
        self.assertEqual(Squad.objects.count(), 3)

    def test_full_squad_and_leave_transfers_or_deletes(self):
        squad = self.make()
        U = get_user_model()
        for i in range(11):
            SquadMember.objects.create(squad=squad, user=U.objects.create_user(f'm{i}', password='x'))
        self.client.logout()
        self.client.login(username='bayo', password='pw12345!x')
        self.client.post(reverse('squad_join'), {'code': squad.code})
        self.assertFalse(SquadMember.objects.filter(squad=squad, user=self.b).exists())  # full
        self.client.logout()
        self.client.login(username='amina', password='pw12345!x')
        self.client.post(reverse('squad_leave', args=[squad.pk]))
        squad.refresh_from_db()
        self.assertNotEqual(squad.owner_id, self.a.pk)

    def test_cannot_leave_squad_you_are_not_in(self):
        squad = self.make()
        self.client.logout()
        self.client.login(username='bayo', password='pw12345!x')
        self.assertEqual(self.client.post(reverse('squad_leave', args=[squad.pk])).status_code, 404)

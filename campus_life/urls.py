from django.urls import path

from . import play, streets, views

urlpatterns = [
    path('', views.home, name='campus_life_home'),
    path('games/', play.arcade, name='campus_life_arcade'),
    path('hustle/', play.hustle, name='campus_life_hustle'),
    path('streets/', streets.streets, name='campus_life_streets'),
    path('streets/api/', streets.streets_api, name='campus_life_streets_api'),
    path('play/', play.play, name='campus_life_play'),
    path('play/state/', play.play_state, name='campus_life_play_state'),
    path('play/act/', play.play_act, name='campus_life_play_act'),
    path('play/pos/', play.play_pos, name='campus_life_play_pos'),
]

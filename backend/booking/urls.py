from django.urls import path
from .views import EventView, EventSearchView, EventDetailView
urlpatterns = [

    path('events/',EventView.as_view(),name='events'),
    path("events/search",EventSearchView.as_view(),name="event-search"),
    path("events/<int:pk>", EventDetailView.as_view(), name="event-detail"),



]

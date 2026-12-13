from django.urls import path
from .views import (
    AddSeatsView,
    BookingView,
    CancelBookingView,
    EventDetailView,
    EventSearchView,
    EventView,
    MyBookingsView,
)
urlpatterns = [

    path("events", EventView.as_view(), name="events"),
    path("events/search",EventSearchView.as_view(),name="event-search"),
    path("events/<int:pk>", EventDetailView.as_view(), name="event-detail"),
    path('events/<int:pk>/book',BookingView.as_view(),name='ticket-book'),
    path("events/<int:pk>/add-seats", AddSeatsView.as_view(), name="event-add-seats"),
    path("bookings/me", MyBookingsView.as_view(), name="my-bookings"),
    path("bookings/<int:pk>/cancel", CancelBookingView.as_view(), name="cancel-booking"),
    



]

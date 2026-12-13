from django.urls import path
from .views import BookingView, EventDetailView, EventSearchView, EventView, MyBookingsView
urlpatterns = [

    path('events/',EventView.as_view(),name='events'),
    path("events/search",EventSearchView.as_view(),name="event-search"),
    path("events/<int:pk>", EventDetailView.as_view(), name="event-detail"),
    path('events/<int:pk>/booking',BookingView.as_view(),name='ticket-booking'),
    path("bookings/me", MyBookingsView.as_view(), name="my-bookings"),
    



]

from django.db import connection, transaction
from django.db.models import F
from django.utils import timezone
from .models import Booking, Event
from .serializers import AddSeatsSerializer, BookingSerializer, EventSerializer, MyBookingSerializer
from rest_framework.views import APIView
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.generics import ListAPIView
from django_filters.rest_framework import DjangoFilterBackend
from .filters import EventFilter
from django.shortcuts import get_object_or_404
# Create your views here.


class EventView(APIView):
    permission_classes = [IsAdminUser]

    def get_permissions(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS"):
            return [IsAuthenticated()]
        return super().get_permissions()

    def post(self,request):
        serializer = EventSerializer(data=request.data)

        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data,status=status.HTTP_201_CREATED)
        return Response(serializer.errors,status=status.HTTP_400_BAD_REQUEST)

    def get(self, request):
        events = Event.objects.filter(event_date__gt=timezone.now()).order_by("event_date")
        serializer = EventSerializer(events, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class EventDetailView(APIView):
    permission_classes = [IsAdminUser]

    def delete(self, request, pk):
        event = get_object_or_404(Event, pk=pk)
        event.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    def put(self, request, pk):
        event = get_object_or_404(Event, pk=pk)
        serializer = EventSerializer(
            data=request.data,
            instance=event,
        )
        serializer.is_valid(raise_exception=True)

        serializer.save()

        return Response(
            serializer.data,
            status=status.HTTP_200_OK
        )


class AddSeatsView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        serializer = AddSeatsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        seats = serializer.validated_data["seats"]
        _, seat_limit = connection.ops.integer_field_range("PositiveIntegerField")
        if seats > seat_limit:
            raise ValidationError({"seats": "The seat increment exceeds the database limit."})

        events = Event.objects.filter(pk=pk)
        with transaction.atomic():
            updated = events.filter(event_available_seats__lte=seat_limit - seats).update(
                event_available_seats=F("event_available_seats") + seats,
            )
            event = get_object_or_404(events)
            if not updated:
                raise ValidationError({"seats": "The resulting seat count exceeds the database limit."})

        return Response(EventSerializer(event).data, status=status.HTTP_200_OK)


class EventSearchView(ListAPIView):

    queryset = Event.objects.all()
    serializer_class = EventSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend]
    filterset_class = EventFilter

class BookingView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        event = get_object_or_404(Event, pk=pk)
        serializer = BookingSerializer(
            data=request.data, context={"event": event}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save(
            user=request.user,
            event=event,
            booking_status=Booking.BookingStatus.CONFIRM,
        )
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class MyBookingsView(ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = MyBookingSerializer

    def get_queryset(self):
        return (
            Booking.objects.filter(user=self.request.user)
            .select_related("event")
            .order_by("-booking_date", "-pk")
        )


class CancelBookingView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        bookings = Booking.objects.filter(user=request.user)
        booking = get_object_or_404(bookings, pk=pk)
        if booking.event_id is None:
            raise ValidationError({"detail": "This event has been deleted."})

        with transaction.atomic():
            # Only the request that changes the status can restore the seats.
            cancelled = bookings.filter(
                pk=booking.pk,
                event_id=booking.event_id,
                booking_status=Booking.BookingStatus.CONFIRM,
            ).update(booking_status=Booking.BookingStatus.CANCELLED)
            if not cancelled:
                raise ValidationError({"detail": "This booking can no longer be cancelled."})

            restored = Event.objects.filter(
                pk=booking.event_id,
                event_date__gt=timezone.now(),
            ).update(event_available_seats=F("event_available_seats") + booking.tickets)
            if not restored:
                raise ValidationError({"detail": "This event has already started or been deleted."})

            booking.booking_status = Booking.BookingStatus.CANCELLED
            data = MyBookingSerializer(booking).data

        return Response(data, status=status.HTTP_200_OK)

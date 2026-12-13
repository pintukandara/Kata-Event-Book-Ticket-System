from rest_framework import serializers
from booking.models import Event,Booking
from django.utils import timezone
from django.db import transaction
from django.db.models import F


class EventSerializer(serializers.ModelSerializer):

    class Meta:
        model = Event
        fields = (
            "id",
            "event_code",
            "event_name",
            "event_venue",
            "event_category",
            "event_date",
            "event_ticket_price",
            "event_available_seats",
        )
        read_only_fields = ["id", "event_code"]

    def validate(self, attrs):
        # Read-only fields are excluded from attrs even when sent by the client.
        supplied_code = self.initial_data.get("event_code")
        if not isinstance(supplied_code, str) or not supplied_code:
            return attrs

        matching_events = Event.objects.filter(event_code=supplied_code)
        if self.instance is not None:
            matching_events = matching_events.exclude(pk=self.instance.pk)
        if matching_events.exists():
            raise serializers.ValidationError({"event_code": "An event with this code already exists."})
        return attrs

    def validate_event_date(self, value):
        if value <= timezone.now():
            raise serializers.ValidationError(
            "Event date must be in the future."
        )
        return value


    def validate_event_ticket_price(self,value):
        if value < 0:
            raise serializers.ValidationError("Event price must be positive or zero")
        return value
    def validate_event_available_seats(self,value):
        if value < 0:
            raise serializers.ValidationError("Event Available seats must be positive or zero")
        return value


class AddSeatsSerializer(serializers.Serializer):
    seats = serializers.IntegerField(min_value=1)


class BookingSerializer(serializers.ModelSerializer):
    tickets = serializers.IntegerField(min_value=1)

    class Meta:
        model = Booking
        fields = ["id", "tickets", "user", "event", "booking_date", "booking_status","total_price"]
        read_only_fields = ["id", "user", "event", "booking_date", "booking_status","total_price"]

    def validate(self, attrs):
        event = self.context["event"]
        if event.has_started():
            raise serializers.ValidationError("Event is no longer available.")
        if attrs["tickets"] > event.event_available_seats:
            raise serializers.ValidationError("Seats not available.")
        return attrs

    def create(self, validated_data):
        with transaction.atomic():
            # Check current availability and subtract in one database statement.
            updated = Event.objects.filter(
                pk=validated_data["event"].pk,
                event_date__gt=timezone.now(),
                event_available_seats__gte=validated_data["tickets"],
            ).update(
                event_available_seats=F("event_available_seats") - validated_data["tickets"]
            )
            if not updated:
                raise serializers.ValidationError(
                    "Seats are unavailable or the event has already started."
                )
            validated_data["total_price"] = (
                validated_data["tickets"] * validated_data["event"].event_ticket_price
            )
            return Booking.objects.create(**validated_data)


class BookingEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = Event
        fields = ("id", "event_name", "event_date")
        read_only_fields = fields


class MyBookingSerializer(serializers.ModelSerializer):
    event = BookingEventSerializer(read_only=True, allow_null=True)

    class Meta:
        model = Booking
        fields = ("id", "tickets", "total_price", "booking_date", "booking_status", "event")
        read_only_fields = fields

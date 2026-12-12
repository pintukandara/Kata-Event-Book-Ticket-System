from rest_framework import serializers
from booking.models import Event
from django.contrib.auth.models import User
from django.utils import timezone


class EventSerializer(serializers.ModelSerializer):

    class Meta:
        model = Event
        fields = ['id','event_code','event_name','event_venue','event_category','event_date','event_ticket_price','event_date','event_ticket_price','event_available_seats']
        read_only_fields = ["id", "event_code"]

    def validate_event_date(self, value):
        if value <= timezone.now():
            raise serializers.ValidationError(
            "Event date must be in the future."
        )

        return value

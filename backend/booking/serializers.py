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


    def validate_event_ticket_price(self,value):
        if value < 0:
            raise serializers.ValidationError("Event price must be positive or zero")
        return value
    def validate_event_available_seats(self,value):
        if value < 0:
            raise serializers.ValidationError("Event Available seats must be positive or zero")
        return value

class BookingSerializer(serializers.Serializer):
    tickets = serializers.IntegerField()
    user = serializers.CharField()
    event = serializers.CharField()
    booking_date = serializers.DateTimeField()
    booking_status = serializers.CharField()

    def validate(self,attrs):
        event = Event.objects.get(event.pk)


        if attrs['tickets'] < 0:
            raise serializers.ValidationError("Seat number should be positive.")  
        if attrs['booking_date'] > event.event_date:
            raise serializers.ValidationError("Event is no Longer Available.")
        if attrs['tickets'] > event.event_available_seats:
            raise serializers.ValidationError("Seats Not Available")
        

        return attrs

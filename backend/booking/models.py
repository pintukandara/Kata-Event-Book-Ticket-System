from django.db import models
from django.utils import timezone
import uuid


def generate_event_code():
    return f"EVT-{uuid.uuid4().hex.upper()}"
class Event(models.Model):

    class Category(models.TextChoices):
        CONCERT = "concert", "Concert"
        CONFERENCE = "conference", "Conference"
        SPORTS = "sports", "Sports"
        THEATRE = "theatre", "Theatre"


    event_code = models.CharField(
    max_length=50,
    unique=True,
    default=generate_event_code,
    editable=False
)
    event_name = models.CharField(max_length=50)
    event_venue = models.CharField(max_length=50)
    event_category = models.CharField(
        max_length=20,
        choices=Category.choices
    )
    event_date = models.DateTimeField(null=False)
    event_ticket_price = models.DecimalField(
    max_digits=10,
    decimal_places=2,
    null=False
)
    event_available_seats = models.PositiveIntegerField(null=False)

    def __str__(self):
        return self.event_name

    class Meta:
        ordering = ["event_date"]

    def is_sold_out(self):
        return self.event_available_seats == 0
    def has_started(self):
        return self.event_date <=timezone.now()

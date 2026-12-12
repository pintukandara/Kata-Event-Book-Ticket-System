import django_filters

from .models import Event


class EventFilter(django_filters.FilterSet):

    name = django_filters.CharFilter(
        field_name="event_name",
        lookup_expr="icontains"
    )
    venue = django_filters.CharFilter(
        field_name="event_venue",
        lookup_expr="icontains"
    )
    category = django_filters.ChoiceFilter(
    field_name="event_category",
    choices=Event._meta.get_field("event_category").choices,
    lookup_expr="exact"
)
    min_price = django_filters.NumberFilter(
    field_name="event_ticket_price",
    lookup_expr="gte"
)

    max_price = django_filters.NumberFilter(
    field_name="event_ticket_price",
    lookup_expr="lte"
)
    start_date = django_filters.DateFilter(
    field_name="event_date",
    lookup_expr="date__gte"
)

    end_date = django_filters.DateFilter(
    field_name="event_date",
    lookup_expr="date__lte"
)

    class Meta:
        model = Event
        fields = [
        "name",
        "venue",
        "category",
        "min_price",
        "max_price",
        "start_date",
        "end_date"
    ]

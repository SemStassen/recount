# Repeated clock times in fall-back day pickers

## Question

When a local calendar day repeats an hour, should a time picker label every choice with a UTC offset, only the repeated choices, or use another distinction?

## Findings from first-party sources

| Product | What the source establishes | What it does **not** establish |
| --- | --- | --- |
| [PlayIt Live Schedule View](https://docs.playitsoftware.com/PlayItLive/218/en-US/PlayItLive.html) | Its manual says the repeated hour appears twice in the fall-back row list and labels the second occurrence `01:00 (2nd)`. This is a concrete product UI pattern: distinguish the repeated choice, leaving ordinary hours alone. | It is a broadcast schedule grid rather than a calendar event form. The manual describes an hourly row, not a quarter-hour picker. |
| [FullCalendar](https://fullcalendar.io/docs/slotHeaderFormat) | Its default time-slot label contains the hour and minute, without a UTC offset. The [formatting API](https://fullcalendar.io/docs/date-formatting) permits a time-zone name or custom formatter, and the [calendar time-zone setting](https://fullcalendar.io/docs/timeZone) controls display and event position. | The documentation does not establish whether its fall-back time grid creates two selectable rows, or how either row is labeled at the transition. A configurable formatter is not evidence of an automatic DST disambiguation feature. |
| [Google Calendar](https://support.google.com/calendar/answer/37064?hl=en-GB) | The help page documents a time-zone control in the event editor and says events are converted to UTC and displayed in local time. | It does not describe the event time picker on a fall-back date, or say whether duplicate local times are offered and labeled. |

The sources do **not** support a claim that major calendar apps normally append a UTC offset to _every_ time on a fall-back day. The only directly documented repeated-choice UI found here (PlayIt Live) marks the second occurrence only. Google Calendar and FullCalendar's published docs leave the exact picker behavior open.

## Implication for Recount

Recount currently keeps each option's unique epoch-millisecond instant and formats its local clock label, so the repeated choices have identical labels. A future UI choice is to distinguish only labels that appear more than once in the option list. The distinction could be `UTC+02:00` / `UTC+01:00` (precise) or `first` / `second` (closer to PlayIt Live). This recommendation is an inference from the documented UI pattern and the ambiguity itself, not a verified convention across major calendar apps.

The earlier rule that appended offsets to every option on a fall-back day was removed after this research.

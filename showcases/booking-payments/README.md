# Bookings, payment events and cancellations

For a rental, workspace or resource-based service, a booking process needs to
keep the chosen resource and payment status in agreement. Repeated events or
a cancellation should leave a result that a person can understand.

This original working demonstration makes that process inspectable. All
records and payment events are synthetic. No card, bank account or live
payment provider is connected; it is not presented as a client deployment.

## See the workflow

[Open the demonstration](https://operations-workflows-staging.vanya-matyushkin.workers.dev/booking/)
and select Polish or German. Start the demo and reserve a resource. Use the
payment simulator to confirm the booking, repeat its last event, or inspect
cancellation and refund states. A timed hold and availability checks protect
the example resource from conflicting reservations.

Use the supplied resources and synthetic events. This shared demonstration
environment has free hosting limits and provides no service-level guarantee.

## A project for your business

A tailored project can connect resource availability, booking rules,
payment events and cancellation handling in a workflow your team can inspect.
We first agree the resources, timing rules, selected payment provider,
expected outcomes and acceptance checks. Actual provider connectivity and
operational requirements are assessed for the project before implementation.

- [Polish project page](https://work.matiushkin.com/projects/booking-payments)
- [English project page](https://work.matiushkin.com/en/projects/booking-payments)
- [Describe your booking process](https://work.matiushkin.com/en/contact?service=custom-software&example=projects%2Fbooking-payments)

## Inspect the implementation

The application source is in the separate
[Operations Desk repository](https://github.com/Hadezu/operations-desk-reliability).
The [implementation notes](https://github.com/Hadezu/operations-desk-reliability/blob/3018d13c02240e32f075cf32f09a624fbde1f4d5/docs/BOOKING.md)
and [hosted verification record](https://github.com/Hadezu/operations-desk-reliability/blob/3018d13c02240e32f075cf32f09a624fbde1f4d5/docs/STAGING-CPU-OPTIMIZATION.md)
describe tested conflict, repeated-event and recovery behaviour. They establish
bounded engineering evidence, not client revenue or universal reliability.

# Offline field service: from job to handover

Field Kit demonstrates a service visit with five distinct working views:
jobs, the job brief, recorded checks, issue resolution and a handover protocol.
The original application works in Polish and English and stores synthetic
records on the same device.

## Try it without a connection

[Open Field Kit](https://work.matiushkin.com/samples/field-kit/?lang=en) while
online and wait for **Offline ready**. Disconnect, reload and record a check.
A failed check needs a note and creates an issue. Resolve the issue, complete
the required checks and accept the job to export CSV/JSON or print a protocol.

The demonstration uses IndexedDB in this browser profile. Shared accounts,
team assignments and server synchronization are separate implementation options.

## Inspect the evidence and source

- [Five functional views and PDF walkthrough](https://github.com/Hadezu/field-service-pwa-demo#workflow-views)
- [Runnable source and local verification](https://github.com/Hadezu/field-service-pwa-demo)
- [Polish project page](https://work.matiushkin.com/projects/field-service-pwa)
- [English project page](https://work.matiushkin.com/en/projects/field-service-pwa)

The source is the same static application as the hosted example. Browser tests
exercise a real scoped Service Worker, offline reload and writes, conflicting
tabs, invalid stored records, cache repair, update and browser restart.

## A workflow for your service team

A tailored application can follow your checks, device constraints and handover
requirements. We can define which operations need to work offline and what
must be exchanged with your existing system.

[Describe your field service workflow](https://work.matiushkin.com/en/contact?service=internal-applications&example=projects%2Ffield-service-pwa).
The job type, information needed on site and an example of the expected report
are enough to begin the discussion.

# Membership records, dues and payment reconciliation

For an association or membership organisation, the useful question is simple:
who has paid, which records can be imported, and what needs someone to resolve?

This original working demonstration connects those steps in one interface.
It uses synthetic records. It is not a client deployment, bank connection,
email service or DATEV integration.

## See the workflow

[Open the demonstration](https://operations-workflows-staging.vanya-matyushkin.workers.dev/association/)
and select Polish or German. Start the demo, load the sample member file and
check it before importing. The preview separates valid rows from a duplicate
identity and an invalid record. From there, the application supports dues,
payment matching, explicit exception decisions and an accounting CSV export.

The demonstration accepts only bounded synthetic input. Use its supplied
sample rather than real member or payment data.

## A project for your organisation

A tailored project can bring member records, dues and payment exports into
one process with reviewable decisions and a useful handover. Before quoting,
we define the current files, membership rules, expected result and acceptance
checks. Bank connectivity, external systems and operational requirements are
agreed for the actual project.

- [Polish project page](https://work.matiushkin.com/projects/association-operations)
- [English project page](https://work.matiushkin.com/en/projects/association-operations)
- [Describe the process you want to improve](https://work.matiushkin.com/en/contact?service=internal-applications&example=projects%2Fassociation-operations)

## Inspect the implementation

The application source is in the separate
[Operations Desk repository](https://github.com/Hadezu/operations-desk-reliability).
The [implementation notes](https://github.com/Hadezu/operations-desk-reliability/blob/3018d13c02240e32f075cf32f09a624fbde1f4d5/docs/ASSOCIATION.md)
and [hosted verification record](https://github.com/Hadezu/operations-desk-reliability/blob/3018d13c02240e32f075cf32f09a624fbde1f4d5/docs/STAGING-CPU-OPTIMIZATION.md)
describe tested behaviour and limits. Those verification records are dated
evidence, not a promise of availability or a business performance result.

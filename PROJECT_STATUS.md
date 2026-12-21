# SeatFlow development status

Repository setup is underway. The development phases below are planned. No application build, load test or production deployment has been verified.

| Phase | Scope | Evidence needed for completion |
| --- | --- | --- |
| 1 | Architecture and database | Clean local startup, migrations and seed data |
| 2 | Authentication and APIs | Passing access control and API integration tests |
| 3 | Frontend and UX | Working event and seat selection with desktop and mobile screenshots |
| 4 | Real-time holds | Concurrent requests for one seat produce one winner. Expired holds release the seat. |
| 5 | Payments and tickets | Test payment retries issue one ticket. Failed payments release inventory. |
| 6 | Performance and deployment | Reproducible k6 results, live URLs and production smoke tests |

## Repository setup

The public repository includes project instructions and exclusions for local secrets. Verify the documentation workflow in GitHub Actions. Extend it with application tests and deployment jobs as the services become available.

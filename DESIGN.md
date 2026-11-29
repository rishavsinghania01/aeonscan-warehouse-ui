# Design

## Warehouse rules

The UI renders five columns (A–E) and five rows (1–5). A1 is a transfer point and never stores a pallet. A location is occupied whenever it has an active pallet row. Pallet identifiers and barcodes are normalized to uppercase and unique while in stock. On unloading, the pallet leaves active stock and an unload entry remains in the movement history. A unit count must be an integer between 1 and 1,000,000.

## Components and data

Vite serves a React application with separate views for the map, shuttle, audit dashboard, and accounts. Django REST Framework handles JSON requests and owns warehouse state and permissions. SQLite is the default database and uses short, immediate write transactions.

| Data | Purpose |
| --- | --- |
| Account / AccessToken | Role, access status, and hashed expiring session tokens |
| Pallet | An active pallet at one of the 24 storage locations, including product, barcode, quantity, and load time |
| StockMovement | Timestamped load or unload used to compute occupancy history |
| OccupancyBaseline | Synthetic history and the count at the start of the seeded warehouse |
| Shuttle | Identifier, last stored status, and battery percentage |

## Stock operations and validation

Load creates the pallet and a load movement inside one transaction. Database constraints reject duplicate active location, number, or barcode even if two requests arrive together. The UI limits destination choices to free storage. The API validates the location and handles conflicts because another session may have filled it since the UI last refreshed.

Unload sends a location and the pallet ID the operator saw. The backend deletes that exact pallet and records a movement in one transaction. A stale or repeated request receives HTTP 409. After a write, the operator’s map refreshes immediately. Other visible sessions poll every two seconds, with at most one poll in flight.

## Access

All signed-in users can read the floor and shuttle. Auditors and admins can open the dashboard. Technicians and admins can move pallets. Admins can create regular users, set or reset their passwords, assign the auditor or technician role, and revoke or restore access. Demo accounts are protected from changes through the shared hosted admin.

Django hashes passwords using its configured password hasher. The API issues random eight-hour bearer tokens and stores their hashes. The UI keeps its token in per-tab session storage so refreshing the page preserves the session. Password, role and access changes revoke the affected user’s existing tokens. Requests use an explicit origin allowlist for cross-origin UI access. An in-process login throttle limits routine bursts and is local to a worker.

## History

The dashboard shows the last seven calendar days, including today. Today shows current occupied and free stock. Earlier dates use end-of-day UTC values. Before the demo’s seed date, the chart uses labelled synthetic snapshots. From the seed date onward, earlier dates use the starting count plus recorded movements through that day. Free capacity is 24 minus occupancy. The chart shows gaps as unavailable if history is absent.

## Scope

The shuttle reports its stored state. Moves complete immediately. This scope leaves out hardware communication, battery simulation, automatic movement retries, and a full audit trail of account actions. A shared hosted demo uses synthetic stock and review credentials.

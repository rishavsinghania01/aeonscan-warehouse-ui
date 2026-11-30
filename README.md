# Shuttle warehouse

A small warehouse management app with a 25-point floor map. Technicians move pallets through A1, auditors inspect stock and occupancy history, and admins manage user access.

- [API setup at the submitted commit](https://github.com/rishavsinghania01/aeonscan-warehouse-api/blob/3e7a029ccb6212d29752559163683652c65ed276/README.md)
- [Design decisions](DESIGN.md)
- [AI assistance and verification](AI_USAGE.md)

## Run locally

Use Python 3.13 for the API and Node.js 22 or newer for the UI.

1. Clone both repositories. In the API directory, activate a virtual environment and install `requirements.txt`. Set `SQLITE_PATH` if using a separate evaluation database.
2. Set the six `EVAL_{ADMIN,AUDITOR,TECHNICIAN}_{USERNAME,PASSWORD}` variables in the environment shared by API setup and the test runner. Supply distinct disposable credentials. Run `python manage.py migrate --noinput`, `python manage.py seed_demo`, then `python manage.py runserver 127.0.0.1:8000 --noreload`.
3. In this repository, run `npm install`, then `npm start`. Open [the local sign-in screen](http://127.0.0.1:5173/#/login) and use one of the accounts you seeded.

| Variable | Purpose |
| --- | --- |
| `HOST`, `PORT` | Vite bind address and port, defaulting to `127.0.0.1` and `5173` |
| `API_BASE_URL` | Django origin for tests and the UI, defaulting to `http://127.0.0.1:8000` |
| `VITE_API_BASE_URL`, `REACT_APP_API_BASE_URL` | Alternate UI build configuration supplied by the evaluator |
| `UI_BASE_URL`, `BASE_URL` | Playwright’s UI target, in that order, defaulting to `http://127.0.0.1:5173` |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | Path to the full Playwright JSON report, defaulting to `playwright-results.json` |

Hosted demo usernames are `demo_admin`, `demo_auditor`, and `demo_technician`. Hosted passwords are supplied privately to the organizer.

## Hosting

The React UI serves from `/app/` and the Django API serves from the origin on PythonAnywhere. The database persists in a SQLite file outside the public web directory.

- [Hosted UI](https://rishavsinghania01.pythonanywhere.com/app/)
- [Browser sign-in](https://rishavsinghania01.pythonanywhere.com/app/#/login)
- [API origin](https://rishavsinghania01.pythonanywhere.com/) and [readiness endpoint](https://rishavsinghania01.pythonanywhere.com/health/)
- [Deployment script and compiled client](https://github.com/rishavsinghania01/aeonscan-warehouse-ui/tree/pythonanywhere-build)

The free web app is currently scheduled to remain enabled through December 30, 2026. The hosting account can extend it before that date.

## Tests

Keep both servers running, and export the same six evaluation variables used to seed the database. Run `npx playwright install chromium` once and `npm test` to run the suite. The suite uses a real UI and API, creates disposable test data, and tests stock changes across two sessions, user access changes, and an auditor’s use of the app on a narrow screen. Use a disposable local database for repeat runs.

The production UI build passed. The [GitHub Actions verification run](https://github.com/rishavsinghania01/aeonscan-warehouse-ui/actions/runs/46244875901) passed the three Playwright tests against the React UI and Django API on Ubuntu. The full JSON report is available as the `playwright-json` artifact. See [verification notes](AI_USAGE.md) for details.

## Limitations

This is a single-warehouse demo with one shuttle. Map polling pauses while the tab is hidden and resumes when it becomes visible again. Seeded history is labelled as sample data. Live counts and recorded movements use UTC. The seeded demo accounts are protected so one review session cannot lock out the next.

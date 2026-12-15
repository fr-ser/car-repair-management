# Car Repair Management

An application to manage a small car repair shop.
It replaces an older application and runs on a Raspberry Pi in the shop, reachable through the browser.

## Features

- Clients and their cars, including vehicle details and service dates
- Articles (inventory), whose stock follows the orders that use them
- Orders with their positions
- Invoices and offers as PDF, invoices also as ZUGFeRD e-invoices
- Daily tasks: database and document backups to Dropbox, and emails about client birthdays and the TÜV inspections due this month
- An optional read-only login

## Quick start

With Node.js 22 and Make installed (see [DEVELOPMENT.md](DEVELOPMENT.md#prerequisites)):

```bash
make install-all
cd backend && make db-init && cd ..
make start-be   # in one terminal
make start-fe   # in another terminal
```

Then open http://localhost:5173 and log in as `admin` with the password `local`.

## Documentation

- [DEVELOPMENT.md](DEVELOPMENT.md): setup, operating systems, running, testing and building
- [backend/README.md](backend/README.md): database migrations and the Dropbox integration
- [deployment-car-repair/README.md](deployment-car-repair/README.md): production machine, deployment and operations
- [docs/decisions.md](docs/decisions.md): architecture decisions

# Rental Platform MVP - ASP.NET Core

ASP.NET C# performance test for a short-term rental platform.

**Developer:** Carlos Andres Monterrosa Gallego  
**Clan:** Maccarthy

## Project Goal

This project implements a backend MVP for a short-term rental platform where guests can browse properties, save favorites, complete an AI-assisted KYC flow, create bookings without date overlaps, and allow property owners to review performance metrics and export booking reports.

The solution focuses on the business rules that matter most for this domain:

- Prevent double-booking for the same property.
- Standardize check-in at 14:00 and check-out at 12:00.
- Require approved KYC before confirming a booking.
- Allow public catalog browsing without forcing login first.
- Provide owner dashboards and Excel reports.
- Run the full environment with Docker Compose.

## Technologies

- .NET 10
- ASP.NET Core Web API
- Entity Framework Core
- PostgreSQL
- Docker / Docker Compose
- ClosedXML for Excel export
- Swagger for API documentation and manual testing
- Static frontend served by ASP.NET Core

## Prerequisites

To run with Docker:

- Docker Desktop

To run the API locally outside Docker:

- .NET 10 SDK
- Docker Desktop for PostgreSQL

## Run With Docker

From the project root:

```powershell
docker compose up --build
```

The API will be available at:

```text
http://localhost:5005
http://localhost:5005/swagger
```

PostgreSQL will be exposed at:

```text
localhost:5432
```

Local database credentials:

```text
Database: rental_platform
User: rental_user
Password: rental_password
```

## Run Locally Without Docker For The API

Start only PostgreSQL:

```powershell
docker compose up postgres -d
```

Restore dependencies:

```powershell
dotnet restore .\RentalPlatform.sln
```

Build:

```powershell
dotnet build .\RentalPlatform.sln --no-restore
```

Run the API:

```powershell
dotnet run --project .\RentalPlatform.Api
```

Swagger:

```text
http://localhost:5005
http://localhost:5005/swagger
```

## Architecture

The solution uses a modular monolith in ASP.NET Core. The application is deployed as a single API, but internally it is organized by business capability:

```text
RentalPlatform.Api
  Common
  Data
  Modules
    Identity
    Properties
    Bookings
    Favorites
    Kyc
    Notifications
    Reports
  wwwroot
```

This keeps operational complexity low for an MVP while preserving clear boundaries for future evolution. If one capability later needs independent scaling, it can be extracted with less friction.

## Frontend

The project includes an operational frontend served from `wwwroot` by the same ASP.NET Core application.

The UI covers the main flows required by the test:

- Guest, Owner, and Admin workspaces.
- Demo account creation and role switching.
- Public property catalog and availability search.
- Guest KYC validation.
- Booking creation using the real API validation rules.
- Favorites and in-app notifications.
- Owner property creation and editing.
- Owner booking inspection by property.
- Owner metrics dashboard.
- Excel export from the reports module.
- Admin visibility over users, roles, properties, and delivery coverage.

This approach was selected to keep the test easy to run with Docker Compose and avoid introducing a second deployment pipeline just to demonstrate the MVP. For a production product, the same API could support a separate React, Angular, or mobile client.

## Modules

### Identity

Manages basic users and roles.

Supported roles:

- Guest
- Owner
- Admin

### Properties

Manages the property catalog. It supports creating, updating, reading, and filtering properties. Public search returns active properties by default, while owner/admin views can request inactive inventory with `includeInactive=true`.

Public search represents deferred authentication: users can browse before logging in.

### Bookings

Manages bookings and availability.

Main rules:

- Check-out must be after check-in.
- The guest must exist.
- The property must exist and be active.
- The guest must have approved KYC.
- A property cannot be booked for overlapping dates.
- Check-in is automatically fixed at 14:00.
- Check-out is automatically fixed at 12:00.

### Favorites

Manages the user's wishlist.

Rules:

- Only Guest users can save favorite properties.
- The property must exist and be active.
- The same user cannot save the same property twice.

### KYC

Represents an AI-assisted identity validation flow.

For the MVP, the provider is simulated as `SimulatedAI`. The flow stores extracted fields, a confidence score, and the resulting verification status.

Supported statuses:

- Pending
- Approved
- Rejected
- ReviewRequired

The AI is modeled as decision support, not as an uncontrolled black box. The final status is explicit and auditable.

### Notifications

Manages in-app notifications.

A notification is created when a booking is confirmed. Users can list notifications and mark them as read.

Real email delivery is intentionally left as an integration point through an external provider or background worker.

### Reports

Manages the owner dashboard and Excel export.

The dashboard calculates:

- Total properties.
- Confirmed bookings.
- Occupied nights.
- Total income.
- Occupancy rate.
- Average income per occupied night.
- Metrics per property.

The Excel export downloads confirmed bookings for either the full portfolio or a specific property.

## Key Technical Decisions

### Double-booking Prevention

Availability is validated with date range intersection:

```text
booking.CheckInDate < requestedCheckOut
requestedCheckIn < booking.CheckOutDate
```

This detects real overlaps even when bookings span multiple days. Booking creation runs inside a serializable transaction to reduce concurrency risk.

### Standard Check-in And Check-out

The time policy is part of the domain, not just UI behavior:

```text
Check-in: 14:00
Check-out: 12:00
```

This supports operational consistency for availability, cleaning windows, reminders, and property turnover.

### KYC Before Booking

The system does not allow booking confirmation unless the guest has approved KYC. This represents the risk mitigation barrier required by the business problem.

### Modular Monolith

A modular monolith was selected because the MVP needs strong consistency, fast delivery, and low operational complexity. Starting with distributed microservices would add deployment and consistency overhead before the product has proven service boundaries.

### Docker Compose

Docker Compose runs both the API and PostgreSQL so the evaluator can start the environment with one command.

## Main Endpoints

### Users

```text
POST /api/users
GET /api/users
GET /api/users/{id}
```

### Properties

```text
POST /api/properties
GET /api/properties
GET /api/properties?includeInactive=true
GET /api/properties/{id}
PUT /api/properties/{id}
```

### KYC

```text
POST /api/kyc/validate
```

### Bookings

```text
POST /api/bookings
GET /api/bookings/{id}
GET /api/bookings/guest/{guestId}
GET /api/bookings/property/{propertyId}
```

### Favorites

```text
POST /api/favorites
GET /api/favorites/user/{userId}
DELETE /api/favorites/{id}
```

### Notifications

```text
GET /api/notifications/user/{userId}
PATCH /api/notifications/{id}/read
```

### Reports

```text
GET /api/reports/owner/{ownerId}/dashboard
GET /api/reports/owner/{ownerId}/bookings-export
```

## Recommended Manual Test Flow

1. Create a Guest user with `POST /api/users`.
2. Create a property with `POST /api/properties`.
3. Validate KYC with `POST /api/kyc/validate`.
4. Create a booking with `POST /api/bookings`.
5. Try to create an overlapping booking and confirm that the API returns `409 Conflict`.
6. Save a property as favorite with `POST /api/favorites`.
7. List the guest's notifications.
8. Query the owner dashboard.
9. Download the bookings Excel report.

## MVP Scope

Implemented:

- Main API in .NET 10.
- Static frontend served by ASP.NET Core.
- Property catalog.
- Favorites.
- Simulated AI-assisted KYC.
- Bookings with overlap control.
- Owner dashboard.
- Excel export.
- In-app notifications.
- Docker Compose with API and PostgreSQL.

Natural next steps:

- Real authentication with JWT or ASP.NET Identity.
- Real OCR/AI provider integration.
- Real email delivery.
- Secure document storage and deletion policy for identity files.
- Separate web or mobile client if the product needs independent frontend deployment.

## Technical Position

This solution prioritizes critical business rules over accidental complexity. It keeps deployment simple while organizing the system into clear modules for maintainability and future growth.

The main decision was to build a modular monolith in .NET 10 with PostgreSQL as a transactional database, because the booking domain requires strong consistency and concurrency control.

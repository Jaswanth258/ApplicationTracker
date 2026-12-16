# Application Tracker

Application Tracker helps you record where you applied, the stage you reached, and the outcome of each job or internship application.

## Milestone 1

- Sign in through Clerk.
- Save company, role, application type, date applied, stage, and status.
- Load your saved applications on refresh.
- Keep each account's applications private.

## Stack and architecture

```mermaid
flowchart LR
    Browser["React dashboard"] -->|"Sign-in"| Clerk
    Browser -->|"Session token and JSON request"| API["Express API on Node.js"]
    API -->|"Verify session"| Clerk
    API -->|"Read or insert using verified user ID"| MongoDB
```

The React app is in `client/`. The Express app, database connection, schema, routes, and middleware are in `server/`. Vite forwards browser API calls to Express in development. Zod validates application input and the MongoDB Node driver persists it.

## Setup and run

1. Install Node.js 22.13 or later and have a running MongoDB 7+ instance or a MongoDB Atlas database.
2. Run `npm ci` in the repository root.
3. Create a Clerk development application with a sign-in method of your choice. Copy `client/.env.example` to `client/.env` and set `VITE_CLERK_PUBLISHABLE_KEY`.
4. Copy `server/.env.example` to `server/.env`. Set `CLERK_PUBLISHABLE_KEY` to the same key and `CLERK_SECRET_KEY` to the matching secret. Set `MONGODB_URI` for your database. The example points to localhost.
5. Run `npm run dev` and open [localhost:5173](http://localhost:5173).

The API exposes `GET /api/applications` and `POST /api/applications`. A successful create returns `201`; missing or invalid authentication returns `401`; invalid application data returns `400`.

## Design decisions

- **Stage and status are independent.** A record can show that a candidate reached Interview and was ultimately Rejected.
- **The session sets the owner.** Express gets `userId` from the verified Clerk session. The server filters every list by that ID. An index starting with `userId` supports the account filter and sort.
- **Validation lives at the API boundary.** Zod describes the fields accepted from the form. The native MongoDB driver handles storage and indexes.
- **A future record lookup will return `404` for absent or inaccessible records.** A lookup by both record ID and account ID gives the same response in both cases.
- **Growth features follow demand.** The pilot fetches small per-user lists. An indexed query is enough to start. Add pagination when lists grow and a background queue when a workflow requires delayed or slow work.

## Tests and demo

Run `npm test` for API integration tests. They start a disposable MongoDB 7.0.24 instance and verify locally signed session fixtures through Clerk's Express middleware. The first run may download a MongoDB test executable. Run `npm run lint`, `npm run format:check`, and `npm run build` before committing.

For the browser walkthrough, sign in as Account A, save a sample application, and refresh. Sign out and sign in as Account B. B should see an empty list until B creates an application. Return to A and confirm its list still contains only A's records.

Milestone 1 verification on December 16, 2026 passed all three automated tests. They confirmed owner-scoped creation and reads against MongoDB, rejection of missing or invalid sessions, and rejection of invalid input without additional records. The manual two-account browser walkthrough awaits a configured Clerk development app.

## Code0 development log

Complete the required log during development. Record the date, prompt, suggestion, independent verification, outcome, and screenshot from each genuine Code0 activity.

## Known limitations

This milestone supports creating and listing applications. Editing, deletion, filters, and private resume upload are planned features. Browser sign-in requires a configured Clerk development instance.

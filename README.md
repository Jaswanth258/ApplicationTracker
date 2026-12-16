# Application Tracker

Application Tracker helps you record where you applied, the stage you reached, and the outcome of each job or internship application.

## Features

- Sign in through Clerk.
- Save company, role, application type, date applied, stage, and status.
- Load your saved applications on refresh.
- Keep each account's applications private.
- Edit existing applications and combine search by company or role with type, stage, and status filters.
- Upload and list your private resume versions.
- Link or unlink the exact resume version on an existing application.
- Open or download your private PDFs from the resume list or from a linked application.

## Stack and architecture

```mermaid
flowchart LR
    Browser["React dashboard"] -->|"Sign-in"| Clerk
    Browser -->|"Session token and JSON request"| API["Express API on Node.js"]
    API -->|"Verify session"| Clerk
    API -->|"Read, insert, or update using verified user ID"| MongoDB
    API -->|"Save PDFs and read them after checking ownership"| Files["Private uploads folder on the server"]
```

The React app is in `client/`. The Express app, database connection, schema, routes, and middleware are in `server/`. Vite forwards browser API calls to Express in development. Zod validates application input and the MongoDB Node driver persists it.

## Setup and run

1. Install Node.js 22.13 or later and have a running MongoDB 7+ instance or a MongoDB Atlas database.
2. Run `npm ci` in the repository root.
3. Create a Clerk development application with a sign-in method of your choice. Copy `client/.env.example` to `client/.env` and set `VITE_CLERK_PUBLISHABLE_KEY`.
4. Copy `server/.env.example` to `server/.env`. Set `CLERK_PUBLISHABLE_KEY` to the same key and `CLERK_SECRET_KEY` to the matching secret. Set `MONGODB_URI` for your database. The example points to localhost.
5. Run `npm run dev` and open [localhost:5173](http://localhost:5173).

On Windows, use `npm.cmd` in PowerShell if it blocks `npm.ps1`.

| Method | Path                        | Result                                         |
| ------ | --------------------------- | ---------------------------------------------- |
| GET    | `/api/applications`         | `200` and the signed-in user's applications    |
| POST   | `/api/applications`         | `201` and the new application                  |
| PATCH  | `/api/applications/:id`     | `200` and the updated application              |
| GET    | `/api/resumes`              | `200` and the signed-in user's resume metadata |
| POST   | `/api/resumes`              | `201` and metadata for the uploaded PDF        |
| GET    | `/api/resumes/:id/download` | `200` and the owner's PDF                      |

Invalid authentication returns `401`. Invalid input, including a malformed application or resume ID, returns `400`. An absent or inaccessible record returns `404`. To link a resume, send its `resumeId` in an application edit. Send `resumeId: null` to clear the link.

Resume uploads accept a version label and one PDF up to 5 MiB. The server checks the PDF signature and returns `413` for a larger upload. On Windows the server creates `%LOCALAPPDATA%\ApplicationTracker\private-uploads`. On other systems without `LOCALAPPDATA`, it creates `~/.applicationtracker/private-uploads`.

## Design decisions

- **Stage and status are independent.** A record can show that a candidate reached Interview and was ultimately Rejected.
- **The session sets the owner.** Express gets `userId` from the verified Clerk session. The server filters every list by that ID. An index starting with `userId` supports the account filter and sort.
- **Validation lives at the API boundary.** Zod describes the fields accepted from the form. The native MongoDB driver handles storage and indexes.
- **Ownership and update happen in one query.** MongoDB updates only a record matching both the application ID and the verified user ID. Returning the same `404` for missing and inaccessible records avoids revealing whether another user owns that ID.
- **Search and filters run in React.** The API already scopes the list to the signed-in user. A local filter reacts immediately when the server confirms an edit. If individual lists become large, move filtering and pagination to the API.
- **Growth features follow demand.** An indexed query is enough to start. Add a background queue when a workflow requires delayed or slow work.
- **Resume files stay on the server.** MongoDB stores version metadata. The PDF uses a generated filename outside the public web files. If saving metadata fails, the server attempts to remove the written file.
- **Resume links preserve the version sent.** Express verifies that the selected resume belongs to the signed-in user, then scopes the application update to that same user. A new upload creates a new version. Clearing a link leaves the old upload in the resume list.
- **Downloads recheck ownership.** Express looks up the resume by ID and the verified session user before reading the file. A valid ID owned by someone else returns the same `404` as a missing resume. React uses an authenticated request and previews the returned PDF in the browser.

## Tests and demo

Run `npm test` for the API integration and filter tests. The integration tests start a disposable MongoDB 7.0.24 instance and verify locally signed session fixtures through Clerk's Express middleware. The first run may download a MongoDB test executable. Run `npm run lint`, `npm run format:check`, and `npm run build` before committing.

For the browser walkthrough, sign in as Account A, save a sample application, and refresh. Search by company and filter for its current stage. Edit the application and change its stage. The row should disappear from the current view and return with the updated stage after you clear the filters. Refresh to verify that the edit persisted. Sign in as Account B and confirm that B sees only its own records.

Milestone 1 passed all three automated tests. They confirmed owner-scoped creation and reads against MongoDB, rejection of missing or invalid sessions, and rejection of invalid input without additional records.

Milestone 2 passed six automated tests. Both test identities could update their own records. A cross-account edit returned the same `404` as a missing record and left the original unchanged. The filter tests verified combined criteria and how an edit changes the results. A separate Chromium run with a test session and sample API responses covered the edit form, save retry, cancellation, and clearing filters.

### Live two-account ownership check

With two signed-in Clerk development accounts, the tester used Account B's session to request an edit to Account A's Frigga Cloud application. The live API returned `404 Application not found.` Account A refreshed its dashboard and the stage still showed `Interview`.

### Private upload checkpoint

1. In Account A, upload one sample PDF as **SWE Intern Resume v3**. Check for **Resume uploaded**, then refresh and verify the label is still listed.
2. Switch to Account B in a separate browser profile and confirm A's label is absent. Upload a different label as B, then switch back to A and confirm that B's label is absent.
3. Rename a small text file to `.pdf` and try it using the file picker. Expect **Choose a valid PDF file** and verify no new version appears. An oversized PDF should show the 5 MB limit and also leave the list unchanged.

All ten automated tests passed, including private file persistence, metadata isolation, the exact upload size boundary, and cleanup after a simulated database failure. A Chromium run with two signed test identities verified upload, refresh, rejection of a renamed text file, and the second account's empty resume list against the real API and MongoDB.

### Resume linking checkpoint

1. In Account A, choose **Edit** on an existing application, select an uploaded **Resume version**, and save. After refresh, the row should show that exact version.
2. In Account B, confirm the picker shows B's uploads. A direct edit request using B's session and A's resume ID should return `404` and leave B's existing link intact.
3. Upload a newer version. The application should keep the old link until you change it. Choose **No resume linked** to clear the link and verify the upload is still in the Resumes list.

The live Chromium check used two dedicated Clerk Development accounts. Both linked their own resumes successfully (`200`). Account B's request to link Account A's resume returned `404 Resume not found.` B's saved resume and status stayed unchanged. Account A's link survived a refresh and a newer upload. Unlinking retained the uploaded version, and linking it again succeeded. All 11 automated tests also passed.

### Private PDF checkpoint

1. In each account, choose **Open PDF** beside an owned resume and verify the expected PDF appears. The preview also offers **Download PDF**. A linked application opens the exact version it records.
2. With Account B's session, request `GET /api/resumes/:id/download` using Account A's resume ID. Expect `404` and a JSON error. A signed-out request returns `401`.
3. This deliberate request represents someone who already knows the ID. It verifies the server's ownership check independently of what the dashboard displays.

The live Chromium check used the same two Clerk Development accounts. A opened and downloaded the linked v3 PDF, and B opened and downloaded its own PDF. Both downloads returned `200`, and the preview and downloaded bytes matched the corresponding sample files. B's direct request using A's ID returned a `404` JSON error with no PDF. The signed-out request returned `401`. All 12 automated tests passed.

### Fresh-clone checklist

1. Clone the repository into a new folder and change into it. Check that it includes `package-lock.json`, `client/.env.example`, and `server/.env.example`.
2. Run `npm ci` to install the locked dependencies.
3. Run `npm test`, `npm run lint`, and `npm run format:check`. These checks can run before entering Clerk keys. `npm test` starts its own MongoDB instance and can use a preinstalled test binary via `MONGOMS_SYSTEM_BINARY`.
4. Follow **Setup and run** to configure the two local environment files, choose an empty test database, and start the tracker. Run `npm run build` with the Clerk publishable key configured to verify the build that includes the sign-in flow.
5. Repeat the browser walkthrough and the two-account ownership check. Run `git status --short` to verify that the local environment files, installed dependencies, and build output leave the checkout clean.

### Windows build recovery

If Vite reports `Cannot find native binding` on Windows x64 after installation, restore the Rolldown binding using the version in the lockfile. Run these PowerShell commands in the checkout root. [Rolldown troubleshooting](https://github.com/rolldown/rolldown/blob/main/docs/guide/troubleshooting.md)

```powershell
$version = node -p "require('./package-lock.json').packages['node_modules/rolldown'].version"
npm.cmd install --no-save --include=optional "@rolldown/binding-win32-x64-msvc@$version"
npm.cmd run build
```

## Code0 development log

Complete the required log during development. Record the date, prompt, suggestion, independent verification, outcome, and screenshot from each genuine Code0 activity.

## Known limitations

Deletion is a planned feature. Local file storage suits local development and demos. An ephemeral hosting disk can lose uploads on redeploy, so a hosted version would use persistent object storage. The dashboard loads each user's full application list and filters it in the browser. Browser sign-in requires a configured Clerk development instance.

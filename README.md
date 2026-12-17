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

### Video demonstration

[Download the five-minute demo (MP4)](https://github.com/Jaswanth258/ApplicationTracker/releases/download/demo-video/ApplicationTracker-Demo.mp4). The walkthrough shows an application moving from Assessment to Interview, the linked PDF preview, and how account ownership is checked.

### Demo screenshots

The screenshots use a dedicated demo account, mock applications, and a fictional resume.

**Dashboard.** View saved applications and narrow the list by company or role, type, stage, and status.

![Application Tracker dashboard showing three mock applications and the search and filter controls](docs/demo/dashboard.png)

**Frigga Cloud application at Interview.** The filtered list shows the updated stage and the linked resume version for the Software Developer Intern role.

![Frigga Cloud Software Developer Intern application filtered to Interview, with Software Developer Intern v3 linked](docs/demo/frigga-cloud-interview.png)

**Linked resume preview.** Open the exact PDF version from its application row.

![Private PDF preview for the linked Software Developer Intern v3 sample resume](docs/demo/linked-resume-preview.png)

### Demo walkthrough

1. Sign in and save a sample application. Refresh to confirm it was saved.
2. Search by company and filter for **Assessment**. Edit the matching application to **Interview** while the filter is still active. The row drops out of the list once the save succeeds.
3. Select **Clear filters**. The row returns at **Interview**. Refresh to confirm the stage persisted.
4. Link a sample resume version through **Edit**, then choose **Open PDF** on the application row to see the exact linked file.

### Live browser results

In a live Chromium rehearsal with a Clerk development account, saving the stage change from Assessment to Interview returned `200` and removed the row from the active Assessment results. **Clear filters** reset the search text, Type, Stage, and Status. Both sample rows returned, and the edited row stayed at Interview after refresh. The linked resume version also persisted after refresh. Its preview and download matched the original sample PDF byte for byte.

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

On December 17, 2026, a fresh Windows checkout with Node.js 24 passed the locked install, all 12 tests, lint, Prettier, and the build with a Clerk development publishable key. A browser check of that build used a disposable MongoDB database and two Clerk development accounts. Account A could save and edit applications, clear all filters, and refresh to see the saved stage. Account B's empty application list stayed separate from Account A's records.

### Windows build recovery

If Vite reports `Cannot find native binding` on Windows x64 after installation, restore the Rolldown binding using the version in the lockfile. Run these PowerShell commands in the checkout root. [Rolldown troubleshooting](https://github.com/rolldown/rolldown/blob/main/docs/guide/troubleshooting.md)

```powershell
$version = node -p "require('./package-lock.json').packages['node_modules/rolldown'].version"
npm.cmd install --no-save --include=optional "@rolldown/binding-win32-x64-msvc@$version"
npm.cmd run build
```

## Code0 development log

### 1. Resume ownership review · December 17, 2026

**What I asked.** Trace resume ownership in the application edit and PDF download routes, identify the relevant tests, and explain what happens when Account B submits Account A's resume ID.

**What Code0 found.** The edit route checks the selected resume against the signed-in user, then scopes the application update to that same user. The download route checks the resume ID and the verified user ID before serving the PDF. Both routes return `404` when B submits A's resume ID. Code0 suggested checking the resume picker and confirming that a denied edit keeps B's existing link.

**What I independently verified.** I ran the two focused tests in `server/app.test.js` from the project root. My terminal reported **2 passed, 0 failed**. B could attach and download its own resume. B's attempt to attach A's resume returned `404` and preserved the existing link and status. B's download request for A's resume returned `404` with a JSON error. An owned PDF was served successfully, and a signed-out request returned `401`.

**What I clarified.** The server generates filenames with `randomUUID()`, while the download check validates the UUID-shaped filename and `.pdf` suffix. The file-serving callback maps file errors with `statusCode === 404` to **Resume not found** and forwards other errors to the central handler. The focused tests verify API behavior. The live walkthrough above covers the browser picker and the end-to-end flow.

**Outcome.** The review and tests confirmed the ownership checks as implemented.

**CodeZero evidence.** [Review prompt](docs/code0/ownership-prompt.jpg) · [Route findings](docs/code0/ownership-routes.jpg) · [Test coverage and verification advice](docs/code0/ownership-findings.jpg)

### 2. Resume upload validation and cleanup · December 17, 2026

**What I asked.** Trace `POST /api/resumes` from Clerk session verification through Multer, file checks, filename generation, and the MongoDB insert. Identify the size-boundary and cleanup tests.

**What Code0 found.** Express checks the session before parsing the upload. Multer applies the 5 MiB limit, the route checks the `%PDF-` signature, and the server creates the file under a generated name. If the database insert fails, the route attempts to remove the file and rethrows the original error. Code0 pointed me to the size-boundary and cleanup tests.

**What I independently verified.** I ran four focused upload tests and got **4 passed, 0 failed**. The tests verified the stored bytes and generated filename, rejection of a renamed text file, acceptance at exactly 5 MiB, rejection one byte over the limit, and removal of the file after a simulated insert failure.

**What I corrected.** The oversized fixture starts with a valid PDF signature, so it confirms the size limit for that fixture. The renamed text file is a separate test. The simulated insert failure verifies successful cleanup. The cleanup-error log belongs to a different branch where file removal itself fails. The server also creates the private uploads directory at startup.

**Outcome.** The focused tests confirmed the upload limits and cleanup behavior described above.

**CodeZero evidence.** [Review prompt](docs/code0/upload-prompt.jpg) · [Cleanup findings](docs/code0/upload-cleanup.jpg) · [Test references and claims to verify](docs/code0/upload-test-findings.jpg) · [Redacted transcript of my four-test terminal run](docs/code0/upload-terminal.txt)

### 3. Private PDF downloads · December 17, 2026

**What I asked.** Trace the private download from React through the authenticated Express route to the stored PDF. Identify the ownership checks, response headers, and preview cleanup to verify.

**What Code0 found.** Express scopes the resume lookup to the verified Clerk user before serving a file. React creates a temporary browser URL for the authenticated response and revokes it when the preview closes. Code0 suggested checking that the preview and download match the uploaded PDF and that the preview URL is released.

**Verification run by Codex.** After I ran the Code0 review, Codex reran the focused server integration test in `server/app.test.js` and got **1 passed, 0 failed**. In a live run with two Clerk development accounts, A opened the exact resume version linked to its application and B opened its own resume. Both downloads returned `200` and matched their respective sample PDFs byte for byte. B's request for A's known resume ID returned `404` with a JSON error. A signed-out request returned `401`.

**Outcome.** The review and test runs confirmed that each account could open its own PDF and that the API denied cross-account access. Codex also checked that both preview URLs stopped resolving after the dialogs closed.

**CodeZero evidence.** [Download review and verification advice](docs/code0/download-findings.jpg)

### 4. Application search and filters · December 17, 2026

**What I asked.** Trace the application list from the authenticated API request through React search and filters. Explain how the filters combine, how they reset, and what happens when a saved edit changes whether a row matches.

**What Code0 found.** Search trims surrounding spaces and matches part of the company or role without regard to case. Each active Type, Stage, and Status filter must also match. Clear filters resets all four inputs. After the API confirms an edit, React replaces the saved row and recalculates the visible list. Code0 flagged that the automated client tests exercise the filter function and leave browser interactions uncovered.

**Verification run by Codex.** After I ran the Code0 review, Codex checked that the list query in `server/routes/applications.js` uses the verified user ID before React filters any rows. The focused filter tests finished with **2 passed, 0 failed** and the full suite finished with **12 passed, 0 failed**, including the account-scoped list test.

**Outcome.** The automated checks verified the filter function and the API. Codex also ran the live browser walkthrough above and verified that a saved edit removes the row from the active filter, Clear filters resets all four controls, and the updated stage remains after refresh.

**CodeZero evidence.** [Review prompt](docs/code0/filters-prompt.jpg) · [Filter findings](docs/code0/filters-findings.jpg) · [Coverage notes](docs/code0/filters-coverage.jpg) · [Focused terminal output](docs/code0/filters-terminal.txt)

## Known limitations

Deletion is a planned feature. Local file storage suits local development and demos. An ephemeral hosting disk can lose uploads on redeploy, so a hosted version would use persistent object storage. The dashboard loads each user's full application list and filters it in the browser. Browser sign-in requires a configured Clerk development instance.

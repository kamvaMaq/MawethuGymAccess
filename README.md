# Mawethu Gym Access

ASP.NET Core MVC with SQLite for gym operations, plus a React and TypeScript front end for the public landing page and optional staff face scanner.

## Run locally

Requirements: .NET 10 SDK and Node.js 22 or newer.

```powershell
npm install
npm run build
dotnet run
```

The frontend build writes its bundles to `wwwroot/app` and the face-detection model files to `wwwroot/models/face`. Run `npm run build` again after changing files under `src`.

## Staff-controlled face enrollment and check-in

Face enrollment is never part of member self-registration. Staff first save a member, then the app opens the staff-only enrollment screen for that Member ID. Staff explain the biometric privacy notice, record the member's explicit optional consent, and only then start the workstation camera. The member positions their face; the browser checks for one centered face, suitable lighting and image quality. Staff capture the face and save the generated 128-value face-api.js recognition descriptor.

The live photograph is processed in the staff browser and is not uploaded or persisted. The descriptor is encrypted using ASP.NET Core Data Protection before it is stored against the existing Member ID. A consent audit record stores grant/withdrawal, UTC time, staff ID and privacy-notice version. Staff may retake or replace a template, or withdraw consent and delete the template. Members who decline can still register and use manual check-in.

For check-in, staff open **Face check-in** and click **Start Face Scan**. Once one face passes the position, lighting and quality checks, the browser generates a descriptor and the server matches it against consented templates. The server verifies membership validity and prevents a second face check-in on the same UTC day. The page shows the current scan image temporarily alongside the matched member and result; it is not stored. The flow has no liveness or spoof detection and is a convenience, not proof of identity.

Camera access requires HTTPS or localhost. The existing `@vladmandic/face-api` package and its model files provide face detection and recognition; no external recognition service is used.

Portal page URLs use neutral paths such as `/login`, `/dashboard`, `/overview`, `/account`, `/roster` and `/scan`; they are not encrypted. Internal staff/API endpoints retain their existing routes. These neutral URLs are not a security boundary: server-side role checks remain required.

## Deploy to Render

Deploy this repository as a Blueprint using `render.yaml`. The Docker build compiles the React/TypeScript UI and bundles the face-detection models before publishing the .NET 10 app. The Blueprint uses a persistent disk at `/var/data` for the SQLite database and Data Protection keys; keep both on persistent storage so saved face templates remain readable after restarts. The disk requires a paid Render web service plan.

The app applies EF Core migrations at startup in every environment. Render's forwarded HTTPS protocol is enabled by the Blueprint so camera access continues to work behind Render's TLS-terminating proxy. For other hosting providers, set `TRUST_FORWARDED_HEADERS=true` only when the app is behind a trusted reverse proxy.

## One-time admin recovery

Use this only when no administrator can sign in. Generate a fresh 32-byte random hexadecimal token locally and add it to the Render service as the `ADMIN_RECOVERY_TOKEN` secret environment variable. Do not commit the token or send it in chat. After deployment, open `/recover-admin` over HTTPS, enter the token, the new administrator's name and email, and a password of at least 12 characters. The email becomes the login username.

The endpoint is unavailable unless a valid 64-character hexadecimal token is configured, is limited to five requests per IP every 15 minutes, and consumes the token atomically on successful account creation. The database stores only its SHA-256 hash. Remove `ADMIN_RECOVERY_TOKEN` from Render after recovery; the token is also permanently marked as used. To perform a later recovery, generate a different token.

In PowerShell, generate a token without saving it to the repository:

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$token = [BitConverter]::ToString($bytes).Replace("-", "").ToLowerInvariant()
$rng.Dispose()
$token
```

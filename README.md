# Mawethu Gym Access

ASP.NET Core MVC with SQLite for gym operations, plus a React and TypeScript front end for the public landing page and optional staff face scanner.

## Run locally

Requirements: .NET 11 SDK and Node.js 22 or newer.

```powershell
npm install
npm run build
dotnet run
```

The frontend build writes its bundles to `wwwroot/app` and the face-detection model files to `wwwroot/models/face`. Run `npm run build` again after changing files under `src`.

## Optional face check-in

Staff can open **Face check-in** from the staff dashboard. Members must be actively enrolled by staff after explicitly agreeing to this optional feature. Camera frames are processed in the browser; the saved face template is encrypted in the SQLite database. Staff can delete a member's saved template from the enrollment screen. Manual check-in remains available.

Camera access requires HTTPS or localhost. This face-matching flow does not provide liveness or spoof detection, so it should be treated as a convenience feature and not as proof of identity.

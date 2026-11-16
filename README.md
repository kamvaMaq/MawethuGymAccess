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

## Optional face check-in

Staff can capture three guided face views during registration only after the member explicitly agrees. Face check-in is optional: staff can register members who decline without collecting biometric data. Members must be actively enrolled to use the feature. Camera frames are processed in the browser; the averaged face template is encrypted in the SQLite database. Staff can delete a member's saved template from the enrollment screen. Manual check-in remains available.

Camera access requires HTTPS or localhost. This face-matching flow does not provide liveness or spoof detection, so it should be treated as a convenience feature and not as proof of identity.

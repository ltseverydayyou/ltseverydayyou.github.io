# Dungeon Windows app

The ltseverydayyou Hub Windows app loads the live Dungeon from GitLab Pages.

Run a GitLab pipeline on `main` with `PUBLISH_WINDOWS=1` to build and publish the self-contained x64 EXE. The Windows runner verifies release selection and checksum metadata, creates the profile icon, and runs `dotnet publish`. The Linux publish job uploads the EXE, SHA-256 checksum and size metadata to the package registry and publishes `dungeon-windows-v1.1.2`.

The app checks published GitLab Windows releases, ignores older, upcoming and prerelease builds, and compares the installed EXE against the published checksum before offering the release page.

Microsoft Edge WebView2 Runtime is required. App data and crash logs remain under `%LOCALAPPDATA%/ltseverydayyou Hub`.

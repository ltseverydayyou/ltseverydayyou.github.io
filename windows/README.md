# Dungeon Windows app

The ltseverydayyou Hub Windows app loads the live Dungeon from GitHub Pages.

Build the self-contained Windows x64 executable with dotnet publish. Publish it under a dungeon-windows-vX.Y.Z tag on GitHub Releases with its checksum and size metadata.

The app checks published GitHub Windows releases, ignores older, upcoming and prerelease builds, and compares the installed EXE against the published checksum before offering the release page.

Microsoft Edge WebView2 Runtime is required. App data and crash logs remain under `%LOCALAPPDATA%/ltseverydayyou Hub`.

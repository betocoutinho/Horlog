# Code Signing Policy

Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

## Purpose

This document describes the code signing policy for the **Horlog** open-source desktop application (`https://github.com/betocoutinho/Horlog`).

## Build and Signing Process

- All official Windows release installers (`Horlog-Setup-*-win-x64.exe`) are built automatically from the public GitHub repository via GitHub Actions (`.github/workflows/release.yml`) when a version tag (`v*`) is pushed.
- Only artifacts produced directly by the official GitHub Actions workflow are submitted to SignPath for code signing.
- Signed binaries are published exclusively through GitHub Releases at `https://github.com/betocoutinho/Horlog/releases`.

## Team Roles

- **Committers / Maintainers:** `betocoutinho`
- **Reviewers & Approvers:** `betocoutinho`

## Privacy Policy

**Horlog** is a 100% local-first desktop application:

- All project, SAP RICEFW, phase, activity, and time entry data is stored exclusively in a local SQLite database file on the user's machine.
- The application does **not** transmit personal data, usage analytics, or telemetry to any external server.
- No third-party tracking services are used.

# Security Policy

## Security & Privacy Architecture

FileNest is designed around local-first, ephemeral file processing:

- **Upload Validation:** Files are checked against endpoint-specific extension allowlists, streamed chunk size limits (`FILENEST_MAX_FILE_SIZE_MB`), and magic-byte signatures (`backend/app/core/security.py`).
- **Path & Filename Safety:** Uploaded filenames are sanitized (stripping traversal segments, control characters, and Windows reserved device names), and artifact lookups enforce strict directory containment (`ensure_within_dir`) and 32-char hex IDs.
- **ZIP Safety:** Archive inspection and extraction enforce max entry count (`100`), uncompressed size limits (`120 MB`), compression-ratio guards (`100:1` above `1 MiB`), UNIX symlink blocking, Windows drive/traversal stripping, and streamed extraction.
- **Ephemeral Storage:** Processing runs in isolated temporary directories cleaned up immediately on exit, and generated artifacts expire automatically after `FILENEST_ARTIFACT_TTL_MINUTES` (default `30` minutes).
- **No Content Persistence:** Dashboard history in SQLite records operation metadata only—never raw document bytes or extracted text.

See [docs/SECURITY_LIMITATIONS.md](docs/SECURITY_LIMITATIONS.md) for documented threat boundaries and operational assumptions.

## Reporting a Vulnerability

If you discover a security vulnerability in FileNest, please **do not** open a public GitHub issue with exploit details. Instead, contact the repository maintainer privately via GitHub Security Advisories or email listed on the profile.

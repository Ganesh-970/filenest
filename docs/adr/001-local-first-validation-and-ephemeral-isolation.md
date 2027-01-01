# ADR-001: Local-First Upload Validation and Ephemeral Artifact Isolation

- **Status:** Accepted
- **Date:** 2027-01-01
- **Scope:** `backend/app/core/security.py`, `backend/app/core/storage.py`, `backend/app/services/artifact_service.py`

## Context

FileNest processes untrusted user files across multiple formats (PDF, raster images, Office Open XML documents, Markdown/text, and ZIP archives). A file-productivity API faces four primary failure and abuse vectors:

1. **Extension spoofing & malformed payloads** (e.g., uploading an executable renamed to `.pdf` or `.zip`).
2. **Path traversal & OS reserved filenames** (e.g., `../../etc/passwd` or Windows device stems like `CON`, `NUL`, `COM1`).
3. **Unbounded memory/disk growth** from large uploads, ZIP bombs, or orphaned generated outputs.
4. **Accidental persistence of sensitive user document contents** in application logs or history databases.

## Decision

1. **Streamed Size + Magic-Byte Validation (`read_validated_upload`)**
   - Enforce extension allowlists per endpoint before reading chunks.
   - Read uploads in 1 MiB chunks and abort immediately with HTTP `413` when exceeding `FILENEST_MAX_FILE_SIZE_MB`.
   - Validate file headers (`%PDF-`, PNG/JPEG/WEBP/GIF/BMP/TIFF signatures, `PK\x03\x04` + `[Content_Types].xml` for OOXML, ZIP header + `zipfile.ZipFile` structural check, null-byte rejection for text).
2. **Cross-Platform Filename & Path Containment**
   - Normalize filenames via `sanitize_filename()` (stripping control characters, directory prefixes, and prefixing Windows reserved device names).
   - Enforce `ensure_within_dir()` on all artifact reads and writes.
3. **Ephemeral Workspaces & TTL Artifacts**
   - Run intermediate file operations inside `temp_workspace()` context managers that always delete the temporary directory on exit.
   - Store generated downloads as UUID-hex `.bin` files with `.json` metadata sidecars, purged automatically after `FILENEST_ARTIFACT_TTL_MINUTES` (default `30` minutes) and served with `X-Content-Type-Options: nosniff` and `Cache-Control: no-store`.
4. **Metadata-Only History**
   - Store job summaries (filenames, sizes, tool slug, timestamps) in SQLite without ever storing raw file bytes or extracted document text.

## Consequences

- **Positive:** Spoofed/oversized files fail fast with deterministic `400`/`413` errors; temp storage stays bounded; cross-platform path issues are prevented.
- **Trade-off:** Download links expire after `FILENEST_ARTIFACT_TTL_MINUTES`, so callers must download artifacts promptly after processing.

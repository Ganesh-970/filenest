# Security Limitations & Threat Boundaries

FileNest is designed as a **local-first, privacy-focused file productivity workspace**. While upload validation, archive safeguards, and ephemeral storage mitigate common web/file vulnerabilities, the following architectural boundaries and limitations apply:

## 1. Deployment & Authentication Model
- **Unauthenticated Local API:** FileNest does not enforce user authentication or multi-tenant isolation out of the box. It binds to `127.0.0.1` by default (`FILENEST_HOST`) for single-user desktop/local use.
- **Public Hosting Requirements:** If deployed to a shared network or public server, place FileNest behind a reverse proxy providing **TLS termination**, **authentication**, and **request rate limiting** (to prevent CPU/storage exhaustion from repeated uploads).

## 2. Artifact Access Model
- **Capability URLs:** Generated downloads use random 32-character hexadecimal UUID identifiers (`/api/files/{artifact_id}/download`) and automatically expire after `FILENEST_ARTIFACT_TTL_MINUTES` (default `30` minutes). Anyone possessing an active `artifact_id` before expiration can download that artifact.

## 3. In-Memory & Parser Attack Surface
- **In-Memory Processing:** Most file processors load validated uploads into memory up to `FILENEST_MAX_FILE_SIZE_MB` (default `50 MB`, or up to `FILENEST_MAX_BATCH_FILES` = `20` files in batch routes). High concurrent traffic on large files increases RAM usage proportionally.
- **Third-Party Native Parsers:** FileNest relies on `PyMuPDF`, `Pillow`, `python-docx`, `python-pptx`, `openpyxl`, `ReportLab`, and optionally `LibreOffice` headless. Malformed documents that pass magic-byte header validation could still trigger parser bugs or memory spikes inside those libraries.
- **SVG Export / HTML Inputs:** Markdown-to-PDF and SVG outputs should not be embedded into untrusted third-party origins without Content-Security-Policy (CSP) isolation.

## 4. Archive (ZIP) Security Boundaries
- **Enforced Limits:** `zip_ops.py` caps archives at `100` entries (`MAX_ZIP_ENTRIES`), `120 MB` uncompressed output (`MAX_TOTAL_UNCOMPRESSED_BYTES`), and `100:1` compression ratio above `1 MiB` (`MAX_COMPRESSION_RATIO`), blocks UNIX symbolic links (`S_ISLNK`), strips Windows drive letters and `..` traversal segments, and streams single-entry extraction in `64 KiB` chunks.
- **Nested & Encrypted Archives:** Nested archive files (`.zip`, `.tar`, `.gz`, `.7z`, `.rar`) are flagged in inspection metadata (`contains_nested_archives`) and are **not** recursively extracted. Password-protected (encrypted) ZIP entries cannot be extracted through the browser utility endpoint.
- **Entry Name Normalization vs. Rejection:** `safe_zip_entry_name` neutralizes leading slashes, drive prefixes, and `..` segments into safe relative paths rather than failing inspection; duplicate entry names inside uploaded archives are flagged via `duplicate_count`.

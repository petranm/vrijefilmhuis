# Security Specification — Het Vrije Filmhuis Theater

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every path not explicitly matched is denied (`allow read, write: if false;`).
2. **Public Catalog Scoping (`visibility == 'public'`)**: List queries on `vrijefilmhuis_films` and `vrijefilmhuis_platforms` explicitly require `resource.data.visibility == 'public'` so rules never allow blanket unconditioned reads.
3. **Verified Identity & Ownership**: Creating a film or platform requires a verified authenticated user (`request.auth != null && request.auth.token.email_verified == true`) and `incoming().ownerId == request.auth.uid`. `ownerId` and `id` are immutable after creation.
4. **Strict Schema & Size Caps**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), all strings have bounded `.size()`, `tags` and `tagsLower` arrays are capped at 30 items with first-element string/length validation, and `updatedAt == request.time` is strictly enforced.
5. **Action-Based Updates**: Updates are strictly split into named actions (`fullEdit`, `availabilityCheck`, `tagUpdate`) using `affectedKeys().hasOnly(...)` wrapped inside `isValidFilm` / `isValidPlatform`.
6. **Zero PII Exposure**: Neither `vrijefilmhuis_films` nor `vrijefilmhuis_platforms` stores emails, phone numbers, or user profiles. `admins/{adminId}` is readable only by the matching admin and never writable from clients.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Film Create**: `POST /vrijefilmhuis_films/test_film` with `auth = null`.
2. **Unverified Email Create**: Create film with `auth.token.email_verified = false`.
3. **Identity Spoofing on Create**: Create film with `ownerId: "victim_uid"` while authenticated as `"attacker_uid"`.
4. **Shadow / Ghost Field Injection**: Create film containing extra key `isAdmin: true` or `verified: true`.
5. **Path ID Poisoning**: Create film at `/vrijefilmhuis_films/bad$id!!with spaces` or >128 chars.
6. **Denial-of-Wallet Oversized Description**: Create film with `description` length 5000 (>4000).
7. **Unbounded Tag Array**: Update film with `tags` containing 35 elements (>30).
8. **Client-Spoofed Timestamp**: Create or update film with `updatedAt` set to a past timestamp instead of `request.time`.
9. **Owner Hijack on Update**: Update an existing film changing `ownerId` from original owner to attacker UID.
10. **Non-Owner Unauthorized Metadata Edit**: Verified non-admin user tries to modify `title` or `directUrl` on another user's film (only `availabilityCheck` or `tagUpdate` allowed for non-owners).
11. **Admin Spoofing Without Verification**: Email matches admin email, but `email_verified == false`.
12. **Self-Promotion to Admins Collection**: Client tries to write `/admins/{attackerUid}` with `{ role: "admin" }`.

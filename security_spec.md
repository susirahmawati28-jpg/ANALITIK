# Security Specification & Payload-First TDD (Phase 0)

## 1. Data Invariants
1. **Strict Ownership**: Every document in `business_profiles`, `decision_cases`, `uploaded_files`, `data_analysis_results`, `diagnosis_results`, `decision_alternatives`, `risk_assessments`, `evaluation_criteria`, `evaluation_results`, `recommendations`, `action_plans`, and `agent_runs` MUST carry `ownerUid == request.auth.uid`.
2. **PII Isolation (`profiles`)**: `/profiles/{userId}` can only be read (`get`), created, updated, or deleted when `userId == request.auth.uid` and `request.auth.token.email_verified == true`. `allow list` is strictly disabled (`false`).
3. **Immutable Ownership & Creation Timestamps**: `ownerUid`, `uid`, `caseId`, and `createdAt` cannot be modified on update. `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
4. **Relational Integrity (`caseId`)**: Child documents referencing a `caseId` must verify via `exists()` / `get()` on create that the parent `/decision_cases/$(incoming().caseId)` exists and belongs to `request.auth.uid`.
5. **Bounded Strings & Arrays**: All strings and arrays are explicitly bounded to prevent resource exhaustion and shadow-field injection via `keys().hasAll(...)` and `keys().hasOnly(...)`.

## 2. The "Dirty Dozen" Attack Payloads
1. Unauthenticated read/write to `/decision_cases/case-1` -> `PERMISSION_DENIED`.
2. Unverified email user (`email_verified: false`) attempting create in `/profiles/uid1` -> `PERMISSION_DENIED`.
3. Cross-user read (`get` or `list` without `ownerUid` match) on `/decision_cases` -> `PERMISSION_DENIED`.
4. Identity spoofing: `ownerUid` set to another user's UID on `create` -> `PERMISSION_DENIED`.
5. Shadow field injection: adding `isAdmin: true` or `extraField: 123` on `create` -> `PERMISSION_DENIED`.
6. Ghost key update: updating `ownerUid` or `createdAt` on an existing `decision_cases` doc -> `PERMISSION_DENIED`.
7. Malicious path ID poisoning: 200-character ID or invalid characters `../admin` in `{caseId}` -> `PERMISSION_DENIED`.
8. Oversized string payload (e.g., 5000 chars in `title`) -> `PERMISSION_DENIED`.
9. Unbounded array payload (`previewRows` > 30 items or `criteria` > 20 items) -> `PERMISSION_DENIED`.
10. Client-forged timestamp (`createdAt` != `request.time`) -> `PERMISSION_DENIED`.
11. Orphaned child document: creating `diagnosis_results` pointing to a `caseId` owned by another user -> `PERMISSION_DENIED`.
12. Terminal state bypass: updating a `recommendations` doc with `approvalStatus: 'approved'` from client after approval lock without allowed revision transition -> controlled via `affectedKeys().hasOnly(...)` and explicit status rules.

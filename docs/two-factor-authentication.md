# Two-Factor Authentication (TOTP)

Neo4flix protects accounts with **Time-based One-Time Passwords (TOTP)**, the same standard used by Google Authenticator, Authy, 1Password, and Microsoft Authenticator. A login requires two independent proofs:

1. **Something you know** — the account password.
2. **Something you have** — a 6-digit code generated on your phone (or one of 8 single-use recovery codes).

This document explains the end-to-end flow, the security properties, the HTTP contract, and the core implementation in `user-service`, `api-gateway`, and the Angular frontend.

---

## 1. How TOTP works

TOTP is defined by **RFC 6238** and builds on **HMAC (RFC 2104)**.

```
shared secret  +  current time counter  ──►  HMAC-SHA1  ──►  dynamic truncation  ──►  6-digit code
```

Concretely, both the authenticator app and the server do the same computation:

```
step   = floor(unixSeconds / 30)
digest = HMAC-SHA1(key = Base32Decode(secret), message = 8-byte big-endian(step))
offset = digest[lastByte] & 0x0F
binary = ((digest[offset]   & 0x7F) << 24)
       | ((digest[offset+1] & 0xFF) << 16)
       | ((digest[offset+2] & 0xFF) << 8)
       |  (digest[offset+3] & 0xFF)
code   = binary mod 1_000_000, zero-padded to 6 digits
```

Key properties that make this safe:

* The secret never leaves the server during login; the phone and server derive the same code independently.
* A new code appears every **30 seconds**. A stolen code is useless almost immediately.
* The server accepts only the **current step ±1** (a 3-step / 90-second window) to tolerate small clock drift between phone and server.
* The server remembers the **last accepted step** on the user record, so replaying a code that already worked is rejected.
* The secret is **encrypted at rest** with AES-256-GCM; only a ciphertext is stored in Neo4j.

### Enrollment URI and QR code

Authenticator apps import an account from an `otpauth://` URI:

```
otpauth://totp/Neo4flix:alice@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Neo4flix&algorithm=SHA1&digits=6&period=30
```

The backend returns this URI and a PNG QR code encoding it. The user scans the QR (or types the Base32 secret) and confirms a generated code to prove possession.

---

## 2. End-to-end flows

### 2.1 Enrollment (signed-in user)

```
Angular /account/security
   │  POST /users/me/2fa/setup                (Bearer access token)
   ▼
TwoFactorService.setup
   │  1. generate 160-bit random secret (Base32)
   │  2. encrypt secret with AES-256-GCM → store on (:User).twoFactorSecret
   │  3. build otpauth URI + QR PNG
   ▼
{ secret, otpauthUri, qrCode }
   │
   │  user scans QR, enters 6-digit code
   │  POST /users/me/2fa/enable { code }
   ▼
TwoFactorService.enable
   │  1. decrypt stored secret
   │  2. verify TOTP code within ±1 step
   │  3. set twoFactorEnabled = true, twoFactorLastUsedStep = step
   │  4. generate 8 recovery codes, store only BCrypt hashes
   ▼
{ recoveryCodes: [ "ABCDE-12345", ... ] }   ← shown once, never again
```

### 2.2 Login with 2FA enabled

```
POST /users/auth/login { email, password }
   │
   ▼
AuthService.authenticate        ← password verified (BCrypt), account enabled
   │
   ├── 2FA disabled ──► { token, tokenType, expiresIn }          (access JWT)
   │
   └── 2FA enabled  ──► { twoFactorRequired: true,
   │                      challengeToken }      (purpose="2fa", 5 min, no role)
   │
   │  user reads code from authenticator app (or a recovery code)
   │  POST /users/auth/2fa/verify { challengeToken, code }        (public route)
   ▼
AuthController.verifyTwoFactor
   │  1. parse challengeToken → may only have purpose="2fa"
   │  2. TwoFactorService.verifyLogin(userId, code)
   │       • try TOTP within ±1 step, rejecting step <= lastUsedStep
   │       • otherwise try an unused recovery code (removed when used)
   │  3. issue the real access JWT
   ▼
{ token, tokenType, expiresIn }
```

### 2.3 Disabling

```
POST /users/me/2fa/disable { password, code }
   │  password must match the BCrypt hash
   │  and the second factor must be valid (TOTP or recovery code)
   ▼
204 No Content  → secret, step and recovery hashes cleared
```

---

## 3. Security model

| Concern | Mitigation |
| --- | --- |
| Password-only login bypass | A 2FA account never receives an access token from `/users/auth/login`; only a challenge token. |
| Challenge token abuse | Challenge JWT has `purpose="2fa"`, no `role` claim, 5-minute lifetime, and is rejected by `JwtAuthFilter` in every service and by `JwtGatewayFilter`. |
| Replay of a TOTP code | `twoFactorLastUsedStep` is stored; codes at or below the last accepted step are refused. |
| Recovery code brute force / reuse | 10-char codes (~50 bits of entropy), stored as BCrypt hashes, deleted from the account the moment they are used. |
| Secret theft from the database | `twoFactorSecret` is AES-256-GCM encrypted (`SecretCipher`), with a fresh random 96-bit IV on every write. |
| Brute-forcing login codes | A challenge token expires after 5 minutes and a TOTP code is only valid for at most 3 time steps; there is currently no per-user rate limit on `/users/auth/2fa/verify`, so add one at the gateway or with a counter if brute-force resistance is required. |
| Enrollment hijack | `/users/me/2fa/*` requires a valid access token; `/users/auth/2fa/verify` is the only public 2FA endpoint. |
| Accidental lockout | 8 recovery codes; disabling requires both password and a valid factor. |

The security-relevant configuration lives in `backend/user-service/src/main/resources/application.yaml`:

```yaml
jwt:
  secret: ${JWT_SECRET}                 # also signs 2FA challenge tokens
  expiration-minutes: ${JWT_EXPIRATION_MINUTES}

two-factor:
  issuer: ${TWO_FACTOR_ISSUER:Neo4flix}
  encryption-key: ${TWO_FACTOR_ENCRYPTION_KEY:${JWT_SECRET}}
```

`TWO_FACTOR_ENCRYPTION_KEY` must be at least 32 bytes. Set it to a value distinct from `JWT_SECRET` in production; changing it invalidates existing enrollments because stored secrets can no longer be decrypted.

---

## 4. HTTP API

All routes except `/users/auth/*` require `Authorization: Bearer <access-token>`.

| Method & path | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /users/auth/2fa/verify` | `{"challengeToken":"…","code":"123456"}` | `200` `TokenResponse` | `400` validation, `401` bad/expired challenge or code |
| `POST /users/me/2fa/setup` | — | `200` `{secret, otpauthUri, qrCode}` | `409` already enabled |
| `POST /users/me/2fa/enable` | `{"code":"123456"}` | `200` `{recoveryCodes:[…]}` | `400` setup missing/invalid code, `409` already enabled |
| `POST /users/me/2fa/disable` | `{"password":"…","code":"…"}` | `204` | `400` wrong password/code, `409` not enabled |

`GET /users/me` now includes `"twoFactorEnabled": true|false`.

Example login when 2FA is enabled:

```http
POST /users/auth/login
Content-Type: application/json

{"email":"ada@example.com","password":"Example-Password9"}
```

```json
{"twoFactorRequired":true,"challengeToken":"eyJhbGciOiJIUzI1NiJ9..."}
```

```http
POST /users/auth/2fa/verify
Content-Type: application/json

{"challengeToken":"eyJhbGciOiJIUzI1NiJ9...","code":"123456"}
```

```json
{"token":"eyJhbGciOiJIUzI1NiJ9...","tokenType":"Bearer","expiresIn":7200}
```

---

## 5. Core implementation

### 5.1 `TotpService` — RFC 6238 algorithm

`backend/user-service/src/main/java/com/neo4flix/user_service/security/TotpService.java`

```java
public String code(String secret, long step) {
    Mac mac = Mac.getInstance("HmacSHA1");
    mac.init(new SecretKeySpec(base32Decode(secret), "HmacSHA1"));
    byte[] hash = mac.doFinal(ByteBuffer.allocate(8).putLong(step).array());
    int offset = hash[hash.length - 1] & 0x0f;
    int binary = ((hash[offset] & 0x7f) << 24)
            | ((hash[offset + 1] & 0xff) << 16)
            | ((hash[offset + 2] & 0xff) << 8)
            | (hash[offset + 3] & 0xff);
    int otp = binary % 1_000_000;
    return String.format(Locale.ROOT, "%06d", otp);
}

public Optional<Long> verify(String secret, String code, Long lastUsedStep) {
    if (secret == null || code == null || !code.matches("\\d{6}")) return Optional.empty();
    long current = currentStep(Instant.now());
    for (long step = current - WINDOW; step <= current + WINDOW; step++) {
        if (lastUsedStep != null && step <= lastUsedStep) continue;   // replay protection
        String expected = code(secret, step);
        if (MessageDigest.isEqual(expected.getBytes(UTF_8), code.getBytes(UTF_8))) {
            return Optional.of(step);
        }
    }
    return Optional.empty();
}

public long currentStep(Instant time) {
    return Math.floorDiv(time.getEpochSecond(), PERIOD_SECONDS);      // PERIOD_SECONDS = 30
}
```

Notes:

* `base32Decode`/`base32Encode` implement RFC 4648 Base32 (the format authenticator apps exchange via QR/otpauth).
* `MessageDigest.isEqual` gives constant-time comparison.
* `WINDOW = 1` allows the previous, current and next 30-second step.
* `verify` returns the matched **step**, not a boolean, so callers can persist `twoFactorLastUsedStep`.
* `otpauthUri` builds the enrollment URI with `algorithm=SHA1&digits=6&period=30`.

### 5.2 `SecretCipher` — encryption at rest

`backend/user-service/src/main/java/com/neo4flix/user_service/security/SecretCipher.java`

```java
public String encrypt(String plaintext) {
    byte[] iv = new byte[IV_BYTES];                 // 12-byte GCM nonce
    random.nextBytes(iv);
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
    byte[] encrypted = cipher.doFinal(plaintext.getBytes(UTF_8));
    return PREFIX + Base64.getEncoder().encodeToString(iv) + ":"
           + Base64.getEncoder().encodeToString(encrypted);
}
```

* The configured key is hashed with SHA-256 to a 32-byte AES key.
* Stored format: `enc:v1:<base64(iv)>:<base64(ciphertext+tag)>`.
* A fresh IV per encryption means identical secrets produce different ciphertexts. Legacy plaintext values (no `enc:v1:` prefix) still decrypt for backwards compatibility.

### 5.3 `QrCodeService` — enrollment QR

`backend/user-service/src/main/java/com/neo4flix/user_service/security/QrCodeService.java` uses ZXing (`com.google.zxing:core:3.5.3`) to encode the `otpauth://` URI into a 240×240 black/white matrix and render it as a PNG data URI (`data:image/png;base64,...`). That lets the Angular page display the QR without any third-party image or QR script.

### 5.4 `TwoFactorService` — the state machine

`backend/user-service/src/main/java/com/neo4flix/user_service/service/TwoFactorService.java`

* **`setup(userId)`** — rejects if already enabled, generates a secret with `totp.generateSecret()` (20 random bytes → 32 Base32 chars), stores `cipher.encrypt(secret)` and clears any stale step, then returns `{secret, otpauthUri, qrCode}`.
* **`enable(userId, code)`** — requires a pending secret, validates the TOTP code, flips `twoFactorEnabled`, records the step, creates 8 recovery codes (`XXXXX-XXXXX` from a 32-char ambiguous-free alphabet), and stores **only** `encoder.encode(code)` (BCrypt) hashes. Plaintext codes are returned once in the response and never persisted.
* **`verifyLogin(userId, code)`** — requires 2FA already enabled; tries TOTP first and falls back to checking each BCrypt recovery hash. On a recovery-code match, that hash is removed from the list before saving the user.
* **`disable(userId, password, code)`** — checks `encoder.matches(password, passwordHash)` **and** a valid TOTP/recovery code, then clears `twoFactorEnabled`, `twoFactorSecret`, `twoFactorLastUsedStep` and recovery hashes.

Recovery-code normalization (`normalizeRecoveryCode`) uppercases and strips non-alphanumerics, so `abcde-12345` and `ABCDE12345` both match.

### 5.5 JWT challenge tokens

`backend/user-service/src/main/java/com/neo4flix/user_service/security/JwtService.java`

```java
public static final String PURPOSE_TWO_FACTOR = "2fa";

public String generateTwoFactorChallenge(User u) {
    Instant now = Instant.now();
    return Jwts.builder()
            .subject(u.getId())
            .claim("purpose", PURPOSE_TWO_FACTOR)
            .issuedAt(Date.from(now))
            .expiration(Date.from(now.plus(5, ChronoUnit.MINUTES)))
            .signWith(key)
            .compact();
}

public String parseTwoFactorChallenge(String token) {
    Claims c = parse(token);
    if (!PURPOSE_TWO_FACTOR.equals(c.get("purpose", String.class)) || c.getSubject() == null) {
        throw new IllegalArgumentException("Not a two-factor challenge token");
    }
    return c.getSubject();
}
```

The access token (`generate`) now carries `purpose: "access"` and a `role`. The challenge token intentionally has **no role claim** and only a 5-minute expiry. Two guards enforce separation:

* `JwtAuthFilter` in `user-service` ignores tokens whose `purpose` is `"2fa"`, so it can never populate the SecurityContext.
* `JwtGatewayFilter` in `api-gateway` applies the same rule (`"2fa".equals(c.get("purpose"))` → invalid) and only allows `/users/auth/2fa/verify` through the public-route list.

### 5.6 Login controller

`backend/user-service/src/main/java/com/neo4flix/user_service/controller/AuthController.java`

```java
@PostMapping("/auth/login")
public Object login(@Valid @RequestBody LoginRequest req) {
    User u = auth.authenticate(req);
    if (u.isTwoFactorEnabled()) {
        return new TwoFactorChallengeResponse(true, jwt.generateTwoFactorChallenge(u));
    }
    return new TokenResponse(jwt.generate(u), "Bearer", jwt.expiresInSeconds());
}

@PostMapping("/auth/2fa/verify")
public TokenResponse verifyTwoFactor(@Valid @RequestBody VerifyTwoFactorRequest req) {
    String userId;
    try {
        userId = jwt.parseTwoFactorChallenge(req.challengeToken());
    } catch (RuntimeException e) {
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid or expired challenge");
    }
    User u = twoFactor.verifyLogin(userId, req.code());
    return new TokenResponse(jwt.generate(u), "Bearer", jwt.expiresInSeconds());
}
```

### 5.7 Data model

`User` node (`User.java`) gained three properties:

```java
private boolean twoFactorEnabled;
private String twoFactorSecret;                      // AES-256-GCM ciphertext
private Long twoFactorLastUsedStep;                  // replay protection
private List<String> twoFactorRecoveryCodes = new ArrayList<>();  // BCrypt hashes
```

No database migration is required: Neo4j adds properties dynamically, and missing properties read as `false` / `null` / empty.

---

## 6. Frontend implementation

### 6.1 `AuthService`

`frontend/src/app/core/service/auth.service.ts`

* `login()` now returns a discriminated union:
  ```ts
  type LoginResult =
    | { kind: 'session'; user: UserProfile }
    | { kind: 'two-factor'; challengeToken: string };
  ```
  It posts to `/users/auth/login`; if the response contains `challengeToken`, no session token is saved and the caller enters the challenge state. Otherwise it loads `/users/me` and stores the token exactly as before.
* `verifyTwoFactor(challengeToken, code)` posts to `/users/auth/2fa/verify`, then loads `/users/me` with the new access token before saving it.
* `setupTwoFactor()`, `enableTwoFactor(code)` and `disableTwoFactor(password, code)` call the three authenticated management endpoints. `enable`/`disable` update the cached `twoFactorEnabled` flag via `markTwoFactor()`.

### 6.2 Login screen

`frontend/src/app/feature/auth/login.ts` + `login.html`

The same component renders two states:

1. **Password form** — email + password.
2. **Challenge form** (after `kind === 'two-factor'`) — shows the email, a code input, *Use a recovery code* toggle (switches `inputmode` from numeric to text), and *Use a different account*. On success it navigates to the validated `returnTo` or `/`.

Errors for `/users/auth/2fa/verify` map to "The verification code is invalid or has expired. Try again." in `http-error.ts`.

### 6.3 Account security page

`frontend/src/app/feature/account/two-factor-settings.ts` (+ `.html`, `.scss`), routed at `/account/security` and linked from the account menu (`site-header.html`).

States:

* **Off** — explanatory text + *Set up two-factor*.
* **Setup in progress** — QR image (`qrCode` data URI), manual Base32 secret, collapsible otpauth URI, 6-digit confirmation form.
* **Just enabled** — one-time recovery codes panel with *Copy codes* and *I have saved them*.
* **On** — status pill; *Turn off two-factor* expands a form requiring both password and a valid code.

### 6.4 Interceptor

`frontend/src/app/core/auth.interceptor.ts` treats only `/users/auth/login`, `/users/auth/register` and `/users/auth/2fa/verify` as public auth routes. That means:

* No bearer token is attached to the public verify call.
* A `401` from `/users/auth/2fa/verify` does **not** trigger session logout (there is no session yet).
* `/users/me/2fa/*` calls do carry the current access token and clear the session if it is rejected.

---

## 7. Testing

| Test file | Coverage |
| --- | --- |
| `user-service/.../TotpServiceSpec.groovy` | RFC 6238 vector (`287082` at t=59), ±1 window, replay rejection, malformed input, otpauth URI. |
| `user-service/.../SecretCipherSpec.groovy` | Round-trip, ciphertext differs per write, key length guard. |
| `user-service/.../TwoFactorServiceSpec.groovy` | Setup encryption/QR, enable + hashed recovery codes, recovery-code single use, replay rejection, disable requiring password + code. |
| `user-service/.../JwtServiceSpec.groovy` | Challenge token has `purpose=2fa`, 5-minute expiry, no role; access token rejected as challenge. |
| `api-gateway/.../JwtGatewayFilterSpec.groovy` | Challenge token rejected on protected routes; `/users/auth/2fa/verify` is public. |
| `frontend/.../auth.spec.ts` | Login challenge → verify → session; invalid code error; recovery-code toggle. |
| `frontend/.../two-factor-settings.spec.ts` | Setup QR + enable recovery codes; disable form submission and state update. |

Run them with:

```bash
cd backend && ./gradlew :user-service:test :api-gateway:test
cd frontend && npm test -- --watch=false
```

---

## 8. Operational notes

* **Clock drift:** the server accepts ±30 seconds around the current step. If users consistently fail, check server NTP sync.
* **Changing `TWO_FACTOR_ENCRYPTION_KEY`:** existing users cannot log in with TOTP until they re-enroll (their stored secret no longer decrypts). Disable 2FA for affected accounts with a direct database update if needed.
* **Lost phone:** sign in with one of the recovery codes; then disable and re-enroll from `/account/security`.
* **Adding 2FA to another service:** downstream services only need to keep ignoring `purpose="2fa"` tokens (they already verify the shared JWT secret and require a `role` claim). Access tokens remain unchanged, so no changes are needed in movie/rating/recommendation services.

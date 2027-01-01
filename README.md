# SnapCode

SnapCode is an iPhone coding-practice/development assistant for situations where AI help is authorized.

- iPhone: React Native + Expo 57 + TypeScript
- Camera: Expo Camera with 0.5× ultra-wide selection when available
- Automatic detection: local Apple Vision OCR on iOS
- Backend: Java 21 + Spring Boot 4.1.1
- AI: Gemini Interactions API (`gemini-3.8-flash` by default)
- Apple Watch integration: removed

## How it works

### Manual mode

1. Point the iPhone at a programming problem.
2. Capture 1–8 images.
3. Include additional visible files/views when needed.
4. Tap **Solve**.
5. The backend sends all images to Gemini as one problem.
6. The solution appears full-screen and can be copied.

### Auto Scan mode

Auto Scan keeps watching the camera locally without continuously calling Gemini.

1. The camera captures a low-quality scan frame about every 1.8 seconds.
2. Apple Vision OCR runs on the iPhone.
3. SnapCode checks whether the text looks like a programming problem.
4. A new problem must remain stable across two scans before it is accepted.
5. SnapCode captures a high-quality view.
6. If the visible screen changes substantially (for example, switching to another code file), the changed view is collected into the same problem session.
7. After the screen remains unchanged briefly, SnapCode sends the collected 1–8 views to the backend once.
8. Gemini returns the solution.
9. Auto Scan continues watching for a genuinely different problem.

This avoids making Gemini requests every few seconds.

## Backend

Requirements: Java 21 and Maven 3.9+.

```bash
cd backend
export GEMINI_API_KEY='YOUR_KEY'
mvn spring-boot:run
```

Health check:

```bash
curl http://localhost:8080/actuator/health
```

Example solve request:

```bash
curl -X POST http://localhost:8080/api/v1/solve \
  -F 'images=@question-1.jpg' \
  -F 'images=@question-2.jpg' \
  -F 'language=TypeScript' \
  -F 'responseMode=code-only'
```

The backend accepts at most 8 images per solve request.

## iPhone app

Requirements: Node 22.13+.

```bash
cd mobile
npm install
cp .env.example .env
```

Set `EXPO_PUBLIC_API_URL` to an address reachable by the phone.

Examples:

- LAN: `http://192.168.1.100:8080`
- Cloud Run: `https://snapcode-api-xxxxx.a.run.app`

Manual mode can still be developed with Expo tooling.

### Native build required for Auto Scan

Auto Scan uses the local Expo module at:

```text
mobile/modules/snapcode-vision-ocr
```

It calls Apple's Vision framework, so Auto Scan requires an iOS native development build and does not work inside Expo Go.

On a Mac:

```bash
cd mobile
npx expo prebuild --platform ios
open ios/*.xcworkspace
```

Build the **SnapCode iOS app only** in Xcode. No watchOS target is required.

## Automatic detection details

The detector is intentionally local-first:

```text
camera
  ↓
Apple Vision OCR
  ↓
programming-problem heuristic
  ↓
stable-screen verification
  ↓
collect unique visible views
  ↓
one Gemini solve request
```

The detector ignores small OCR differences, waits for a stable new prompt, and remembers the last solved problem so it does not repeatedly submit the same screen.

If separate source files are hidden behind tabs, the phone cannot see them until they are displayed. When you switch visible files while a problem session is being collected, SnapCode can add those changed views automatically.

## Gemini response behavior

Gemini reconstructs one problem from all supplied images. It preserves visible signatures, constraints, input/output formats, and existing code contracts.

When useful, it may generate up to three short clarification questions, but it does not stop and wait for answers. It makes reasonable assumptions and returns the solution immediately in the same response.

## Cloud Run

```bash
cd backend
PROJECT_ID='your-gcp-project' ./deploy-cloud-run.sh
```

The included deployment defaults to `northamerica-northeast2`, minimum instances 0, and maximum 3.

## Security

- The Gemini API key stays on the backend.
- `.env` files and API keys are excluded from Git.
- Uploaded images are processed for the current request; this project does not intentionally persist them.
- Before public distribution, add authentication and rate limiting to the backend.

## Reliability checks

GitHub Actions runs:

```text
mobile:  npm ci + npm run typecheck
backend: mvn verify
```

The mobile client also has request timeout, transient retry handling, response validation, and an 8-image limit.

## Deployment and privacy

Use practice questions you have permission to share. The backend sends images to Gemini. Keep the API key on the server. The sample Cloud Run script allows unauthenticated requests, so add access controls before deploying it outside a trusted environment.

## Author and license

Built by [Tapmeet Singh](https://github.com/Tapmeet) and released under the [MIT License](LICENSE). If SnapCode helps you practice, please star this repository.

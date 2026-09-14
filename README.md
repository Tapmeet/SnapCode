# SnapCode starter

A coding-practice/development assistant prototype:

- iPhone: React Native + Expo 57 + TypeScript
- Camera: Expo Camera with 0.5× ultra-wide selection when available
- Backend: Java 21 + Spring Boot 4.1.1
- AI: Gemini Interactions API (`gemini-3.8-flash` by default)
- Apple Watch: native SwiftUI remote source for Capture / Submit / Undo / Clear

> Intended for practice, learning, development, or other situations where AI assistance is authorized.

## 1) Run the backend

Requirements: Java 21, Maven 3.9+

```bash
cd backend
export GEMINI_API_KEY='YOUR_KEY'
mvn spring-boot:run
```

Health check:

```bash
curl http://localhost:8080/actuator/health
```

Test with one or more images:

```bash
curl -X POST http://localhost:8080/api/v1/solve \
  -F 'images=@question-1.jpg' \
  -F 'images=@question-2.jpg' \
  -F 'language=TypeScript' \
  -F 'responseMode=code-only'
```

## 2) Run the iPhone app

Requirements: Node 22.13+ (Expo SDK 57 requirement)

```bash
cd mobile
npm install
cp .env.example .env
```

Edit `.env` and point `EXPO_PUBLIC_API_URL` to the backend address reachable by the phone.

Examples:

- LAN development: `http://192.168.1.100:8080`
- Cloud Run: `https://snapcode-api-xxxxx.a.run.app`

Then:

```bash
npx expo start
```

For camera testing, use a physical iPhone.

### Current mobile flow

1. App requests camera access.
2. Rear camera opens.
3. If the iPhone reports `builtInUltraWideCamera`, SnapCode defaults to 0.5×.
4. Capture 1–8 images.
5. Remove bad images or Undo the latest.
6. Submit all images in a single Gemini request.
7. The response appears on the phone and can be copied.

## 3) Add the Apple Watch target

The `watch/SnapCodeWatch` directory contains the Watch UI and WatchConnectivity sender.

Because watchOS is a native Apple target, generate the iOS project and add a Watch App target in Xcode:

```bash
cd mobile
npx expo prebuild --platform ios
open ios/*.xcworkspace
```

In Xcode:

1. File → New → Target → watchOS App.
2. Use a companion Watch App for the iOS target.
3. Add the three Swift files from `watch/SnapCodeWatch` to the Watch target.
4. The iPhone WatchConnectivity receiver is already included as the local Expo module `mobile/modules/snapcode-watch-bridge`.
5. Rebuild the development client after adding the Watch target; Expo Go cannot contain custom native modules or your Watch extension.

The bridge maps Watch commands directly to the existing React Native actions: Capture, Submit, Undo and Clear. The phone synchronizes `photoCount` and status back to the Watch using `updateApplicationContext`.

## 4) Deploy the backend cheaply to Cloud Run

Create the secret once:

```bash
printf '%s' "$GEMINI_API_KEY" | gcloud secrets create GEMINI_API_KEY \
  --data-file=- \
  --replication-policy=automatic
```

Then:

```bash
cd backend
PROJECT_ID='your-gcp-project' ./deploy-cloud-run.sh
```

The included deployment defaults to Toronto (`northamerica-northeast2`), minimum instances 0 and maximum 3.

## Security notes

- The Gemini API key is never placed in the mobile app.
- The backend only keeps uploaded image bytes for the request; this starter does not persist them.
- Do not commit `.env` or API keys.
- Before public distribution, add authentication/rate limiting to prevent abuse of the backend endpoint.


## Apple Watch Digital Crown scrolling

The watch companion now sends `scroll` commands with a crown delta to the iPhone.
The iPhone bridge forwards the delta into React Native, and the answer `ScrollView` scrolls without touching the phone.

> This feature cannot run in Expo Go because it depends on the custom native WatchConnectivity module and a watchOS target. Use a native iOS development build/Xcode when testing the Watch.

## Multipart upload fix

The mobile client uses `expo-file-system` `File` objects plus `expo/fetch` for image multipart uploads. This avoids the Expo/React Native `Unsupported FormDataPart implementation` error.

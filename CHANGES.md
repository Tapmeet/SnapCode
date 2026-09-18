# SnapCode current changes

Current implemented features:

- Spring Boot 4 backend with RestClient.
- Jackson 3 (`tools.jackson.databind.JsonNode`) support.
- Expo multipart upload using `expo-file-system` + `expo/fetch`.
- 0.5× / 1× iPhone camera lens selection when available.
- Multi-image solve requests with an 8-image limit.
- Mobile request timeout, transient retry handling, and response validation.
- GitHub Actions checks for mobile TypeScript and backend Maven verification.
- Apple Watch / WatchConnectivity integration removed.
- Local iOS Apple Vision OCR module added for automatic screen scanning.
- Automatic programming-problem detection with stable-screen verification.
- Automatic collection of substantially changed visible file/screen views.
- Automatic submit after the screen stays unchanged briefly.
- Duplicate-problem suppression so the same screen is not repeatedly solved.
- Clarification-aware Gemini prompt that can include up to three useful questions without waiting before producing the answer.

## Auto Scan requirement

Manual capture/solve can still be developed with normal Expo tooling.

Auto Scan requires a native iOS build because it uses Apple's Vision framework through the local `snapcode-vision-ocr` Expo module. It is not available in Expo Go.

# SnapCode current changes

This package includes the fixes/features added during development:

- Spring Boot 4 `spring-boot-starter-restclient` dependency.
- Jackson 3 (`tools.jackson.databind.JsonNode`) migration.
- Expo multipart upload fix using `expo-file-system` + `expo/fetch`.
- Apple Watch Capture / Submit / Undo / Clear controls.
- Apple Watch Digital Crown scroll control for the iPhone answer panel.
- React Native answer `ScrollView` synchronization with Crown commands.
- 0.5x / 1x iPhone camera lens selection when available.

The Watch feature requires an Xcode/native iOS development build; Expo Go can still be used for camera + backend/Gemini testing because the Watch bridge is optional.

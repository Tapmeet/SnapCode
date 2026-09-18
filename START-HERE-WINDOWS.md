# SnapCode — Start here on Windows

Use Windows for the backend and the manual iPhone flow. Auto Scan uses Apple Vision OCR and therefore requires one native iOS build from a Mac.

## What you need

- Windows PC with Java 21, Maven 3.9+, Node.js 22+
- iPhone on the same Wi-Fi as your PC
- Gemini API key from Google AI Studio

## 1. Start the Java backend

PowerShell:

```powershell
cd backend
$env:GEMINI_API_KEY="PASTE_YOUR_KEY_HERE"
$env:GEMINI_MODEL="gemini-3.8-flash"
mvn spring-boot:run
```

Check:

```powershell
Invoke-RestMethod http://localhost:8080/actuator/health
```

Expected status: `UP`.

## 2. Find the PC LAN IP

```powershell
ipconfig
```

Use the IPv4 address for the active Wi-Fi/Ethernet adapter.

## 3. Configure the mobile app

```powershell
cd mobile
npm install
Copy-Item .env.example .env
```

Edit `.env`:

```text
EXPO_PUBLIC_API_URL=http://YOUR_PC_IP:8080
```

Do not use `localhost` on the iPhone.

## 4. Manual phone test

```powershell
npx expo start
```

Then:

1. Allow camera access.
2. Point the iPhone at an authorized programming-practice problem.
3. Capture one or more views.
4. Tap **Solve**.
5. Confirm the generated answer appears and can be copied.

## 5. Auto Scan

Auto Scan does not continuously call Gemini. It runs OCR locally and submits only after a new programming problem has been verified.

The automatic detector uses a native iOS module, so Expo Go cannot provide this feature.

On a Mac:

```bash
cd mobile
npx expo prebuild --platform ios
open ios/*.xcworkspace
```

Build and install the **SnapCode iOS app** in Xcode.

No Apple Watch target or WatchConnectivity setup is required.

After installing the native build:

1. Open SnapCode.
2. Point the camera at the problem window.
3. Tap **AUTO OFF** to switch it to **AUTO ON**.
4. Keep the problem visible for about two scans.
5. SnapCode will capture a stable problem automatically.
6. If you switch to another visible source file while it is collecting, that changed view can be added to the same solve request.
7. After the visible screen stays unchanged briefly, SnapCode submits the collected views and displays the answer.

## 6. If the phone cannot reach the backend

From Safari on the iPhone, open:

```text
http://YOUR_PC_IP:8080/actuator/health
```

If that does not load, check:

- PC and iPhone are on the same Wi-Fi
- Windows Firewall permits Java/private-network traffic
- backend is running on port 8080
- `.env` uses the PC IPv4 address, not `localhost`

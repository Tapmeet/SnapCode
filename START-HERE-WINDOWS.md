# SnapCode — Start here on Windows

This is the fastest path to the first working iPhone test.

## What you need

- Windows PC with Java 21, Maven 3.9+, Node.js 22+
- iPhone on the same Wi-Fi as your PC
- Expo Go installed on the iPhone for the first phone-only test
- Gemini API key from Google AI Studio

> Apple Watch integration comes after the phone flow works. Creating the watchOS target requires Xcode on macOS.

## 1. Create a Gemini API key

Create an API key in Google AI Studio. Do not put the key in the mobile app.

## 2. Start the Java backend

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

## 3. Find the PC's LAN IP

PowerShell:

```powershell
ipconfig
```

Use the IPv4 address for your active Wi-Fi/Ethernet adapter, for example `192.168.1.50`.

Windows Firewall may ask whether Java can accept private-network connections. Allow it on Private networks.

## 4. Configure the mobile app

Open another terminal:

```powershell
cd mobile
npm install
Copy-Item .env.example .env
```

Edit `.env`:

```text
EXPO_PUBLIC_API_URL=http://YOUR_PC_IP:8080
```

Example:

```text
EXPO_PUBLIC_API_URL=http://192.168.1.50:8080
```

Do NOT use `localhost` here; on the iPhone, localhost means the iPhone itself.

## 5. Start Expo

Expo Go on iOS currently requires you to be signed into the same Expo account in the CLI and the Expo Go app.

```powershell
npx expo login
npx expo start
```

Scan the QR code with the iPhone and open it in Expo Go.

The Watch bridge is optional, so the phone app can run without the custom native Watch module during this first test.

## 6. Test

1. Allow camera access.
2. Point the iPhone at a programming-practice question.
3. Choose `0.5×` if your iPhone exposes its ultra-wide lens; otherwise use `1×`.
4. Tap the shutter one or more times.
5. Verify thumbnails appear.
6. Tap `Submit`.
7. The Gemini response should appear in the Answer panel.
8. Tap `Copy` to copy the code.

## 7. If the phone cannot reach the backend

From Safari on the iPhone, open:

```text
http://YOUR_PC_IP:8080/actuator/health
```

If that does not load, check:

- PC and iPhone are on the same Wi-Fi
- Windows Firewall permits Java/private-network traffic
- backend is running on port 8080
- `.env` uses your PC IPv4 address, not `localhost`

## 8. Apple Watch — next stage

After the phone flow works, use a Mac with Xcode:

```bash
cd mobile
npx expo prebuild --platform ios
open ios/*.xcworkspace
```

Then add a watchOS companion target and add the Swift files from `watch/SnapCodeWatch`.

For Watch testing you must build a custom development client; Expo Go cannot include a watchOS extension/custom native module.

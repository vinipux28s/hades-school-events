# Cross-platform OAuth deep linking

The API starts OAuth at:

```text
/api/auth/login/{provider}/{platform}
```

Valid providers are `google` and `github`. Valid platforms are `web`, `desktop`, `android`, and `ios`.

Provider callback URLs should point to the API:

```text
https://api.example.com/api/auth/callback/google
https://api.example.com/api/auth/callback/github
```

After the server-side code exchange, the API redirects to:

```text
https://hades-aibest-2026.vercel.app/callback?token={JWT}
hades-app://auth?token={JWT}
```

## Tauri

The repo already configures the Tauri deep-link plugin for `hades-app` in `client/src-tauri/tauri.conf.json`.

```json
{
  "plugins": {
    "deep-link": {
      "desktop": {
        "schemes": ["hades-app"]
      }
    }
  }
}
```

The JS listener is implemented in `client/src/App.tsx`:

```ts
import { onOpenUrl } from "@tauri-apps/plugin-deep-link";

onOpenUrl((urls) => {
  const authUrl = urls.find((url) => url.startsWith("hades-app://auth"));
  const token = authUrl ? new URL(authUrl).searchParams.get("token") : null;
  if (token) {
    localStorage.setItem("hades.auth", JSON.stringify({ token, user: null }));
  }
});
```

## Android

Add this intent filter to `MainActivity` in `AndroidManifest.xml`:

```xml
<intent-filter>
  <action android:name="android.intent.action.VIEW" />

  <category android:name="android.intent.category.DEFAULT" />
  <category android:name="android.intent.category.BROWSABLE" />

  <data
    android:scheme="hades-app"
    android:host="auth" />
</intent-filter>
```

For HTTPS app links, also serve `/.well-known/assetlinks.json` from your verified domain.

## iOS

Register the URL scheme in `Info.plist`:

```xml
<key>CFBundleURLTypes</key>
<array>
  <dict>
    <key>CFBundleURLName</key>
    <string>com.hades.client</string>
    <key>CFBundleURLSchemes</key>
    <array>
      <string>hades-app</string>
    </array>
  </dict>
</array>
```

For universal links, also serve `/.well-known/apple-app-site-association` from your verified domain.

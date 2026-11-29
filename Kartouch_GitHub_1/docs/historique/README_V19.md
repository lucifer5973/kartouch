# J.A.R.V.I.S. Retro Arcade V19 — Billing Ready

This package prepares the existing V19 web app for a Capacitor Android build with Google Play Billing.

## Products
- jarvis_premium_monthly — 2,99 € / month
- jarvis_premium_yearly — 24,99 € / year
- jarvis_premium_lifetime — 49,99 € one-time

Monthly and yearly are subscriptions. Lifetime is a one-time permanent product.

## Build setup
1. Install Node.js 22+ and Android Studio.
2. Run `npm install`.
3. Run `npx cap add android`.
4. Copy `android-plugin/JarvisBillingPlugin.java` to `android/app/src/main/java/com/jarvis/retroarcade/`.
5. Add the Google Play Billing dependency `com.android.billingclient:billing:9.1.0` to the Android app module and ensure the generated Capacitor app uses the same package `com.jarvis.retroarcade`.
6. Add the `JarvisBillingPlugin` to the Capacitor Android plugin registry if your generated Capacitor version does not auto-discover the annotation.
7. Run `npx cap sync` and open the project in Android Studio.

## Google Play Console
Create the exact product IDs above. Monthly/yearly must be subscription products with base plans; lifetime must be a one-time non-consumable product. Prices are configured in Play Console.

For testing, publish the app to an internal testing track, add tester accounts/license testers, and install the app from Google Play. Direct APK installation does not reproduce the normal Play Billing test path.

## Important
This is a billing-ready source package, not a signed APK/AAB and not a completed production payment backend. Production should verify purchase tokens server-side and use Google Play subscription lifecycle notifications.


## V19 layout fix
The HUD layout was corrected so Control Interface, System Analysis, Security Protocol and Diagnostics no longer overlap. The main game area spans the full available height in the center column.

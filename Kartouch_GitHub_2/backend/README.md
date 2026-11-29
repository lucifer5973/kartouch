# JARVIS billing verification backend

The Android bridge in this package launches Google Play Billing and restores purchases. Before production release, do not treat localStorage as the source of truth for Premium.

Google recommends a secure backend for purchase verification and subscription lifecycle handling. Send the Google Play purchase token to your backend, verify it with the Google Play Developer API, and let the backend determine whether the entitlement is active.

Required product IDs:
- jarvis_premium_monthly — subscription, monthly base plan
- jarvis_premium_yearly — subscription, yearly base plan
- jarvis_premium_lifetime — one-time non-consumable/permanent benefit

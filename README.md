# Daily Manna Bible – app

The Android (and later iPhone) app for dailymannabible.com, organised by the youth of KHGM Mercy Seat Parish.

* `www/` – the app itself (HTML, CSS, JS). The KJV is built in (`www/data/kjv.json`) so it reads offline from day one.
* The app talks to `https://www.dailymannabible.com/api/…` (lib/api.php on the website).
* Every push to `main` builds the app on GitHub: **Actions → latest run → Artifacts**.
  * `dailymanna-test-apk` – install on an Android phone to test.
  * `dailymanna-play-store` – signed `.aab` for Google Play (needs the three `ANDROID_*` secrets).
* To release a new version: change `"version"` in `package.json`, push, download the new `.aab`.

# Working on Unkindle

**Build it.** This needs [Zig](https://ziglang.org/download/) 0.13.

```sh
./build.sh                            # dist/unkindle, the folder that goes on the Kindle
./build-site.sh                       # dist/site, the setup page with everything it installs
python3 -m http.server -d dist/site   # then open http://localhost:8000/?demo
sh tests/run.sh                       # tests the Kindle's scripts, no Kindle needed
sh tests/kobo.sh                      # the same for a Kobo
node --test tests/install.mjs         # setup on in-memory drives (Node 22.7 or later)
```

The setup page shares drive access and settings editing in [drive.js](site/drive.js) and archive checks in
[zip.js](site/zip.js). Keep installation paths, startup order and recovery specific to [Kindle](site/kindle.js)
or [Kobo](site/kobo.js). Kuiwi supplies `kuiwi/` with `kuiwi-start` and `assets/version` in each release zip.
Install it at the drive root on Kindle or under `.adds/` on Kobo. Kuiwi owns its reading data and migrations.
Both setup and SSH deployment use [download.sh](download.sh) to check cached archives against `apps.txt`.
A stale archive is replaced only after the new download passes its checksum.

**Work over SSH**, from Kuiwi's settings under Developer, or with the jailbreak's USBNetLite:

```sh
./deploy.sh copy   root@192.168.15.244         # install or update Unkindle
./deploy.sh app    root@192.168.15.244 kuiwi   # install an app and make it the default
./deploy.sh start  root@192.168.15.244
./deploy.sh stop   root@192.168.15.244
./deploy.sh status root@192.168.15.244         # log, firewall and memory
./deploy.sh autostart root@192.168.15.244      # start with the Kindle, or no-autostart
./deploy.sh ssh-on root@192.168.15.244         # start SSH with the Kindle, or ssh-off
```

Turn on `ssh-on` while you are testing changes to how it starts, so you can still get in. Turn it off afterwards: while SSH
is on, a USB cable connects as a network, not as a drive.

**On a Kobo** everything is in [kobo/](kobo), and the setup page offers it with the `kuiwi-kobo` in `apps.txt`.
`KUIWI_KOBO=kuiwi-kobo.zip ./build-site.sh` makes a page with a build of your own. A Kobo needs none of
its own software to run, so Unkindle closes all of it, and there is no firewall. When someone goes back to it, its Wi-Fi drivers are
hidden until the next restart, unless `stock_wifi = on`. Holding a page button while it starts, or a file called `UNKINDLE_OFF` on
the drive, leaves it alone.

**Add an app** by copying `device/apps/custom.sh`, and add its download to `apps.txt`. Every push to `main` is tested, and
publishes the setup page.

## Settings, for a Kindle

The setup page covers most of these. They are in `unkindle/unkindle.conf` on the Kindle's drive.

| Setting | Choices |
|---|---|
| `app` | `kuiwi`, `verso`, `koreader`, `custom`, or any file you add to `unkindle/apps/` |
| `strip` | `light` stops only the interface, `standard` also stops background jobs, `full` also stops what only the interface uses |
| `keep`, `also_stop` | Exceptions, by job name. `also_stop = btfd` turns off Bluetooth |
| `network` | `app` lets only your new software online, `off` blocks everything and turns Wi-Fi off |

`unkindle/unkindle.log` and `unkindle/autostart.log` say what happened.

To use [KOReader](https://github.com/koreader/koreader) or [Verso](https://github.com/ShaderCompilation/Verso) instead, choose it under
**More settings** on the setup page. To get to the drive from those:

- **Verso:** tap **Exit to connect to computer** when it asks.
- **KOReader:** tap near the top for the menu, open its last tab, then choose Exit.

To join a new Wi-Fi network with them, go back to Amazon's interface for a moment. **For Verso, set Calibre to send EPUB.** With the Kindle connected, click the arrow beside **Device**, choose **Configure this
device**, tick **EPUB** and move it to the top.

# Working on Unkindle

## Test without a reader

```sh
node --test tests/install.mjs  # in-memory drives, Node 22.7+
sh tests/run.sh                # Kindle scripts
sh tests/kobo.sh               # Kobo scripts
```

## Preview the setup wizard

You need [Zig](https://ziglang.org/download/) 0.13, make, patch,
curl, shasum and tar. The first build downloads a checksum-pinned archive.

```sh
./build.sh
./build-site.sh
python3 -m http.server -d dist/site
```

Open a [virtual Kindle](http://localhost:8000/?demo) or [virtual Kobo](http://localhost:8000/?demo&kobo).
Try `?demo=sage&kobo`, `?demo=elipsa&kobo` and `?demo=elipsa2e&kobo` to compare the screen warnings.
Each model has its own browser storage. Reconnecting simulates a restart so you can practise updates and removal.
Edit [site/](site/), not `dist/site/`. Rebuild the site to see changes. Pushes to `main` run tests and publish Pages.

## Where to make a change

```mermaid
flowchart TD
    Wizard[Setup wizard] --> Drive[Drive access and archive checks]
    Drive --> Kindle[Kindle: drive root]
    Drive --> Kobo[Kobo: .adds/]
    Kindle --> Restart[Manual restart]
    Kobo --> Eject[Eject and unplug for automatic restart]
```

| Area | Source |
|---|---|
| Screens and practice devices | [app.js](site/app.js), [demo.js](site/demo.js) |
| Drive access, settings and ZIP validation | [drive.js](site/drive.js), [zip.js](site/zip.js) |
| Install paths, startup and recovery | [Kindle](site/kindle.js) · [Kobo](site/kobo.js) |
| Package versions and checksums | [apps.txt](apps.txt), [download.sh](download.sh) |

### Installation checks

- Verify the new checksum before replacing a cached archive.
- Check `kuiwi/kuiwi`, `kuiwi/kuiwi-start`, `kuiwi/assets/version` and the supervisor files before disabling a working installation.
- Never replace a pending Kobo firmware update.
- Read back generated settings and startup files before reporting success. Kuiwi owns reading data and migrations.

The ARMv7 builds target VFPv3 and NEON. Kindle setup and Kobo startup check
the CPU features before relying on native helpers. Missing data is not a
negative result. Check both firmware library ABIs separately on Kindle.

## Experimental MTP responder

Disabled on both platforms. **Do not bind the experiment on the Forma 32 GB:** a controller rebind caused a kernel fault.

<details>
<summary>Build, lab tests and hardware limits</summary>

`sh mtp/build.sh` builds a static ARM copy of
[uMTP-Responder](https://github.com/viveris/uMTP-Responder/tree/c79faa212108cce4909ab28dfafe6abca82d2d1c)
with Zig 0.13 and `patch` in `build/mtp`, alongside its GPL license and a FunctionFS profile.
The Kindle and Kobo builds include `mtp/umtprd`, `mtp/LICENSE` and
`mtp/source.tar.gz` under `unkindle/`. Extract the source archive in an empty
directory and run `sh mtp/build.sh` there to rebuild from the bundled source.
Neither supervisor runs the responder or installs the lab profile as a live
configuration. No physical reader has a verified MTP lifecycle yet.
Kindle preflight and both supervisors check for MTP in configfs and in the
legacy composite USB function list. Keep these standalone probes in sync
with Kuiwi. Do not infer MTP from a timeout or switch controllers on failure.
`sh mtp/build.sh test` on Linux uses a native C compiler, make and Python 3 to
run the same profile against temporary storage and simulated USB endpoints.
Neither command binds a controller or changes a reader.

The Linux suite covers sessions, file sizes, folders, Unicode names, cancellation,
bus reset and retry. Transfer tests with libmtp and Calibre passed on a virtual
USB controller, not on a physical reader.

Upstream truncates the destination at `SendObjectInfo` and can accept a
short upload. [atomic.patch](mtp/atomic.patch) and [inbox.h](mtp/inbox.h)
stage whole `SendObject` uploads in a hidden file beside the destination.
Only a matching declared length, successful sync and close allow rename.
The upstream cancellation test now waits for the staged bytes, not the
final name. A killed responder can leave hidden files. In-place edits,
host-initiated deletes before replacement and power loss on FAT are not
protected by this change. Neither close nor disconnect proves completion.

The profile advertises only a staging inbox outside Kuiwi's importer. It is
not an installed transfer service. Do not run the binary with upstream example
storage paths. Deployment requires verified controller ownership, a
per-device USB identity, disconnect and crash cleanup, and a handoff that
distinguishes complete uploads from partial files. Do not advertise this
inbox as a Calibre library: moving books out of it invalidates device listings.

The Mini on 3.4.1 (kernel `2.6.35.3-850-gbc67621+`) has `CONFIG_USB_FILE_STORAGE=m`
but disables `CONFIG_USB_GADGETFS`, `CONFIG_USB_FUNCTIONFS` and `CONFIG_CONFIGFS_FS`
in `/proc/config.gz`. Neither responder backend is available on that build.
An empty `/proc/filesystems` match alone would not establish this on other
readers: unloaded modules may still be available.

On the Forma 32 GB with firmware 4.38.23429
(kernel 4.1.15-00287-gc98fdced63d6), macOS enumerated the MTP interface but
Calibre's libusb reported a stalled descriptor request. During a rebind with
the cable attached and the controller suspended, the kernel faulted in
`usb_gadget_unregister_driver`. A restart restored Kuiwi. No file transfer
was verified. A successful cable-free startup and teardown is not sufficient.

</details>

## Deploy over SSH

For Kindle development only. Enable SSH under **Settings → Device → Developer** in Kuiwi or use USBNetLite.
Verify access before restarting with changed startup scripts. Replace the example USB address with yours.

```sh
./deploy.sh copy   root@192.168.15.244         # install or update Unkindle
./deploy.sh app    root@192.168.15.244 kuiwi   # install an app and make it the default
./deploy.sh start  root@192.168.15.244
./deploy.sh stop   root@192.168.15.244
./deploy.sh status root@192.168.15.244         # log, firewall and memory
./deploy.sh autostart root@192.168.15.244      # start with the Kindle, or no-autostart
./deploy.sh ssh-on root@192.168.15.244         # start SSH with the Kindle, or ssh-off
```

Use `ssh-on` if you need access during startup, then `ssh-off` when you're done testing.
While SSH over USB is active, the Kindle won't appear as a drive in the installer.
SSH over Wi-Fi alone doesn't take over the USB connection.

### Testing USB handoff

Both supervisors clear `drawn` before launch. After Kuiwi draws its transfer screen, a clean exit is
intentional even if the cable disconnects. A nonzero exit still counts as a crash.

## Kobo startup and USB

The setup page pairs the [Kobo scripts](kobo/) with the `kuiwi-kobo` package listed in `apps.txt`.
To test your own build in the installer, run `KUIWI_KOBO=kuiwi-kobo.zip ./build-site.sh`.
The wizard detects experimental Sage and original Elipsa support from `kuiwi/assets/sunxi`
in the Kobo ZIP, not the version number. Setup checks the downloaded ZIP again before writing.
Without the marker, installation and updates are unavailable on those two models, but uninstall still works.
On hardware, check the first screen, touch alignment, page refresh and switching back to Kobo's software.

| Check | Expected behaviour |
|---|---|
| Hold a page button at startup | Skip Kuiwi for one session |
| Put `UNKINDLE_OFF` at the drive root | Disable startup and driver hiding until removal and restart |
| Return to Kobo for one session | Wi-Fi drivers stay hidden until restart unless `stock_wifi = on` |
| Wi-Fi still works unexpectedly | Check `start.log` for missing drivers or failed mounts. Hiding files can't disable loaded drivers. Kobo has no firewall. |

<details>
<summary>USB identity and eject detection</summary>


Kobo USB identity is resolved once before launching the app. Prefer `PRODUCT`,
then the model UUID in `.kobo/version`. Unknown identities disable disk sharing.
Compare IDs with [Calibre's Kobo driver](https://github.com/kovidgoyal/calibre/blob/v9.21.0/src/calibre/devices/kobo/driver.py).
On older Kobos the storage module's parameter table selects legacy USB
descriptors. Without a UDC state file the storage screen means the driver
is ready, not that a computer answered. Eject on the computer first. If the
kernel does not report eject, the reader waits for the cable to be unplugged
instead of remounting a potentially active disk on a timer. See the
[Plato USB sequence](https://github.com/baskerville/plato/blob/7da89f296e58c7426692abb6fda16431b9631e60/scripts/usb-enable.sh).

</details>

## Kindle settings

To add a Kindle app, copy `device/apps/custom.sh` and add its download to `apps.txt`.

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

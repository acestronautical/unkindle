<p align="center"><img src="assets/icon.svg" width="140" alt=""></p>

# Unkindle

Strips a jailbroken Kindle down to what it needs to run, blocks Amazon's software from the network, and
starts the reading app you choose.

> [!WARNING]
> **This is early, experimental software and it could brick your Kindle.** It has been tested on one device.
> Use it only if you accept that risk. There is no warranty.

Unkindle is not connected to Amazon. Kindle is a trademark of Amazon.

**[Set up your Kindle](https://acestronautical.github.io/unkindle/)** from Chrome or Edge on a computer. No SSH or terminal needed.
The same page takes Unkindle off again.

## What it does

- **Stops Amazon's interface**: home screen, store and ads. They are shut down, not hidden.
- **Stops background jobs** such as metrics, sync and indexing.
- **Blocks the network** for everything except your app, or for everything.
- **Keeps sleep and the power button working** with Amazon's interface gone.
- **Installs and starts your app**, and brings the normal Kindle interface back when you close it.

The kernel, screen drivers, power management and Wi-Fi service are still Amazon's. Its files stay on the
device, unused.

**No system files are changed.** Unkindle lives in the storage where your books are, and a restart undoes everything
unless you turn on starting with the Kindle. It adds the `unkindle` folder, your app's own folder, and an empty file
called `WIFI_NO_NET_PROBE`, which stops Amazon's Wi-Fi service from leaving networks where it cannot reach Amazon.

## Before you start

You need:

- **A jailbroken Kindle** with SSH access. Unkindle does not jailbreak anything. If yours is not, follow the
  [Kindle Modding guide](https://kindlemodding.org/jailbreaking/).
- **Firmware 5.16.3 or later.** The sleep helper does not run on older firmware.
- **No device passcode.** Only Amazon's interface can ask for it, so Unkindle refuses to start with one set.
- [Zig](https://ziglang.org/download/) 0.13 on your computer, to build the sleep helper.

[Verso](https://github.com/ShaderCompilation/Verso) and [KOReader](https://github.com/koreader/koreader) are
downloaded for you. Back up your books first.

## Devices

| Kindle | Firmware | Status |
|---|---|---|
| Oasis 3 (2019) | 5.18.2 | Works with Verso and KOReader: starting with the Kindle, sleep and wake, Wi-Fi for the app only, rescue. Sleep covers are not tested yet. |
| Anything else | | Untested |

**Did it work on yours?** Please [post a device report](../../discussions/new?category=device-reports), whether it
worked or not. That is how this table grows.

## Use it

```sh
./build.sh
./deploy.sh copy   root@192.168.15.244
./deploy.sh app    root@192.168.15.244 verso    # or koreader: download, install, make it the default
./deploy.sh start  root@192.168.15.244
./deploy.sh stop   root@192.168.15.244
```

After you close the app, Amazon's software stays blocked from the network until the next restart.

## Start with the Kindle

```sh
./deploy.sh autostart    root@192.168.15.244
./deploy.sh no-autostart root@192.168.15.244
./deploy.sh ssh-on       root@192.168.15.244    # or ssh-off
```

This uses the startup file the jailbreak already looks for (`emergency.sh`), so there is still nothing to undo in the
system.

**The first time, turn on `ssh-on` as well**, so you can still get in from your computer if something is wrong. Once a
restart has worked, use `ssh-off`: while SSH is on, a USB cable connects as a network, so Calibre and copying books by
cable do not work.

- **To skip it once,** hold a page button from the startup screen until the home screen has been up for a few seconds.
- **To turn it off without SSH,** delete `emergency.sh` from the Kindle's drive, or add an empty file called
  `UNKINDLE_OFF`.
- **If two starts in a row fail,** Unkindle stops trying. Delete `unkindle/failed-starts` to try again.

Know before you turn it on:

- Your app appears a minute or two after the Kindle starts, because Amazon's interface loads first. Until then
  Amazon's software can use the network if Wi-Fi is on.
- To copy books by cable, close your app first. The drive appears once the stock interface is back.
- Skipping with a page button needs a Kindle that has them.

## If something goes wrong

- **The app is frozen:** press the power button five times quickly. The normal interface comes back.
- **Nothing responds:** hold the power button for about 40 seconds. The Kindle restarts as normal.

Unkindle also goes back to the normal interface by itself if the app crashes or keeps restarting. It refuses to
start if the firewall fails, the battery is under 15%, a passcode is set, or the app is missing.

The log is `unkindle/unkindle.log` on the Kindle.

## Settings

Edit `unkindle/unkindle.conf` on the Kindle.

| Setting | Choices |
|---|---|
| `app` | `verso`, `koreader`, `custom`, or any file you add to `apps/` |
| `strip` | `light` stops only the interface, `standard` also stops background jobs, `full` also stops what only the interface uses |
| `keep`, `also_stop` | Exceptions, by job name. `also_stop = btfd` turns off Bluetooth |
| `network` | `app` lets only your app online, `off` blocks everything and turns Wi-Fi off |

To run your own app, fill in `unkindle/apps/custom.sh`.

**Verso** starts with setup already done and update checks off. Existing settings are left alone.
**KOReader** cannot update itself this way. Install new versions with `deploy.sh app`.

## Planned

- Block Amazon's software from the first second, not only once the Kindle has started
- Stopping more of Amazon's software
- Install from the Kindle itself, without a computer

Unkindle does three things: install an app, start it, and stop what it does not need. Features inside the
reading apps belong in those apps.

## Setup page

`site/` is a page that does all of this from Chrome or Edge, without SSH. `./build-site.sh` puts it in `dist/site` with
everything it installs. To try it with a pretend Kindle:

```sh
python3 -m http.server -d dist/site   # then open http://localhost:8000/?demo
```

## Tests

`sh tests/run.sh` checks the launcher and firewall against stand-ins for the Kindle's commands.

## Licence

MIT, see [LICENSE](LICENSE). The firewall and sleep helper started in
[Folio OS](https://github.com/acestronautical/folio-os). The apps it installs have their own licences.

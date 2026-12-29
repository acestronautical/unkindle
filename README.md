<p align="center"><img src="assets/icon.svg" width="140" alt=""></p>

# Unkindle

Strips a jailbroken Kindle down to what it needs to run, blocks Amazon's software from the network, and
starts the reading app you choose.

> [!WARNING]
> **This is early, experimental software and it could brick your Kindle.** It has been tested on one device.
> Use it only if you accept that risk. There is no warranty.

Unkindle is not connected to Amazon. Kindle is a trademark of Amazon.

## What it does

- **Stops Amazon's interface**: home screen, store and ads. They are shut down, not hidden.
- **Stops background jobs** such as metrics, sync and indexing.
- **Blocks the network** for everything except your app, or for everything.
- **Keeps sleep and the power button working** with Amazon's interface gone.
- **Starts your app**, and brings the normal Kindle interface back when you close it.

The kernel, screen drivers, power management and Wi-Fi service are still Amazon's. Its files stay on the
device, unused.

Today you start Unkindle by hand, and **a restart undoes it**. It writes only to the `unkindle` folder and your
app's own folder. Starting at power-on is planned.

## Before you start

You need:

- **A jailbroken Kindle** with SSH access. Unkindle does not jailbreak anything.
- **Firmware 5.16.3 or later.** The sleep helper does not run on older firmware.
- **No device passcode.** Only Amazon's interface can ask for it, so Unkindle refuses to start with one set.
- **A reading app** already installed: [Verso](https://github.com/ShaderCompilation/Verso) or
  [KOReader](https://github.com/koreader/koreader).
- [Zig](https://ziglang.org/download/) 0.13 on your computer, to build the sleep helper.

Back up your books first.

## Devices

| Kindle | Firmware | Status |
|---|---|---|
| Oasis 3 (2019) | 5.18.2 | Works by hand with Verso: starting, sleep and wake, page buttons, rescue. Wi-Fi in the app and covers are not tested yet. |
| Anything else | | Untested |

**Did it work on yours?** Please [send a device report](../../issues/new?template=device-report.md), whether it
worked or not. That is how this table grows.

## Use it

```sh
./build.sh
./deploy.sh copy   root@192.168.15.244
./deploy.sh start  root@192.168.15.244          # the app set in unkindle.conf
./deploy.sh start  root@192.168.15.244 koreader # or another one
./deploy.sh stop   root@192.168.15.244
```

After you close the app, Amazon's software stays blocked from the network until the next restart.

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
| `strip` | `light` stops only the interface, `standard` also stops background jobs |
| `keep`, `also_stop` | Exceptions, by job name |
| `network` | `app` lets only your app online, `off` blocks everything and turns Wi-Fi off |

To run your own app, fill in `unkindle/apps/custom.sh`.

**Verso** starts with setup already done and update checks off. Existing settings are left alone.
**KOReader** has a profile, but it has not been tested yet. Its own updater does not work this way; copy new
releases over by hand.

## Our changes to Verso

`verso/patches` holds small changes on top of an official Verso release. `verso/patch.sh apply` fetches Verso and
applies them, and `verso/patch.sh apply v0.7.0` moves them to a newer release. Where they are useful to
everyone, we want to offer them to Verso.

## Planned

- An installer in the browser: plug in the Kindle, pick an app and settings, done
- Start at power-on, with a way back to the stock interface
- MOBI and AZW3 books in Verso
- A web browser
- Optional extras: free dictionaries and a public domain book collection
- Stopping more of Amazon's software

## Tests

`sh tests/run.sh` checks the launcher and firewall against stand-ins for the Kindle's commands.

## Licence

MIT, see [LICENSE](LICENSE). The firewall and sleep helper started in
[Folio OS](https://github.com/acestronautical/folio-os). The patches in `verso/patches` are under Verso's licence,
AGPL-3.0-or-later.

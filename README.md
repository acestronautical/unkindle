<p align="center"><img src="assets/icon.svg" width="140" alt=""></p>

# Unkindle

**De-Amazon your Kindle.** Unkindle turns a jailbroken Kindle into just an e-reader. It shuts down Amazon's software and starts
straight into the open-source reading app you choose: [Kuiwi](https://github.com/acestronautical/kuiwi),
[KOReader](https://github.com/koreader/koreader), [Verso](https://github.com/ShaderCompilation/Verso) or your own. Amazon's
software is cut off from the internet. On some models, your app can still use it.

<p align="center"><img src="site/preview.png" width="90%" alt="Kuiwi, the reading app Unkindle starts on an Oasis: a library of covers, and a page of a book"></p>

**To switch back to Amazon's interface at any time, press the power button seven times quickly.** Your app returns at the
next restart. To remove Unkindle completely, see [Uninstalling](#uninstalling).

### [Set up your Kindle →](https://acestronautical.github.io/unkindle/)

It runs in Chrome or Edge on a computer, with nothing to install. The same page uninstalls it. To look around
first, [try it with a pretend Kindle](https://acestronautical.github.io/unkindle/?demo), or
[try Kuiwi itself in your browser](https://acestronautical.github.io/kuiwi/).

> [!WARNING]
> **This is experimental and it is your risk.** Changing how a Kindle starts could stop it working. Unkindle changes no
> system files, which keeps that unlikely, but it has only been tested on one model. There is no warranty.

## How it works

1. **The Kindle starts**, and Amazon's interface loads as it always does.
2. **Unkindle shuts it down**, blocks Amazon's software from the internet, and opens your app.
3. **You read.** Of Amazon's software, only the parts the hardware needs are left: power, screen, USB, Bluetooth and Wi-Fi.
4. **If your app closes or crashes, it opens again.** Amazon's interface stays off until you ask for it.

Nothing of Amazon's is deleted. The jailbreak runs a file called `emergency.sh` from the Kindle's drive at each start, which
starts Unkindle.

## What you need

- **A jailbroken Kindle.** Unkindle does not jailbreak anything. If yours is not, follow the
  [Kindle Modding guide](https://kindlemodding.org/jailbreaking/) first. The setup page checks it for you.
- **Firmware 5.12.2.2 or later.** See [which Kindles it works on](#does-it-work-on-my-kindle).
- **A Kindle that shows up as a USB drive.** Many models from 2024 on do not, and the setup page cannot reach those yet.
- **No passcode.** Only Amazon's interface can ask for it, so Unkindle does not start while one is set.
- **A copy of your books**, just in case.

## Apps

| | [Kuiwi](https://github.com/acestronautical/kuiwi) | [Verso](https://github.com/ShaderCompilation/Verso) | [KOReader](https://github.com/koreader/koreader) |
|---|---|---|---|
| Good for | Made for Unkindle, with a web browser | Simple reading | The most features |
| Opens | EPUB, MOBI, AZW3, FB2, HTML | EPUB, PDF, FB2, comics | All of those, plus DjVu and more |
| Kindles | **Oasis 2 and 3 only, so far** | All below | All below |

The setup page suggests Kuiwi where it works, and Verso elsewhere.

You can switch at any time, or use an app of your own. Books bought from Amazon are usually locked to its software, and
none of these apps open those.

## Does it work on my Kindle?

| Kindle | Your app online? | Status |
|---|---|---|
| Oasis 3 (2019) | Yes | **Works**, on firmware 5.18.2 |
| Oasis 2, Paperwhite 4 | Yes | Should work, not tried yet |
| Paperwhite 2, Paperwhite 3, Voyage | No, everything stays offline | Should work, not tried yet |
| Paperwhite 5 and later, Basic (2024), Scribe | No, everything stays offline | May work, not tried yet |
| Anything else | | Unknown |

"Should work" means that model's software has everything Unkindle needs, but nobody has tried it. **Your app online** depends
on whether the Kindle's firewall can let one app through.

**Please [say how it went](../../discussions/new?category=device-reports)**, whether it worked or not.

## Adding books

**With Calibre or by cable:** plug the Kindle in and close the reading app. The drive appears in a few seconds, and Amazon's
interface stays off. Eject it to go back to reading.

- **In Kuiwi,** tap **Connect** when it asks.
- **In Verso,** tap **Exit to connect to computer** when it asks, or the arrow icon at the top right of its home screen.
- **In KOReader,** tap near the top for the menu, open its last tab, then choose Exit.

**For Verso, set Calibre to send EPUB.** It sends Amazon's formats to a Kindle by default, and Verso cannot open those. With
the Kindle connected, click the arrow beside **Device**, choose **Configure this device**, tick **EPUB** and move it to the
top.

**Over Wi-Fi:** in Kuiwi, open Settings, Extras. In Verso, look for Transfer or Calibre, and in KOReader for Calibre.

## Switching back to Amazon's interface

This lasts until the next restart. Then your app opens again.

| When | What to do |
|---|---|
| **Any time, even if the app is frozen** | **Press the power button seven times quickly** |
| While the Kindle starts | Hold a page button until the home screen has been up for 15 seconds |
| Nothing responds | Hold the power button for about 40 seconds to restart |

It takes a minute or two to appear.

**If something is broken, you end up in Amazon's interface.** That happens when the app closes three times in a row as soon
as it opens. If three starts in a row fail, Unkindle sits out the next restart, and then tries at every other one. Once a
start works, it is back to three tries.

## Uninstalling

Open the [setup page](https://acestronautical.github.io/unkindle/) and choose **Uninstall Unkindle**. Your books stay, and
after a restart the Kindle runs Amazon's software as it did before. If you cannot use the page, delete `emergency.sh` from
the Kindle's drive and restart. That stops Unkindle from starting, but leaves its files.

## Good to know

- **Unplug the Kindle before you restart it.** While a computer has its drive, Unkindle cannot start, and you get
  Amazon's interface.
- **Until your app appears, Amazon's software can use Wi-Fi.** Turn on airplane mode before a restart to prevent that.
- **To join a new Wi-Fi network,** use Kuiwi's settings. With other apps, and to pair a Bluetooth remote, switch back to
  Amazon's interface for a moment. It remembers them.
- **After you switch back,** Amazon's software stays blocked from the internet until the next restart.

## Settings

The setup page covers most of these. They are in `unkindle/unkindle.conf` on the Kindle's drive.

| Setting | Choices |
|---|---|
| `app` | `kuiwi`, `verso`, `koreader`, `custom`, or any file you add to `unkindle/apps/` |
| `strip` | `light` stops only the interface, `standard` also stops background jobs, `full` also stops what only the interface uses |
| `keep`, `also_stop` | Exceptions, by job name. `also_stop = btfd` turns off Bluetooth |
| `network` | `app` lets only your app online, `off` blocks everything and turns Wi-Fi off |

Verso starts with its own setup already done and update checks off. Kuiwi 1.1 and later can update
itself. For other apps, run the setup page again. Your reading data is kept.

If something goes wrong, `unkindle/unkindle.log` and `unkindle/autostart.log` say what happened.

What is planned is in [Kuiwi's roadmap](https://github.com/acestronautical/kuiwi/blob/main/ROADMAP.md).

## For developers

**Build it.** This needs [Zig](https://ziglang.org/download/) 0.13.

```sh
./build.sh                            # dist/unkindle, the folder that goes on the Kindle
./build-site.sh                       # dist/site, the setup page with everything it installs
python3 -m http.server -d dist/site   # then open http://localhost:8000/?demo
sh tests/run.sh                       # tests the Kindle's scripts, no Kindle needed
sh tests/kobo.sh                      # the same for a Kobo
```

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

**On a Kobo** everything is in [kobo/](kobo), and the setup page offers it once a Kuiwi for Kobos is in `apps.txt`, as
`kuiwi-kobo`. Until then, `KUIWI_KOBO=kuiwi-kobo.zip ./build-site.sh` makes a page with a build of your own. A Kobo needs none of
its own software to run, so Unkindle closes all of it, and there is no firewall. When someone goes back to it, its Wi-Fi drivers are
hidden until the next restart, unless `stock_wifi = on`. Holding a page button while it starts, or a file called `UNKINDLE_OFF` on
the drive, leaves it alone.

**Add an app** by copying `device/apps/custom.sh`, and add its download to `apps.txt`. Every push to `main` is tested, and
publishes the setup page.

## Licence and credits

Unkindle is [MIT licensed](LICENSE). Its firewall and sleep helper started in
[Folio OS](https://github.com/acestronautical/folio-os), and its list of Kindle models comes from
[FBInk](https://github.com/NiLuJe/FBInk). [Verso](https://github.com/ShaderCompilation/Verso)
and [KOReader](https://github.com/koreader/koreader) are separate projects under the AGPL-3.0.

Unkindle is not affiliated with Amazon. Kindle is a trademark of Amazon.

<p align="center"><img src="assets/icon.svg" width="140" alt=""></p>

# Unkindle

**Make your Kindle or Kobo just an e-reader.** Unkindle replaces everything you see on it, the home screen, library, store and ads,
with free, open-source software made only for reading. No account needed.

<p align="center"><img src="site/preview.png" width="90%" alt="Kuiwi, which can take the place of the original software: a library of covers, and a page of a book"></p>

### [Set it up →](https://acestronautical.github.io/unkindle/)

This runs in Chrome or Edge on a computer, with nothing to install, and can undo it all. To look around first, try it
[with a pretend Kindle](https://acestronautical.github.io/unkindle/?demo).

**To go back to the original software at any time, press the power button seven times quickly.** Your new software returns at the
next restart.

> [!WARNING]
> **This is experimental, and at your own risk.** Changing how an e-reader starts could stop it working. It has only been tested
> on the two models below.

## Does it work on mine?

| | Status | Can go online? |
|---|---|---|
| Kindle Oasis 3 (2019) | **Works** | Yes |
| Kobo Libra 2 | **Works** | Yes |
| Kindle Oasis 2, Paperwhite 4 | Should work, not tried yet | Yes |
| Kindle Paperwhite 2 and 3, Voyage | Should work, not tried yet | No |
| Kindle Paperwhite 5 and later, Basic (2024), Scribe | May work, not tried yet | No |

Those that cannot go online get their books by cable. Other Kobos do not work yet.

**Please [say how it went](../../discussions/new?category=device-reports)**, whether it worked or not.

**A Kindle** has to be [jailbroken](https://kindlemodding.org/jailbreaking/) first, with firmware 5.12.2.2 or later, no passcode, and
show up as a USB drive, which many from 2024 on do not. The setup page checks it for you. **A Kobo** needs no jailbreak.

## What you can put on it

| | [Kuiwi](https://github.com/acestronautical/kuiwi) | [Verso](https://github.com/ShaderCompilation/Verso) | [KOReader](https://github.com/koreader/koreader) |
|---|---|---|---|
| Good for | Made for Unkindle, with a web browser | Simple reading | The most features |
| Opens | EPUB, MOBI, AZW3, FB2, HTML | EPUB, PDF, FB2, comics | All of those, plus DjVu and more |
| Works on | Oasis 2 and 3, Libra 2 | All Kindles above | All Kindles above |

On a Kindle you can switch between them, or use something of your own. You can also
[try Kuiwi in your browser](https://acestronautical.github.io/kuiwi/). None of them open books that are locked to Amazon or Kobo.

## Adding books

Plug it into a computer, by itself or with Calibre:

- **Kuiwi:** tap **Connect** when it asks.
- **Verso:** tap **Exit to connect to computer** when it asks.
- **KOReader:** tap near the top for the menu, open its last tab, then choose Exit.

Eject it to go back to reading. Kuiwi can also get books over Wi-Fi, in Settings, Extras.

**For Verso, set Calibre to send EPUB.** With the Kindle connected, click the arrow beside **Device**, choose **Configure this
device**, tick **EPUB** and move it to the top.

## If something goes wrong

| | |
|---|---|
| It is frozen, or you want the original software | Press the power button seven times quickly, and wait a minute or two |
| Nothing responds | Hold the power button for about 40 seconds to restart |
| You want to skip Unkindle once | Hold a page button while it starts. On a Kindle, until the home screen has been up for 15 seconds |

If the new software keeps closing as soon as it starts, the original software comes back by itself.

- **Unplug it before you restart it.** Unkindle cannot start while a computer has its drive.
- **On a Kindle, Amazon's software can use Wi-Fi until the new one appears.** Turn on airplane mode before a restart to prevent that.
- **To join a new Wi-Fi network** with Verso or KOReader, go back to Amazon's interface for a moment. Kuiwi does it itself.

## Uninstalling

Open the [setup page](https://acestronautical.github.io/unkindle/) and choose **Uninstall Unkindle**, or **Undo it** for a Kobo. Your
books stay, and after a restart it is as it was before.

Without the page, put an empty file called `UNKINDLE_OFF` on the drive and restart. Unkindle then no longer starts, but its files stay.

## How it works

Nothing of Amazon's or Kobo's is deleted. Their software is stopped each time the device starts, and the new one takes
its place. If that closes, it starts again.

- **On a Kindle,** the jailbreak starts Unkindle. Only what the hardware needs keeps running: power, screen, USB, Bluetooth and
  Wi-Fi. A firewall keeps Amazon's software off the internet. Kindles
  from before 2016 cannot tell one program from another there, so on those, Wi-Fi opens only once Amazon's software is closed.
- **On a Kobo,** all of Kobo's software is stopped. When you go back to it, it stays offline unless you choose otherwise during setup.

<details>
<summary>Settings, for a Kindle</summary>

The setup page covers most of these. They are in `unkindle/unkindle.conf` on the Kindle's drive.

| Setting | Choices |
|---|---|
| `app` | `kuiwi`, `verso`, `koreader`, `custom`, or any file you add to `unkindle/apps/` |
| `strip` | `light` stops only the interface, `standard` also stops background jobs, `full` also stops what only the interface uses |
| `keep`, `also_stop` | Exceptions, by job name. `also_stop = btfd` turns off Bluetooth |
| `network` | `app` lets only your new software online, `off` blocks everything and turns Wi-Fi off |

`unkindle/unkindle.log` and `unkindle/autostart.log` say what happened.

</details>

What is planned is in [Kuiwi's roadmap](https://github.com/acestronautical/kuiwi/blob/main/ROADMAP.md). To build it or add other software, see
[CONTRIBUTING.md](CONTRIBUTING.md).

## Licence and credits

Unkindle is [MIT licensed](LICENSE). Its firewall and sleep helper started in
[Folio OS](https://github.com/acestronautical/folio-os), and its list of Kindle models comes from
[FBInk](https://github.com/NiLuJe/FBInk). [Verso](https://github.com/ShaderCompilation/Verso) and
[KOReader](https://github.com/koreader/koreader) are separate projects under the AGPL-3.0.

Unkindle is not affiliated with Amazon or Rakuten Kobo. Kindle is a trademark of Amazon, and Kobo of Rakuten Kobo.

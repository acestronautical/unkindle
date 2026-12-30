<p align="center"><img src="assets/icon.svg" width="140" alt=""></p>

# Unkindle

**Make your Kindle or Kobo just an e-reader.** Unkindle replaces everything you see on it, the home screen, library, store and ads, with
[Kuiwi](https://github.com/acestronautical/kuiwi): free, open-source software made only for reading. No account needed.

<p align="center"><img src="site/preview.png" width="90%" alt="Kuiwi: a library of covers, and a page of a book"></p>

### [Set it up →](https://acestronautical.github.io/unkindle/)

In Chrome or Edge on a computer, with nothing to install. Or look around first [with a pretend Kindle](https://acestronautical.github.io/unkindle/?demo).

**To go back to the original software, press the power button seven times quickly.** Kuiwi returns at the next restart.

> [!WARNING]
> **This is experimental, and at your own risk.** Changing how an e-reader starts could stop it working.

## Does it work on mine?

| | |
|---|---|
| Kindle Oasis 3, Kindle Voyage, Kobo Libra 2 | **Works** |
| Kindle Oasis 2, Paperwhite 3 and 4 | Not tested, but should work |
| Any other Kindle or Kobo | Not tested. Many may well work. |

Please [say how it went](../../discussions/new?category=device-reports), whether it worked or not.

A Kindle has to be [jailbroken](https://kindlemodding.org/jailbreaking/) first, with firmware 5.12.2.2 or later and no passcode. A Kobo needs
no jailbreak.

## If something goes wrong

- **It is frozen:** press the power button seven times quickly, and wait a minute or two. If nothing happens, hold it for about 40 seconds.
- **It does not start:** unplug it from the computer, then restart it. After three failed starts, the original software stays.
- **You want it gone:** open the [setup page](https://acestronautical.github.io/unkindle/) and choose **Uninstall Unkindle**, or **Undo it** for a Kobo. Your books stay.
  Without the page, put an empty file called `UNKINDLE_OFF` on the drive and restart.

## How it works

Nothing of Amazon's or Kobo's is deleted. Their software is closed each time the device starts, and kept off the internet while Kuiwi
runs. Until Kuiwi appears, Amazon's can still use Wi-Fi. Turn on airplane mode before a restart to prevent that.

[Settings, building it and adding other software](CONTRIBUTING.md) · [What is planned](https://github.com/acestronautical/kuiwi/blob/main/ROADMAP.md)

## Licence and credits

[MIT](LICENSE). The firewall and sleep helper started in [Folio OS](https://github.com/acestronautical/folio-os), and the list of
Kindle models comes from [FBInk](https://github.com/NiLuJe/FBInk).

Not affiliated with Amazon or Rakuten Kobo.

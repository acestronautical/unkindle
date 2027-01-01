<p align="center"><img src="assets/icon.svg" width="140" alt=""></p>

# Unkindle

Unkindle installs [Kuiwi](https://acestronautical.github.io/kuiwi/) on your Kindle or Kobo so your library
becomes your home screen. During startup, Unkindle stops the built-in reading app and many of the programs
it runs in the background. The original software stays installed, so you can switch back.

<p align="center"><img src="https://raw.githubusercontent.com/acestronautical/kuiwi/main/docs/oasis-library.jpg" width="40%" alt="Kuiwi running on a Kindle Oasis"></p>

### [Set it up →](https://acestronautical.github.io/unkindle/)

Use Chrome or Edge on a computer. Read the [setup and recovery guide](https://acestronautical.github.io/unkindle/guide.html)
or practise with a [virtual Kindle](https://acestronautical.github.io/unkindle/?demo) or
[virtual Kobo](https://acestronautical.github.io/unkindle/?demo&kobo). These practice runs use browser storage, not a real reader.

Setup is experimental. Back up important files first. If your reader doesn't start normally,
see [how to switch back](#if-something-goes-wrong).

## Can I install it?

Plug in your reader and check that it shows up as a drive you can copy files to, like a USB stick.
Some readers appear in Calibre but not as a drive you can select in the browser. Setup won't work
with those readers. Don't select a folder copied to your computer.

Kindles need a [jailbreak](https://kindlemodding.org/jailbreaking/), software version 5.12.2.2 or later and the passcode
turned off. Kobos don't need a jailbreak.

| Reader | Status |
|---|---|
| Kindle Oasis 3, Kindle Voyage, Kobo Libra 2 | Tested with published setup |
| Kobo Forma 32 GB | Development build tested; not verified with the published package |
| Kindle Oasis 2, Paperwhite 3 and 4 | Not yet tested |
| Kobo Sage, original Kobo Elipsa | Kuiwi doesn't work with these screens |
| Other models | See the [hardware inventory](https://github.com/acestronautical/kuiwi/blob/main/docs/hardware.md) for model-specific limitations |

If you try it, [share a device report](https://github.com/acestronautical/unkindle/discussions/new?category=device-reports) with your model, software version and what worked or failed.

## If something goes wrong

- **Switch back for one session:** while Unkindle is running, press the power button seven times quickly and wait a minute or two.
  On a Kobo with page buttons, you can also hold one while starting the reader.
- **If the screen stays frozen:** eject the drive if it's mounted, unplug the reader and hold power for about 40 seconds.
- **Disable automatic startup:** create an empty file called `UNKINDLE_OFF` at the top of the reader's drive,
  with no `.txt` extension. Eject and restart. Remove the file and restart to enable Unkindle again.
- **Uninstall:** open [setup](https://acestronautical.github.io/unkindle/) and choose **Uninstall Unkindle** on Kindle
  or **Undo it** on Kobo. Leave the option to delete apps unchecked to keep your notes, highlights and reading positions.

## What happens at startup

Your reader still uses its original operating system to start up and control the hardware.
Unkindle changes which reading app runs on that system. If Kuiwi closes unexpectedly, Unkindle
restarts it. After three crashes in quick succession, it brings back the original home screen.

On Kindle, Unkindle also uses a firewall to restrict network access. Amazon’s software can still use Wi-Fi
before Unkindle takes over. To keep the Kindle offline during startup, turn on airplane mode before restarting.
On Kobo, Unkindle doesn't use a firewall. The installer has a separate **Keep Kobo's own software offline** setting.

[Settings, building it and adding other software](CONTRIBUTING.md) · [What is planned](https://github.com/acestronautical/kuiwi/blob/main/ROADMAP.md)

## Licence and credits

[MIT](LICENSE). The firewall and sleep helper started in [Folio OS](https://github.com/acestronautical/folio-os), and the list of
Kindle models comes from [FBInk](https://github.com/NiLuJe/FBInk).

Not affiliated with Amazon or Rakuten Kobo.

<p align="center"><img src="assets/icon.svg" width="140" alt=""></p>

# Unkindle

Unkindle installs [Kuiwi](https://acestronautical.github.io/kuiwi/) on a Kindle or Kobo and starts it in place
of the usual home screen. The original software stays installed, so you can switch back.

<p align="center"><img src="https://raw.githubusercontent.com/acestronautical/kuiwi/main/docs/oasis-library.jpg" width="40%" alt="Kuiwi running on a Kindle Oasis"></p>

### [Set it up →](https://acestronautical.github.io/unkindle/)

Use Chrome or Edge on a computer. Read the [setup and recovery guide](https://acestronautical.github.io/unkindle/guide.html)
or practise with a [virtual Kindle](https://acestronautical.github.io/unkindle/?demo) or
[virtual Kobo](https://acestronautical.github.io/unkindle/?demo&kobo). These practice runs use browser storage, not a real reader.

> [!WARNING]
> Installation is experimental. A failed installation can prevent your reader from starting.
> Back up important files and read [how to switch back](#if-something-goes-wrong) first.

## Can I install it?

Your computer must see the reader as a writable USB drive. If it only appears as a portable device (MTP),
Unkindle can't use it, even if Calibre can. Don't select a local copy of the reader's folders.

Kindles need a [jailbreak](https://kindlemodding.org/jailbreaking/), firmware 5.12.2.2 or later and the passcode
turned off. Kobos don't need a jailbreak.

| Reader | Status |
|---|---|
| Kindle Oasis 3, Kindle Voyage, Kobo Libra 2 | Tested with published setup |
| Kobo Forma 32 GB | Development build tested; not verified with the published package |
| Kindle Oasis 2, Paperwhite 3 and 4 | Not yet tested |
| Kobo Sage, original Kobo Elipsa | Display controller not supported by Kuiwi |
| Other models | See the [hardware inventory](https://github.com/acestronautical/kuiwi/blob/main/docs/hardware.md) for model-specific limitations |

If you try it, [share a device report](https://github.com/acestronautical/unkindle/discussions/new?category=device-reports) with your model, firmware and what worked or failed.

## If something goes wrong

- **Switch back for one session:** press the power button seven times quickly and wait a minute or two.
  On a Kobo with page buttons, you can also hold one while starting the reader.
- **If the screen stays frozen:** eject the drive if it's mounted, unplug the reader and hold power for about 40 seconds.
- **Disable automatic startup:** create an empty file called `UNKINDLE_OFF` at the top of the reader's drive,
  with no `.txt` extension. Eject and restart. Remove the file and restart to enable Unkindle again.
- **Uninstall:** open [setup](https://acestronautical.github.io/unkindle/) and choose **Uninstall Unkindle** on Kindle
  or **Undo it** on Kobo. Leave the option to delete apps unchecked to keep your notes, highlights and reading positions.

## What happens at startup

Your reader boots its original operating system. Once the hardware is ready, Unkindle stops the built-in
reading interface and many of its background services, then starts Kuiwi in its place. The original kernel
and hardware drivers stay in use. Unkindle restarts Kuiwi if it closes unexpectedly. If it crashes three
times in quick succession, Unkindle brings back the original interface.

On Kindle, Unkindle also uses a firewall to restrict network access. Amazon’s software can still use Wi-Fi
before Unkindle takes over. To keep the Kindle offline during startup, turn on airplane mode before restarting.
On Kobo, Unkindle doesn't use a firewall. The installer has a separate **Keep Kobo's own software offline** setting.

[Settings, building it and adding other software](CONTRIBUTING.md) · [What is planned](https://github.com/acestronautical/kuiwi/blob/main/ROADMAP.md)

## Licence and credits

[MIT](LICENSE). The firewall and sleep helper started in [Folio OS](https://github.com/acestronautical/folio-os), and the list of
Kindle models comes from [FBInk](https://github.com/NiLuJe/FBInk).

Not affiliated with Amazon or Rakuten Kobo.

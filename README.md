# Unkindle

**Choose what starts on your Kindle or Kobo.** Unkindle lets you replace the stock home screen
with [Kuiwi](https://acestronautical.github.io/kuiwi/). Go straight to your library without a shop,
ads or a subscription.

Set it up from a browser on your computer, then unplug and read offline.
The original software stays installed, so you can switch back.

[Open setup](https://acestronautical.github.io/unkindle/) · [Setup and recovery guide](https://acestronautical.github.io/unkindle/guide.html) · [Try Kuiwi](https://acestronautical.github.io/kuiwi/demo/)

<p>
  <img src="https://raw.githubusercontent.com/acestronautical/kuiwi/main/docs/oasis-library.jpg" width="42%" alt="Kuiwi’s library on a Kindle Oasis">
  <img src="https://raw.githubusercontent.com/acestronautical/kuiwi/main/docs/libra-2-page.jpg" width="42%" alt="Kuiwi’s reading menu on a Kobo Libra 2">
</p>

**Setup is experimental.** Back up your files and read [how to switch back](#switch-back-temporarily) first.
You can practise on a [virtual Kindle](https://acestronautical.github.io/unkindle/?demo)
or [virtual Kobo](https://acestronautical.github.io/unkindle/?demo&kobo) without connecting a reader.

## Can I install it?

For a **Tolino Vision Color, Shine 5 or Shine Color**, use the
[read-only model check](https://acestronautical.github.io/unkindle/?tolino&kobo).
It offers a draft device report, not an installation. Tolino firmware uses
a different startup package from the one Unkindle builds for Kobo.

- **Kindle:** [jailbroken](https://kindlemodding.org/jailbreaking/), passcode off. Kuiwi needs a touchscreen.
- **Kobo:** no jailbreak needed. Finish any pending update first.
- **Both:** use Chrome or Edge on a computer. The reader must appear as a writable USB drive.

Optionally **Check compatibility before connecting** by model, generation, codename or short model code. Click **Choose your reader** and select the drive itself. Setup detects Kindle or Kobo locally before asking for write access. If only the Kindle folders match, confirm the drive first. Recognized Tolinos stay read-only. Older Tolinos with a `.tolino` folder can submit an owner-identified model, not an automatic model match.

Basic 6 and Paperwhite 7 names are provisional, not confirmation that the display or USB mode works. Kindle Keyboard and Kindle 4 cannot use this installer, even though Kuiwi now has experimental five-way navigation.

**Untested reader?** You can try setup. Please report your model, firmware and what worked or failed.

**Kindles from 2012 or earlier:** See
[Amazon's May 2026 cutoff](https://www.amazon.com/gp/help/customer/display.html?nodeId=TRXsYxKJr4WTdsVs2P).
Don't reset or deregister one of these readers. You won't be able to register it again.

| Reader | Status |
|---|---|
| Kindle Oasis 3 (2019), Kindle Voyage, Kobo Libra 2 | Tested with the published installer |
| Kobo Forma 32 GB | Tested with a development build, not the published installer |
| Kobo Mini | Experimental: offline reading tested on USB power only |
| Kindle Oasis 2, Paperwhite 3 and 4 | Not yet tested |
| Kobo Sage and original Kobo Elipsa | Experimental screen support. Setup only offers installation or updates with a compatible build. This restriction does not apply to Elipsa 2E. |
| Other models | See the [hardware inventory](https://github.com/acestronautical/kuiwi/blob/main/docs/hardware.md) for model-specific limitations |

<p>
  <img src="site/choose-drive.png" width="48%" alt="Connect: choose the Kindle drive itself">
  <img src="site/review-kobo.png" width="48%" alt="Review: check the Kobo settings before choosing Install">
</p>

On Kindle, **More settings** also lets you choose KOReader or Verso instead of Kuiwi.
[Share a device report](https://github.com/acestronautical/unkindle/discussions/new?category=device-reports) with your model, firmware and what worked or failed.

## Switch back temporarily

Press the power button **seven times quickly** to use Amazon's or Kobo's original software.
Allow a minute or two. On a Kobo with page buttons, you can also hold one during startup.
Restart to open Kuiwi again. If you chose to try it once on Kindle, reopen setup and choose **Change or update** instead.

## If something goes wrong

- **If the screen stays frozen:** eject the drive if it's mounted, unplug the reader and hold power for about 40 seconds.
- **Disable automatic startup:** create an empty file called `UNKINDLE_OFF` at the top of the reader's drive,
  with no `.txt` extension. Eject and restart. Remove the file and restart to enable Unkindle again.
- **Uninstall:** open [setup](https://acestronautical.github.io/unkindle/), select the drive and choose **Uninstall Unkindle**.
  Leave the option to delete apps unchecked to keep your notes, highlights and reading positions.

## What happens at startup

Your reader still uses its original operating system to start up and control the hardware.
Unkindle stops the built-in reading software and related background programs. If Kuiwi closes unexpectedly, Unkindle
restarts it. After three crashes in quick succession, it brings back the original home screen.

On Kindle, Unkindle also uses a firewall to restrict network access. Amazon’s software can still use Wi-Fi
before Unkindle takes over. To keep the Kindle offline during startup, turn on airplane mode before restarting.
On Kobo, Unkindle doesn't use a firewall. The installer has a separate **Keep Kobo's own software offline** setting.

[Settings, building it and adding other software](CONTRIBUTING.md) · [What is planned](https://github.com/acestronautical/kuiwi/blob/main/ROADMAP.md)

## Licence and credits

[MIT](LICENSE). The firewall and sleep helper started in [Folio OS](https://github.com/acestronautical/folio-os), and the list of
Kindle models comes from [FBInk](https://github.com/NiLuJe/FBInk).

Not affiliated with Amazon or Rakuten Kobo.

# Unkindle

**Choose what starts on your Kindle or Kobo.** Unkindle opens [Kuiwi](https://acestronautical.github.io/kuiwi/)
instead of the stock home screen: your library, without a shop, ads or a subscription.

Set it up from a browser on your computer. The original software stays installed, so you can switch back.

[Open setup](https://acestronautical.github.io/unkindle/) · [Setup and recovery guide](https://acestronautical.github.io/unkindle/guide.html) · [Try Kuiwi](https://acestronautical.github.io/kuiwi/demo/)

<p>
  <img src="https://raw.githubusercontent.com/acestronautical/kuiwi/main/docs/oasis-library.jpg" width="42%" alt="Kuiwi’s library on a Kindle Oasis">
  <img src="https://raw.githubusercontent.com/acestronautical/kuiwi/main/docs/libra-2-page.jpg" width="42%" alt="Kuiwi’s reading menu on a Kobo Libra 2">
</p>

**Setup is experimental.** Back up your files and read [how to switch back](#switch-back-temporarily) first.
You can practise on a [virtual Kindle](https://acestronautical.github.io/unkindle/?demo)
or [virtual Kobo](https://acestronautical.github.io/unkindle/?demo&kobo) without connecting a reader.

## Can I install it?

- **Kindle:** [jailbroken](https://kindlemodding.org/jailbreaking/), touchscreen, passcode off.
- **Kobo:** no jailbreak needed. Finish any pending update first.
- **Both:** use Chrome or Edge on a computer. The reader must appear as a writable USB drive.

Tested on **Kindle Oasis 3 (2019), Kindle Voyage, Kobo Libra 2 and Kobo Forma**. Other models may work.
Check the [hardware notes](https://github.com/acestronautical/kuiwi/blob/main/docs/hardware.md) for yours, and please
[tell me how it went](https://github.com/acestronautical/unkindle/discussions/new?category=show-and-tell&title=%5BDevice%5D%20&body=-%20Reader%3A%0A-%20Firmware%3A%0A-%20Kuiwi%20version%3A%0A%0AWhat%20worked%2C%20what%20failed%20and%20where%20setup%20stopped%20%28if%20applicable%29%3A%0A%0A%0ALeave%20out%20your%20serial%20number%20and%20anything%20else%20private.%0A), even if it worked.

**Kindle from 2012 or earlier?** Don't reset or deregister it.
[You can't register it again.](https://www.amazon.com/gp/help/customer/display.html?nodeId=TRXsYxKJr4WTdsVs2P)

<p>
  <img src="site/choose-drive.png" width="48%" alt="Connect: choose the Kindle drive itself">
  <img src="site/review-kobo.png" width="48%" alt="Review: check the Kobo settings before choosing Install">
</p>

Under **More settings**, you can let Kuiwi check for updates and set the clock over Wi-Fi. Both are off unless you turn them on.
On a Kindle, you can also choose KOReader or Verso instead.

## Switch back temporarily

Press the power button **seven times quickly** to use Amazon's or Kobo's original software.
Allow a minute or two. Restart to open Kuiwi again.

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

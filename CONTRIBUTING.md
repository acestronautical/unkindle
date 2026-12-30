# Working on Unkindle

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

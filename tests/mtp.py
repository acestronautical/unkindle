"""Use the pinned responder's fake FunctionFS, never a real USB controller."""
from pathlib import Path
import shlex
import struct
import time
import unittest

from mtp_host import DATA, RD_BUFFER, TIMEOUT, FakeUsb, Host, OK


class Inbox(unittest.TestCase):
    def setUp(self):
        self.usb = FakeUsb()
        self.addCleanup(self.usb.cleanup)
        profile = Path(__file__).resolve().parents[1] / "mtp" / "umtprd.conf"
        config = profile.read_text()
        rows = [shlex.split(line, comments=True) for line in config.splitlines()]
        self.assertEqual([row for row in rows if row[:1] == ["storage"]],
                         [["storage", "/mnt/us/.kuiwi-mtp", "Kuiwi Inbox", "rw"]])
        config = config.replace("/mnt/us/.kuiwi-mtp", self.usb.path("main"))
        config = config.replace("/dev/ffs-kuiwi/", self.usb.dir + "/")
        endpoints = [shlex.split(line) for line in config.splitlines() if "_path " in line]
        self.assertEqual(dict(endpoints), {
            key: self.usb.path(f"ep{i}") for i, key in enumerate(
                ("usb_dev_path", "usb_epin_path", "usb_epout_path", "usb_epint_path")
            )
        })
        Path(self.usb.conf).write_text(config)

    def test_book_round_trip(self):
        self.usb.write("settings.json", b"private", "outside")
        self.usb.write(".pending", b"unfinished")
        self.usb.start()
        host = Host(self.usb)
        self.assertEqual(host.open_session(), OK)
        storage, = host.storage_ids()
        self.assertEqual(host.names(storage), {})
        name = "A book.epub"
        book = bytes(range(256)) * 1024 + b"end"
        code, handle = host.upload(storage, name, book)
        self.assertEqual(code, OK)
        self.assertEqual(host.names(storage), {name: handle})
        self.assertEqual(self.usb.read(name), book)
        self.assertEqual(host.download(handle), (OK, book))
        self.assertEqual(host.delete(handle), OK)
        self.assertEqual(host.names(storage), {})
        self.assertEqual(self.usb.stop(), 0)

    def test_wrong_length_does_not_replace_a_book(self):
        self.usb.start()
        host = Host(self.usb)
        self.assertEqual(host.open_session(), OK)
        storage, = host.storage_ids()
        name = "Original.epub"
        original = b"first edition"
        self.assertEqual(host.upload(storage, name, original)[0], OK)
        for size in (12, 3):
            self.assertEqual(host.send_object_info(storage, name, size)[0], OK)
            self.assertEqual(self.usb.read(name), original)
            self.assertEqual(host.operation(0x100D, data=b"partial")[0], 0x2007)
            if size == 12:
                self.assertEqual(host.operation(0x100D, data=b"12345")[0], 0x2007)
            self.assertEqual(self.usb.read(name), original)
        self.assertEqual(self.usb.stop(), 0)
        self.assertEqual([p.name for p in Path(self.usb.path("main")).iterdir()], [name])

    def begin_upload(self, name, book):
        self.usb.start()
        host = Host(self.usb)
        self.assertEqual(host.open_session(), OK)
        storage, = host.storage_ids()
        self.assertEqual(host.send_object_info(storage, name, len(book))[0], OK)
        host.send_command(0x100D)
        header = struct.pack("<IHHI", len(book) + 12, DATA, 0x100D, host.tx)
        self.usb.eps[2].send((header + book)[:RD_BUFFER])
        path = Path(self.usb.path("main", name))
        deadline = time.monotonic() + TIMEOUT
        while not any(p.stat().st_size == RD_BUFFER - len(header) for p in path.parent.glob(".kuiwi-*")):
            self.assertLess(time.monotonic(), deadline)
            time.sleep(0.01)
        return host, path

    def test_process_loss_preserves_previous_book(self):
        name = "Existing.epub"
        self.usb.write(name, b"first edition")
        _, path = self.begin_upload(name, b"replacement" * RD_BUFFER)
        self.usb.process.kill()
        self.usb.process.wait(TIMEOUT)
        self.assertEqual(path.read_bytes(), b"first edition")
        self.assertEqual(list(path.parent.glob("*.epub")), [path])

    def test_cancel_then_retry_after_reset(self):
        name = "Interrupted.epub"
        book = b"chapter" * RD_BUFFER
        host, path = self.begin_upload(name, book)
        self.assertFalse(path.exists())
        host.cancel()
        self.usb.bus_reset()
        self.assertEqual(list(path.parent.iterdir()), [])
        self.assertEqual(host.open_session(), OK)
        storage, = host.storage_ids()
        self.assertEqual(host.names(storage), {})
        code, handle = host.upload(storage, name, book)
        self.assertEqual(code, OK)
        self.assertEqual(host.names(storage), {name: handle})
        self.assertEqual(host.download(handle), (OK, book))
        self.assertEqual(path.read_bytes(), book)
        self.assertEqual(self.usb.stop(), 0)


if __name__ == "__main__":
    unittest.main()

/* Exits with 0 when a page button is held down right now, 1 when none is. */
#include <fcntl.h>
#include <linux/input.h>
#include <stdio.h>
#include <sys/ioctl.h>
#include <unistd.h>

int main(void) {
    /* The first two are most Kindles', and F23 and F24 Kobos'. The Voyage and some remotes have F23 and Yen. */
    static const int pages[] = {KEY_PAGEUP, KEY_PAGEDOWN, KEY_F23, KEY_YEN, KEY_F24};
    for (int i = 0; i < 32; i++) {
        char path[32];
        unsigned char keys[KEY_MAX / 8 + 1] = {0};
        snprintf(path, sizeof path, "/dev/input/event%d", i);
        int fd = open(path, O_RDONLY | O_NONBLOCK);
        if (fd < 0) continue;
        int got = ioctl(fd, EVIOCGKEY(sizeof keys), keys);
        close(fd);
        if (got < 0) continue;
        for (unsigned k = 0; k < sizeof pages / sizeof *pages; k++)
            if (keys[pages[k] / 8] & (1 << (pages[k] % 8))) return 0;
    }
    return 1;
}

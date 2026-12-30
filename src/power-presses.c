/*
 * Waits until the power button has been pressed seven times within ten seconds, or as often as its argument says (2 to 7), then
 * exits with 0.
 * It only listens, so powerd still sees every press. Exits with 1 when there is no power button to listen to.
 */
#include <fcntl.h>
#include <linux/input.h>
#include <poll.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/ioctl.h>
#include <time.h>
#include <unistd.h>

/* A Paperwhite 4 has two devices for its one button. No finger is quicker than this many milliseconds. */
enum { PRESSES = 7, SECONDS = 10, DEVICES = 32, SAME_PRESS = 60 };

int main(int argc, char **argv) {
    int presses = argc > 1 ? atoi(argv[1]) : PRESSES;
    if (presses < 2 || presses > PRESSES) presses = PRESSES;
    struct pollfd fds[DEVICES];
    int n = 0;
    for (int i = 0; i < DEVICES; i++) {
        char path[32];
        unsigned char keys[KEY_MAX / 8 + 1] = {0};
        snprintf(path, sizeof path, "/dev/input/event%d", i);
        int fd = open(path, O_RDONLY | O_NONBLOCK);
        if (fd < 0) continue;
        if (ioctl(fd, EVIOCGBIT(EV_KEY, sizeof keys), keys) >= 0 && (keys[KEY_POWER / 8] & (1 << (KEY_POWER % 8)))) {
            fds[n].fd = fd;
            fds[n++].events = POLLIN;
        } else {
            close(fd);
        }
    }
    if (n == 0) return 1;

    time_t times[PRESSES] = {0};
    long long last = -SAME_PRESS;
    int next = 0;
    for (;;) {
        if (poll(fds, n, -1) < 0) continue;
        for (int i = 0; i < n; i++) {
            struct input_event event;
            if (fds[i].revents & (POLLERR | POLLHUP)) return 1;
            while (read(fds[i].fd, &event, sizeof event) == sizeof event) {
                if (event.type != EV_KEY || event.code != KEY_POWER || event.value != 1) continue;
                struct timespec now;
                clock_gettime(CLOCK_MONOTONIC, &now);
                long long at = now.tv_sec * 1000LL + now.tv_nsec / 1000000;
                if (at - last < SAME_PRESS) continue;
                last = at;
                times[next] = now.tv_sec + 1;
                next = (next + 1) % presses;
                /* The next slot now holds the first of the last `presses`. */
                if (times[next] && now.tv_sec + 1 - times[next] <= SECONDS) return 0;
            }
        }
    }
}

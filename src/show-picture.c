/* Shows a picture that an app left behind before it closed: show-picture FILE.
 *
 * The app knows the screen, so its file says all there is to do. First come four numbers of 32 bits: the ioctl that redraws
 * the screen, the size of what goes with it, where in the framebuffer the picture starts, and its size in bytes. Then come
 * those two. Exits with 0 once it is on the screen. */
#include <fcntl.h>
#include <stdint.h>
#include <stdlib.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <unistd.h>

static int fill(int fd, void *to, size_t size) {
    for (size_t at = 0; at < size;) {
        ssize_t got = read(fd, (char *)to + at, size - at);
        if (got <= 0) return 0;
        at += got;
    }
    return 1;
}

int main(int argc, char **argv) {
    uint32_t head[4], update[64];
    int from = argc == 2 ? open(argv[1], O_RDONLY) : -1;
    int screen = open("/dev/fb0", O_RDWR);
    if (from < 0 || screen < 0 || !fill(from, head, sizeof head)) return 1;
    if (head[1] > sizeof update || head[2] > 1 << 26 || head[3] > 1 << 26 || !fill(from, update, head[1])) return 1;
    size_t length = (size_t)head[2] + head[3];
    char *memory = mmap(NULL, length, PROT_READ | PROT_WRITE, MAP_SHARED, screen, 0);
    char *picture = malloc(head[3]);
    if (memory == MAP_FAILED || !picture || !fill(from, picture, head[3])) return 1;
    for (uint32_t at = 0; at < head[3]; at++) memory[head[2] + at] = picture[at];
    return ioctl(screen, head[0], update) < 0;
}

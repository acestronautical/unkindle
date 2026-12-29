/*
 * kaf-stub.c
 * Minimal LIPC responder for "com.lab126.kaf" while Amazon's cvm/lab126_gui is stopped.
 * Answers powerd's queries (frameworkStarted=1, delayFrameworkStart=0, currentDisplayMode=0)
 * so the hardware power button, Hall cover sensor, and sleep/wake work cleanly on FW 5.17+.
 *
 * Linked directly against a build-time SONAME stub for liblipc.so.1 with -nostartfiles
 * so it only requires GLIBC_2.4 symbols and runs natively on Kindle glibc 2.20+.
 */
#include <signal.h>
#include <unistd.h>

typedef void LIPC;
typedef int LIPCcode;
typedef LIPCcode (*LipcPropCallback)(LIPC *lipc, const char *property, void *value, void *data);

extern LIPC *LipcOpen(const char *service);
extern void LipcClose(LIPC *lipc);
extern LIPCcode LipcRegisterIntProperty(
    LIPC *lipc,
    const char *property,
    LipcPropCallback getter,
    LipcPropCallback setter,
    void *data);

static volatile sig_atomic_t g_running = 1;

static void write_str(int fd, const char *s) {
    size_t n = 0;
    while (s[n]) n++;
    ssize_t r = write(fd, s, n);
    (void)r;
}

static void handle_sig(int sig) {
    (void)sig;
    g_running = 0;
}

static LIPCcode get_const_int(LIPC *lipc, const char *property, void *value, void *data) {
    (void)lipc;
    (void)property;
    if (value) {
        *(int *)value = (int)(long)data;
    }
    return 0; /* LIPC_OK */
}

void _start(void) {
    signal(SIGTERM, handle_sig);
    signal(SIGINT, handle_sig);
    signal(SIGHUP, handle_sig);

    LIPC *lipc = LipcOpen("com.lab126.kaf");
    if (!lipc) {
        write_str(2, "[kaf-stub] LipcOpen(com.lab126.kaf) failed\n");
        _exit(3);
    }

    LipcRegisterIntProperty(lipc, "frameworkStarted", get_const_int, NULL, (void *)(long)1);
    LipcRegisterIntProperty(lipc, "delayFrameworkStart", get_const_int, NULL, (void *)(long)0);
    LipcRegisterIntProperty(lipc, "currentDisplayMode", get_const_int, NULL, (void *)(long)0);

    write_str(2, "[kaf-stub] Serving com.lab126.kaf (frameworkStarted=1)\n");

    while (g_running) {
        pause();
    }

    write_str(2, "[kaf-stub] Shutting down cleanly\n");
    LipcClose(lipc);
    _exit(0);
}

/* Build-time SONAME stub so GNU ld links DT_NEEDED liblipc.so.1 without Amazon binaries. */
void *LipcOpen(const char *s) { (void)s; return 0; }
void LipcClose(void *h) { (void)h; }
int LipcRegisterIntProperty(void *h, const char *p, void *g, void *s, void *d) {
    (void)h; (void)p; (void)g; (void)s; (void)d; return 0;
}

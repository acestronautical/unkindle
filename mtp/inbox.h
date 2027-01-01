// SPDX-License-Identifier: GPL-3.0-or-later
// Included only by the pinned responder's SendObject implementation.
struct inbox_upload {
    char *target;
    char *pending;
};

static int inbox_start(mtp_ctx *ctx, fs_entry *entry, struct inbox_upload *upload)
{
    char *root = mtp_get_storage_root(ctx, entry->storage_id);
    char *target = build_full_path(ctx->fs_db, root, entry);
    if (!target)
        return -1;

    const char suffix[] = "/.kuiwi-XXXXXX";
    const char *slash = strrchr(target, '/');
    if (!slash) {
        free(target);
        return -1;
    }
    size_t prefix = slash - target;
    char *pending = malloc(prefix + sizeof suffix);
    int fd = -1;
    if (pending) {
        if (!set_storage_giduid(ctx, entry->storage_id)) {
            memcpy(pending, target, prefix);
            memcpy(pending + prefix, suffix, sizeof suffix);
            fd = mkstemp(pending);
        }
        restore_giduid(ctx);
    }
    if (fd < 0) {
        free(target);
        free(pending);
        return -1;
    }
    upload->target = target;
    upload->pending = pending;
    return fd;
}

static int inbox_finish(mtp_ctx *ctx, fs_entry *entry, struct inbox_upload *upload,
                        int fd, int error, int complete)
{
    off64_t size = lseek64(fd, 0, SEEK_END);
    if (size < 0 && !error)
        error = errno;
    if (complete && !error && fsync(fd) < 0)
        error = errno;
    if (close(fd) < 0 && !error)
        error = errno;

    if (set_storage_giduid(ctx, entry->storage_id)) {
        error = EACCES;
    } else {
        if (complete && !error && !ctx->cancel_req) {
            if (rename(upload->pending, upload->target) == 0)
                entry->size = size;
            else
                error = errno;
        } else {
            complete = 0;
        }
        if ((!complete || error) && unlink(upload->pending) < 0)
            PRINT_ERROR("Cannot remove pending inbox upload: %s", strerror(errno));
    }
    restore_giduid(ctx);
    free(upload->target);
    free(upload->pending);
    return error;
}

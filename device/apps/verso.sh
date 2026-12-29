# Verso: https://github.com/ShaderCompilation/Verso
APP_NAME=Verso
APP_DIR="$US/verso"
APP_CMD=./verso
APP_PROCESS=verso
APP_LOG="$US/verso/verso.log"
APP_RESTART_CODES=87

# Skips first-time setup. Existing settings are never touched.
app_prepare() {
    [ -f "$APP_DIR/data/settings.json" ] && return 0
    mkdir -p "$APP_DIR/data" && cp "$US/unkindle/apps/verso-settings.json" "$APP_DIR/data/settings.json"
}

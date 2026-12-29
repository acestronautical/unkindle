# KOReader: https://github.com/koreader/koreader
# Runs reader.lua directly, because koreader.sh starts Amazon's interface again when it ends.
# koreader.sh also installs KOReader's own updates, so update it by copying a new release over.
APP_NAME=KOReader
APP_DIR="$US/koreader"
APP_CMD=./reader.lua
APP_PROCESS=reader.lua
APP_LOG="$US/koreader/crash.log"
APP_RESTART_CODES=85

export LC_ALL=en_US.UTF-8
export KOREADER_DIR="$APP_DIR"
export STARDICT_DATA_DIR=data/dict
export EXT_FONT_DIR="/usr/java/lib/fonts;/mnt/us/fonts"
# What koreader.sh reports when it has stopped the interface itself.
export STOP_FRAMEWORK=yes AWESOME_STOPPED=no CVM_STOPPED=no VOLUMD_STOPPED=yes

# KOReader compares its start script with the copy that script makes, and warns when there is none.
app_prepare() { cp -f "$APP_DIR/koreader.sh" /var/tmp/koreader.sh; }

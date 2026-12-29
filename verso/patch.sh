#!/bin/sh
# Keeps our changes to Verso as patches on top of an official release.
#
#   patch.sh apply [version]   fetch Verso and apply our patches (default: the version in VERSION)
#   patch.sh save              turn the commits in verso/src back into patches
#
# To move to a new release: patch.sh apply v0.7.0. If a patch no longer fits, it stops there: fix the
# files in verso/src, run "git add" and "git am --continue", then patch.sh save.
set -eu
cd "$(dirname "$0")"
here=$(pwd)
url=${VERSO_URL:-https://github.com/ShaderCompilation/Verso}

case "${1:-}" in
    apply)
        version=${2:-$(cat VERSION)}
        [ -d src/.git ] || git clone "$url" src
        cd src
        if [ -n "$(git status --porcelain)" ] || [ -d .git/rebase-apply ]; then
            echo "verso/src has unfinished changes; commit or discard them first" >&2
            exit 1
        fi
        # Commits made here but never saved would be lost.
        if [ -f .git/unkindle-base ] && [ "$(git rev-list --count "$(cat .git/unkindle-base)..HEAD")" -ne \
            "$(find "$here/patches" -name '*.patch' | wc -l)" ]; then
            echo "verso/src has commits that are not in patches/; run patch.sh save first" >&2
            exit 1
        fi
        git fetch --quiet --tags origin
        base=$(git rev-parse --verify --quiet "$version^{commit}") || { echo "no Verso version $version" >&2; exit 1; }
        git checkout --quiet -B unkindle "$base"
        echo "$base" >.git/unkindle-base
        echo "$version" >.git/unkindle-version
        for patch in "$here"/patches/*.patch; do
            [ -f "$patch" ] || continue
            echo "applying $(basename "$patch")"
        done
        set -- "$here"/patches/*.patch
        [ -f "$1" ] && git am --quiet --3way "$@"
        echo "$version" >"$here/VERSION"
        echo "Verso $version is ready in verso/src"
        ;;
    save)
        [ -f src/.git/unkindle-base ] || { echo "run patch.sh apply first" >&2; exit 1; }
        rm -f patches/*.patch
        cp src/.git/unkindle-version VERSION
        git -C src format-patch --quiet --zero-commit --no-signature -o "$here/patches" "$(cat src/.git/unkindle-base)"
        ls patches
        ;;
    *)
        sed -n '4,5s/^# *//p' "$0" >&2
        exit 2
        ;;
esac

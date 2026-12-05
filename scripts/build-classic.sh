#!/bin/sh
# Builds the classic (pre-redesign) app into dist/classic/, next to the new design.
#
# The classic app is the last release before the redesign, frozen at a git ref
# (the `classic` tag by default; CLASSIC_REF overrides it). It is built from its
# own checkout with its own dependencies, so later changes on main never touch it.
# Only its home pages are kept (the English root and the four language folders):
# the shape pages, sitemap, robots.txt and 404 page belong to the new site.
# scripts/classic-page.ts then marks every kept page noindex and adds the bar
# that switches back to the new design.
#
# Run after `npm run build`, from the repository root:  sh scripts/build-classic.sh
set -eu

ref="${CLASSIC_REF:-classic}"
work=".classic-build"

if [ ! -d dist ]; then
  echo "dist/ is missing: run npm run build first" >&2
  exit 1
fi
if [ -e "$work" ]; then
  echo "$work exists from an earlier run: remove it first" >&2
  exit 1
fi

git worktree add --detach "$work" "$ref"
(cd "$work" && npm ci --no-audit --no-fund && npx vite build)

mkdir -p dist/classic
# the app, its assets and the public files it links (favicons, fonts, sample pictures)
for entry in "$work"/dist/*; do
  name=$(basename "$entry")
  case "$name" in
    lithophane-*|sitemap.xml|robots.txt|404.html|CNAME) ;;
    *) cp -R "$entry" dist/classic/ ;;
  esac
done
# the language folders hold the language home and its shape pages: keep only the home
for lang_dir in dist/classic/*/; do
  case "$(basename "$lang_dir")" in
    assets|img|fonts) ;;
    *) for page in "$lang_dir"*/; do [ -d "$page" ] && rm -r "$page"; done ;;
  esac
done

node scripts/classic-page.ts dist/classic

git worktree remove "$work" 2>/dev/null || { rm -r "$work"; git worktree prune; }
echo "classic app built into dist/classic/ from $ref"

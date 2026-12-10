<p align="center">
  <a href="https://jakalijey.github.io/open-source-tree/?u=jakalijey"><img src="docs/tree.webp" width="100%" alt="An open source tree"></a>
</p>

# Open source tree

Your last twelve months of open source, grown into a living 3D tree for your GitHub profile. No badges, no grades, no server: a GitHub Action measures your public work every night and draws a looping scene into your own repository. Click it and you can walk around the tree.

## What grows where

| In the scene | What it is |
|---|---|
| **Leaves** | Pull requests merged into repositories you don't own. One leaf each, coloured by project |
| **Roots** | The projects those pull requests went to. Longer and thicker root, more pull requests |
| **Birds** | The most outside contributors merged into one of your repositories |
| **Seedlings** | Packages that directly depend on yours, and repositories that use them |
| **Fireflies** | Downloads of your packages last month |
| **Stars** | Your public membership of well-known foundations and language projects |
| **Moon** | The best OpenSSF criticality score among your repositories. The higher the score, the fuller the moon |

The branches grow from your username, so no two trees look alike.

## Grow yours

1. Open your profile repository (the one named after you, `you/you`).
2. Add `.github/workflows/open-source-tree.yml`:

```yaml
name: Open source tree

on:
  schedule:
    - cron: "30 3 * * *"
  workflow_dispatch:

permissions:
  contents: write

jobs:
  tree:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: jakalijey/open-source-tree@v1
      - run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add open-source-tree
          git diff --cached --quiet || (git commit -m "Update open source tree" && git push)
```

3. Run it once from the Actions tab, then put this in your `README.md` (change `YOU` to your username):

```html
<a href="https://jakalijey.github.io/open-source-tree/?u=YOU">
  <img src="open-source-tree/tree.webp" width="100%" alt="My open source tree">
</a>
```

The image is redrawn every night. The link opens the live scene: drag to walk around the tree, scroll to come closer.

## Options

| Input | Default | |
|---|---|---|
| `user` | the repository owner | Whose tree to draw |
| `output` | `open-source-tree` | Folder for `tree.webp`, `tree.png` and `tree.json` |
| `packages` | | Extra packages, for example `pypi:requests,npm:left-pad`. npm packages and crates you maintain are found by your login |
| `token` | `github.token` | Token used to read public GitHub data |

## How it is measured

All numbers cover the last twelve months and come from public sources: the GitHub API, npm, PyPI Stats, crates.io and deps.dev. The criticality score follows the default `original_pike` configuration of [OpenSSF criticality_score](https://github.com/ossf/criticality_score), computed over your six most starred repositories.

Run it on your own machine:

```sh
GITHUB_TOKEN=... python measure.py YOU tree.json
pip install playwright && playwright install chromium
python render.py tree.json out
```

## License

MIT. The scene is drawn with [three.js](https://threejs.org) (MIT, included in `scene/lib`).

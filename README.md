# Ground3R Project Page

Static GitHub Pages site for **Ground3R: Streaming 3D Referring Expression Segmentation with Recurrent Multimodal Memory**, for <https://ground3r.github.io/>.

## Page layout

The summary leads into a synchronized RGB and 3D viewer. Select a room with the tabs or arrows, or use the room menu on narrow screens. The viewer plays once. With reduced motion enabled, it opens on the reconstructed scene and waits for replay.

The Overview links to the full paper diagram. Four inline figures connect the memory, proposals, 3D matching and refinement steps to saved model outputs. The diagrams play once on entry. Their point clouds use the existing WebGL viewers. The memory diagram illustrates the first and fifth views of an eight-frame stream. In the armchair example the matched views update with the 3D chain. Reduced motion shows finished diagrams.

Instrument Sans is served locally under the SIL Open Font License in `static/fonts/`. The same family is used throughout the page, including the module labels. The viewer decompresses point clouds in the browser and loads video on request.

## Camera-ready examples

The five Figure 3 cases and two cabinet examples use the same RGB prefixes and common crop as the paper. Rotate the four synchronized views by dragging. The checkbox switches the first view between 2D-Lift (OnlineRefer) and Two-Stage (CUT3R+MTU3D). The other views show MVGGT-streaming, Ground3R, and ground truth.

## Preview locally

```sh
python3 website/tools/serve.py 8765
# Open http://127.0.0.1:8765
```

## Deploy to `ground3r.github.io`

```sh
cd website
git push -u origin main
```

Then enable GitHub Pages on `ground3r/ground3r.github.io` (`Settings -> Pages -> Source: Deploy from a branch -> main / (root)`). `.nojekyll` is already included.

## Re-running asset optimization

The pre-redesign snapshot is preserved in `backups/website_20261211_orig/`. To re-run point-cloud compression and image optimization:

```sh
python3 website/tools/optimize_assets.py
```

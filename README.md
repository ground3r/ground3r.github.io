# Ground3R Project Page

Static GitHub Pages site for **Ground3R: Streaming 3D Referring Expression Segmentation with Recurrent Multimodal Memory**, for <https://ground3r.github.io/>.

## Page layout

The summary leads into a synchronized RGB and 3D viewer. Select a room with the tabs or arrows, or use the room menu on narrow screens. The viewer plays once. With reduced motion enabled, it opens on the reconstructed scene and waits for replay.

The page includes the original architecture image, four interactive method figures, the inline video, abstract, StreamRefer benchmark, detailed results, 3D comparisons, additional demos and applications. All sections are directly accessible. The navigation follows the current section. Older links to `details.html` redirect to the corresponding homepage anchor. Inter is served locally under the SIL Open Font License in `static/fonts/`.

The two plots follow the camera-ready appendix's sequence-length experiment. The source series are the non-reset Ground3R run and MVGGT-causal in the project's `artwork/supplementary/plot_results.py`. Points are measured at powers of two, with no extrapolation after the baseline runs out of memory. The results table reports a separate end-to-end timing measurement for frame 32.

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

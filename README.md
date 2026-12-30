# Rang De

Turns a photo, or one of fifteen gallery paintings, into a step-by-step artwork in ten styles. Van Gogh is the default, and a click on any style under the canvas paints the picture again in it. Runs fully in the browser; photos are never uploaded.

## Run it
You need [Node.js](https://nodejs.org). Nothing else has to be installed.

- `start.bat` starts the app and opens it in your browser
- `stop.bat` stops it

## Publish it
On Coditas Lab: `lab.yml` tells the lab how to run the app. On https://lab.coditas.net choose New app and pick this repo.

Anywhere else: Upload the contents of `public/` as a static site. There is no build step or backend. Without `assets/default_gallery_paintings/` it is about 95 MB, and the largest file is 44 MB. The camera needs an `https://` address.

## Saving
When the last step is done, the painting moves into a frame on the easel, with a title you can change and a slider to compare it with the original.

Save the finished picture as a PNG, or an MP4 of it being painted, brush included, in 20 seconds, 30 seconds or 1 minute. The video can include the sound of painting. It is made in the browser and needs a recent Chrome, Edge or Safari.

## Paint it for real
"Paint it yourself", beside the painting and at the end, or "Print a paint-along sheet" under Save, opens the print window. The sheet has a shopping list, an outline with numbered areas, and every step with its tool, tip and colour mixes. Choose "Save as PDF" there to keep a file.

## Sound
Each tool has its own sound, made in the browser without audio files. The speaker button turns it off, and the choice is remembered.

## Colour and likeness
- Your own photos get richer colour: a backdrop in the colour opposite the subject, coloured shadows and small patches of neighbouring colours. Lightness is kept and skin is changed only a little, so people stay recognisable. Gallery paintings keep their colours.
- Faces are found by a small model and finished in a step of their own. The brush is sized to the face, so strokes stay visible, and the finest one is kept for the eyes, nose and mouth. The main subject also gets extra detail.

## How the order of steps is chosen
- With a main subject (a person, an animal, a bird or a large central object): the subject first with its details, then what is nearest, back to the background.
- Without one, as in a landscape: from the farthest thing to the nearest.
- Paper cutout always goes from back to front, because the pieces are glued on top of each other.
- Highlights are always last.

## Gallery paintings
`public/assets/gallery/gallery.json` holds the names, page colours, order and tips. For each painting there is a picture, a small picture and a `-steps.png` file, in which every part has its own grey value. The app does not use the full-size originals in `default_gallery_paintings/` (about 48 MB), so they can be left out when publishing.

## Structure
    start.bat, stop.bat     start and stop the app on Windows
    server/                 local web server used by the two scripts (not needed online)
    public/                 the website
      index.html
      css/styles.css
      js/app.js             screen and controls
      js/camera.js          takes a photo with the camera
      js/worker.js          runs the three models (what each object is, how far away, where faces are)
      js/vision.js          cleans up outlines, orders elements far to near, traces the pencil outline
      js/painter.js         plans and draws brush strokes
      js/styles.js          the ten art styles
      js/palette.js         enriches the colours of photos, and picks page colours
      js/video.js           makes the MP4 of the painting being painted
      js/sound.js           the sound of each tool, live and in the video
      js/lessons.js         tips and colour mixes
      js/sheet.js           the printable paint-along sheet
      js/finale.js          the framed painting at the end
      js/gallery.js         the carousel, with ready-made steps
      js/tools.js           the brush, knife, pencil or pastel that follows the painting
      assets/               gallery, fonts and style thumbnails
      models/               object, depth and face models
      vendor/               Transformers.js, ONNX Runtime and mp4-muxer

## Credits
- DETR ResNet-50 Panoptic by Facebook AI (Apache-2.0), ONNX export by Xenova. Changed here: weights re-compressed to 8-bit per channel, because the published small version gave wrong masks.
- Depth Anything Small by Lihe Yang et al. (Apache-2.0), ONNX export by Xenova
- YuNet face detection by Shiqi Yu et al. (MIT), from OpenCV Zoo
- Transformers.js (Apache-2.0), ONNX Runtime Web (MIT), mp4-muxer by Vanilagy (MIT), Bricolage Grotesque and Figtree fonts (OFL)

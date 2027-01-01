# Rang De

Turns a photo, or one of fifteen gallery paintings, into a step-by-step artwork in eleven styles. Van Gogh is the default, and a click on any style under the canvas paints the picture again in it. Runs fully in the browser; photos are never uploaded.

## Run it
You need [Node.js](https://nodejs.org). Nothing else has to be installed.

- `start.bat` starts the app and opens it in your browser
- `stop.bat` stops it

## Publish it
On Coditas Lab: `lab.yml` tells the lab how to run the app. On https://lab.coditas.net choose New app and pick this repo. After that, every push to `main` goes live by itself. When a script or the styles changed, raise the `?v=` number in `index.html` first, because the lab lets browsers keep old files for 4 hours.

Anywhere else: Upload the contents of `public/` as a static site. There is no build step or backend. Without `assets/default_gallery_paintings/` it is about 112 MB, and the largest file is 44 MB. The camera needs an `https://` address.

## Saving
When the last step is done, the painting moves into a frame on the easel, with a title you can change and a slider to compare it with the original.

Save the finished picture as a PNG, or make a video of it being painted:

- Made for YouTube (1920 × 1080) or for an Instagram Reel (1080 × 1920).
- YouTube: a timelapse of the whole painting, or real speed. Reel: a timelapse, or close-up clips. The app picks the moments and crops them around the brush.
- From 1 minute to 1 hour, or from 15 seconds to 3 minutes for a Reel. The slider starts at a random length.
- It shows what is selected at the bottom right: the figure, the hand or neither. The sound of painting is optional.

The video is made in the browser and needs a recent Chrome, Edge or Safari. Making it can take longer than the video lasts, so keep the page open.

## The painter
Choose who paints on the home page: Van Gogh or Sahil. Switch between Figure, Hand and None at the bottom right. Hand is the default.

- A 3D hand holds the tool. Brushes, pencils, pens, pastels and tweezers rest in the web of the thumb, the palette knife is held from above, and scissors go around thumb and fingers. The tools are 3D too.
- The arm has an elbow that bends as the hand moves.
- Figure: you see the painter from behind, as large as he would be in front of a real picture, so his legs go past the lower edge. He steps, leans and crouches to reach the brush, so his arm never gets longer. The picture stays whole and still.
- Hand: the picture lies on a table and you look down on it. The painter stands at its edge, leans over it, and changes sides when the brush is out of reach.
- The tool leans with each stroke, the wrist follows a little later, and the fingers bend so they stay on the tool.
- It needs WebGL 2. Without it, the picture is painted without a hand.

## Paint it for real
"Paint it yourself", beside the painting and at the end, or "Print a paint-along sheet" under Save, opens the print window. The sheet has a shopping list, an outline with numbered areas, and every step with its tool, tip and colour mixes. Choose "Save as PDF" there to keep a file.

## Sound
Each tool has its own sound, made in the browser without audio files. The speaker button turns it off, and the choice is remembered.

## Colour and likeness
- Your own photos get richer colour: a backdrop in the colour opposite the subject, coloured shadows and small patches of neighbouring colours. Lightness is kept and skin is changed only a little, so people stay recognisable. Gallery paintings keep their colours.
- Faces are found by a small model and finished in a step of their own. The brush is sized to the face, so strokes stay visible, and the finest one is kept for the eyes, nose and mouth. The main subject also gets extra detail.

## Caricature
- Each face is compared with an average one, and whatever is different is pushed further: a strong jaw gets stronger, a wide smile gets wider. The head and the eyes also grow. It is then drawn in black outlines on white paper, without colour.
- The figure is divided into closed areas, as in a colouring book, and the borders between them are inked. A line can only end at another line or at the edge of the paper, so outlines never break. The background stays white.
- "How funny" in the panel sets how far it goes. The bent photo shows while you drag, and painting starts again when you let go.
- Without a face in the picture, the style makes a plain line drawing.
- The face points come from MediaPipe, which runs on the device and loads only when this style is chosen. The library would send usage figures to Google, so `js/landmarks.js` blocks every request that leaves the app. Keep that block when updating the library.

## Layers
Every area is painted in the same layers, so anyone can follow: one flat colour (the one the area has most of), then the shading, then the light, then blending with smaller strokes. The main subject also gets its details. The panel shows which layer is being painted, with a colour to mix for the base, the shading and the light, and the printed sheet explains them too.
- Coloured pencils and pencil start with a light, even layer. Paper cutouts are stacked, and have no blending.
- Mosaic tiles cannot lie on top of each other, so the main colour goes down first and the darker and lighter tiles fill the gaps.
- A caricature is only outlines, so it has no layers.

## How the order of steps is chosen
- With a main subject (a person, an animal, a bird or a large central object): the subject first with its details, then what is nearest, back to the background.
- Without one, as in a landscape: from the farthest thing to the nearest.
- Paper cutout and caricature always go from back to front, because the shapes lie on top of each other.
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
      js/styles.js          the eleven art styles
      js/caricature.js      exaggerates faces and draws the outlines
      js/landmarks.js       finds 478 points on each face, for the caricature
      js/palette.js         enriches the colours of photos, and picks page colours
      js/video.js           makes the YouTube video or Reel
      js/sound.js           the sound of each tool, live and in the video
      js/lessons.js         tips and colour mixes
      js/sheet.js           the printable paint-along sheet
      js/finale.js          the framed painting at the end
      js/gallery.js         the carousel, with ready-made steps
      js/tools.js           which tool each step uses, how large it is and how it sounds
      js/hand.js            how the hand holds each tool and moves with it
      js/figure.js          the painter: where he stands and how he moves
      js/skeleton.js        the joints of the hand, and fingers that reach for the tool
      js/shapes.js          the 3D shapes of the tools, the palette and the sleeve
      js/render.js          draws the painter, hand and tools with WebGL
      assets/               gallery, fonts and style thumbnails
      models/               object, depth, face, face point, hand and people models
      vendor/               Transformers.js, ONNX Runtime, MediaPipe and mp4-muxer

## Credits
- DETR ResNet-50 Panoptic by Facebook AI (Apache-2.0), ONNX export by Xenova. Changed here: weights re-compressed to 8-bit per channel, because the published small version gave wrong masks.
- Depth Anything Small by Lihe Yang et al. (Apache-2.0), ONNX export by Xenova
- YuNet face detection by Shiqi Yu et al. (MIT), from OpenCV Zoo
- MediaPipe Tasks Vision, its Face Landmarker model and average face, by Google (Apache-2.0). Changed here: the average face is stored as JSON.
- Hand model from WebXR Input Profiles, © 2019 Amazon (MIT)
- Painters from MakeHuman and its community (CC0), see `public/models/people/README.md`
- Transformers.js (Apache-2.0), ONNX Runtime Web (MIT), mp4-muxer by Vanilagy (MIT), Bricolage Grotesque and Figtree fonts (OFL)

# Sprite Boy

Slice an image or video, or draw an animation one frame at a time. Both views edit the same project. Projects stay in this browser unless you save a copy. AI Creator sends the prompt and chosen attachments to Google only when you run it.

[Open the editor](https://gvastethecreator.github.io/sprite-boy/) · [Read the guide](https://gvastethecreator.github.io/sprite-boy/guide/)

## Run on your PC

You can edit and export in the browser without installing anything. Local control and model-based background removal need a bridge running on your computer. The bridge accepts the local editor by default. GitHub Pages provides neither the service nor the model weights.

Install Bun 1.5.0 and Node 26. [Download the source ZIP](https://github.com/gvastethecreator/sprite-boy/archive/refs/heads/main.zip) and extract it. From the project folder run

```sh
bun install --frozen-lockfile --ignore-scripts
bun run dev
```

Open [localhost:20068](http://localhost:20068). Keep using the same browser profile and address to find your autosave. The browser stores localhost and 127.0.0.1 separately.

## Animate by hand

Choose **Animate by hand**. Use **New empty canvas** for pixel drawing, or **Import images** for one frame per file. Pick the pencil, an ink color and a brush size. Drawing over a slice adds a paint layer. The eraser works on an unlocked paint layer at its original size and position.

- **Frame** controls timing, position, scale, opacity, rotation, reflections and the pivot in pixels. Drag the number or its label, or type a value. Double-click its label to reset. In **Layers**, the controls affect just the selected layer.
- **Library** adds slices, images and compositions as frames or overlays. Drop images on **Add assets** to keep them in the library without adding frames. Open an entry to edit its source. Browser library contains reusable images saved locally.
- **Onion** shows earlier and later poses while paused. Set their counts separately. Turn on the grid and magnet to align poses. Hold Alt to bypass snapping.
- **Playback** sets the animation name, speed and loop. Use the buttons above it to add, copy or delete animations. Switch between them in the list.
- In **Compose** use **Grid** to put layers in cells. Select a cell with the arrow keys. **Smart fill** copies its left or upper neighbor into the empty cell. **Swap with** exchanges cells. To exchange dimensions with the slicing grid, choose **Manual → Margins and cell gaps** in **Slice**.
- **Select** lets you tap several frames, then drag them together. On desktop, Shift selects a range and Ctrl or Cmd toggles individual frames. Reverse flips their order. With one frame selected it reverses the whole sequence.

## Start with a sheet or video

1. Drop a PNG, JPEG or WebP on **Slice**, or choose **Try the sample**. For a video, pick the range and sampling rate. The extracted frames open directly in **Animate**.
2. Check the outlines. **Auto** finds the visible artwork. Choose **Manual** and enter columns and rows to keep the same cell size. For a padded grid set margins and gaps and use the outlined frames. **More tools** has the wand, background removal, crop, palette and pixel controls.
3. Choose **Slice**, then **Use these frames**. Play the sequence in **Animate**. Set frames per second, switch looping on or off and move a frame earlier or later. Use **Align frames** for precise positioning and onion skinning.
4. Select **Collisions** and drag a rectangle on the sprite. You can also add a box and edit its coordinates and size. **Open in Compose** places a frame on a canvas where you can add images and adjust layers.
5. Choose **Export** and download a file.

| Output | Contents |
| --- | --- |
| PNG | The selected frame |
| ZIP | Project slices and manifest.json, or rendered frames for a layered or transformed animation |
| GIF | The sequence at its playback speed |
| JSON | Rectangles, pivots, timing and collision boxes |
| Phaser 3 | JavaScript animation configuration with numeric frame references |
| Godot | SpriteFrames data in JSON for a custom importer |

## Keep a copy

Use **Save full project** in Export for a portable `.spriteboy` file with assets, layers, sequences and collision boxes. Open it from the project menu. The menu also accepts earlier JSON projects. Ctrl+S also saves a portable copy. **Save original sheet JSON** keeps the legacy source editor state only. Old browser-only image references need the original browser library. For a layered animation, pair the code with the PNG sheet in Export. GIF supports individual durations. Code formats keep their legacy timing fields. Keep a full project copy before clearing browser storage.

## Keys and touch

Use Tab to move and Enter to choose. Try P for pencil, V for move, E for erase, G for guides and O for onion skin. Ctrl or Cmd with A, D, C or V selects all, duplicates, copies or pastes. Use Ctrl+Z and Ctrl+Y to undo and redo. The arrow keys step through frames, Space toggles playback outside controls and Escape pauses. On a phone, swipe the frame strip and scroll below the picture for settings. The project menu, help and preferences are in the top bar.

See [the local guide](docs/index.html) for the sample and [AGENTS.md](AGENTS.md) for the engine and checks. Sprite Boy is [MIT licensed](LICENSE). The bundled UI has a separate [license](the-kit/LICENSE.md) and [third-party notices](the-kit/THIRD_PARTY_NOTICES.md).

Built with [the-kit by GVASTE](https://github.com/gvastethecreator/the-kit)

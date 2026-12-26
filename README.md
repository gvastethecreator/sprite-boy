# Sprite Boy

Turn a sheet into frames, play a loop, place sprites on a canvas and draw collision boxes. Work stays in your browser.

## Start

Use Bun 1.4.5 and Node 26. From the project folder run

```sh
bun install --frozen-lockfile --ignore-scripts
bun run dev
```

Open [localhost:20068](http://localhost:20068). Keep using the same browser profile and address to find your autosave. The browser stores localhost and 127.0.0.1 separately.

## Make your first animation

1. Drop a PNG, JPEG or WebP on **Slice**, or choose **Try the sample**. For a video, pick the range and frame rate in the import dialog.
2. Check the outlines. **Auto** finds the visible artwork. Choose **Manual** and enter columns and rows to keep the same cell size. **More tools** has the wand, background removal, crop, palette and pixel controls.
3. Choose **Slice**, then **Use these frames**. Play the sequence in **Animate**. Set frames per second, switch looping on or off and move a frame earlier or later. Use **Align frames** for precise positioning and onion skinning.
4. Select **Collisions** and drag a rectangle on the sprite. You can also add a box and edit its coordinates and size. **Open in Compose** places a frame on a canvas where you can add images and adjust layers.
5. Choose **Export** and download a file.

| Output | Contents |
| --- | --- |
| PNG | The selected region |
| ZIP | All project slices and manifest.json |
| GIF | The sequence at its playback speed |
| JSON | Rectangles, pivots, timing and collision boxes |
| Phaser 3 | JavaScript animation configuration with numeric frame references |
| Godot | SpriteFrames data in JSON for a custom importer |

## Keep a copy

Use **Save full project** in Export for a portable `.spriteboy` file with assets, layers, sequences and collision boxes. Open it from the project menu. The menu also accepts earlier JSON projects. The original JSON save command stores the source editor state. Keep a full project copy before clearing browser storage.

## Keys and touch

Use Tab to move and Enter to choose. The arrow keys step through frames, Space toggles playback outside controls and Escape pauses. On a phone, swipe the frame strip and scroll below the picture for settings. The project menu, help and preferences are in the top bar.

See [the local guide](docs/index.html) for the sample and [AGENTS.md](AGENTS.md) for the engine and checks. [MIT license](LICENSE).

# How the cube works

The interactive cube is written for this project, without a 3D library. It turns, plays algorithms and
draws 3x3 and 4x4 cubes on a plain 2D canvas. The code is in [`src/lib/cube/`](../src/lib/cube) and
knows nothing about the page. [`CubeView.svelte`](../src/lib/CubeView.svelte) connects it to the canvas,
the pointer and the keyboard.

```mermaid
flowchart LR
    text["R U R' U'"] -->|parseAlg| moves[Moves]
    moves -->|applyMove| states[One state per move]
    states --> player[CubePlayer]
    player -->|frame| draw[drawCube]
    pointer[Pointer] -->|view| draw
    pointer -->|stickerAt| slot[Sticker under the pointer]
```

| File                                         | What it holds                                    |
| -------------------------------------------- | ------------------------------------------------ |
| [`model.ts`](../src/lib/cube/model.ts)       | Places of the stickers, moves as permutations    |
| [`notation.ts`](../src/lib/cube/notation.ts) | Reading and inverting algorithms                 |
| [`player.ts`](../src/lib/cube/player.ts)     | The timeline of one algorithm                    |
| [`renderer.ts`](../src/lib/cube/renderer.ts) | Camera and 3D drawing                            |
| [`arrows.ts`](../src/lib/cube/arrows.ts)     | Arrows between two stickers                      |
| [`hit.ts`](../src/lib/cube/hit.ts)           | Which sticker is under the pointer               |
| [`grab.ts`](../src/lib/cube/grab.ts)         | Whether a press is a click or turns the cube     |
| [`spin.ts`](../src/lib/cube/spin.ts)         | The turn that goes on after a flick              |
| [`stickers.ts`](../src/lib/cube/stickers.ts) | Names such as `UFR`, and the stickers of a piece |
| [`pieces.ts`](../src/lib/cube/pieces.ts)     | Which real piece a partly shown one can be       |

## State

The middle of the cube is the origin. `x` points right, `y` up and `z` to the front. Layers are 1 apart,
so a 3x3 has layers at -1, 0 and 1, and a 4x4 at -1.5, -0.5, 0.5 and 1.5.

A **slot** is a place for a sticker, given by the position of its cubie and the direction it faces. There
are 54 on a 3x3 and 96 on a 4x4. A **state** is a flat list with one entry per slot, a face letter for the
colour or `null` for a grey sticker. States are never changed, a move returns a new one. The number of
entries tells the size of the cube, so no size has to travel beside a state.

## Moves

A move is an axis, the layers that turn and a number of quarter turns. Faces, wide moves, slices and
rotations of the whole cube are all the same thing with different layers.

A quarter turn sends every slot of its layers to another slot. `permutationOf` works this out once by
turning the positions and directions, then keeps the list of `[from, to]` pairs. Applying a move only
copies entries, with no geometry left.

A small letter means something else on each cube, as cubers write it in the lessons.

| Written       | 3x3          | 4x4                |
| ------------- | ------------ | ------------------ |
| `R`           | outer layer  | outer layer        |
| `r`           | both layers  | inner layer only   |
| `Rw`          | both layers  | both layers        |
| `Rr`          | not a move   | both layers        |
| `M`, `E`, `S` | middle layer | both middle layers |

A case is stored as the algorithm that solves it. Its start is the solved cube with the inverted algorithm
applied, so the picture and the moves cannot disagree.

## Drawing

`drawCube` runs these steps for each frame.

1. **Place.** Each face is a square with a centre and a direction. Faces in the turning layer are rotated
   about the axis of the move, then everything is turned by the yaw and the pitch of the view.
2. **Cull.** A face is skipped when the dot product of its direction and the line to the camera is not
   positive, since it points away.
3. **Project.** A point is scaled by `d / (d - z)`, where `d` is the distance of the camera. This is the
   whole perspective.
4. **Sort.** The remaining squares are ordered by depth and painted from back to front, known as the
   painter's algorithm. Stickers sit slightly above the plastic, so they always win over it.

A resting cube only needs its outer faces. During a move the cut between two layers opens up, so all six
faces of every cubie are drawn as black plastic.

Every cube has the same camera, 24 units away from a cube 3 units wide. Closer, the far side looks
pinched. Without perspective, it seems to swell. A 4x4 is drawn as wide as a 3x3, with smaller cubies.

### Why not WebGL

A lesson can hold hundreds of cubes, and browsers keep only a small number of WebGL contexts alive in a
page. A cube is a few hundred flat squares at most, which a 2D canvas draws with no library to download.

### Other views

- **Back** draws the same frame again from the opposite side, on a small canvas in the corner. The
  cube keeps its size in every view, and glides to the middle when the back view leaves.
- **See-through** outlines the plastic, turns grey stickers to glass and shows coloured ones from behind.

## Playing

`CubePlayer` computes the state after every move at the start and keeps one number, `progress`. At 2.4 the
cube shows the state after two moves, with the third 40% on its way. Stepping, seeking and playing
backwards only change that number.

`tick` moves it on by the time that passed, 520 ms for a quarter turn and 760 ms for a half turn. The
turn is eased only when it is drawn. A pause settles on the nearest whole move, so a cube never rests half
turned. The player does not touch the page, so tests can run it without a browser.

## Touching

- **Turning.** Dragging changes the yaw and the pitch, half a degree per pixel. The pitch stops at 85
  degrees, before the cube would tip over.
- **Flicking.** The speed of the last events is smoothed and then decays by 0.2% each millisecond. Grabbing
  the cube stops it where it is.
- **Picking a sticker**, in the lesson editor. `stickerAt` projects the visible stickers with the same
  camera as the drawing, then tests whether the pointer is inside one. A press that moves less than 4
  pixels with a mouse, or 10 with a finger, is a click and not a drag.

People who ask their device for less motion get no autoplay, no flick, and steps that jump to their end.

## Grey and faded stickers

- **Grey stickers** are left out of the state, so they travel with their pieces like any colour.
- **Faded stickers** turn a darker shade of their own colours, so the rest stands out.
- **The author chooses** what is grey or faded, by sticker, piece, layer or colour. The cube knows
  no solving method, so the same tools fit all of them. Marks are kept beside the state and moved with it.
- **Partly shown pieces** are completed on a 3x3. Many diagrams show one sticker of an edge, and turning
  it would bring up a grey side. `completeShownPieces` looks for a real piece that fits what is shown and
  is not used elsewhere.

## Arrows

An arrow goes from one sticker to another and is stored by their names, such as `UFL>UFR`. It belongs to the
start of a case, so it fades during the first move and comes back with it. An arrow is drawn after the
cube, and only when both of its stickers face the camera.

## Many cubes on one page

A cube draws only near the screen, which an `IntersectionObserver` tells. When it leaves, it pauses and its
canvas shrinks to nothing, because phones limit the memory of all canvases together. The frame loop stops
as soon as nothing moves.

## Checking it

- `bun run verify` looks for impossible pieces in the lessons. It also solves the example on the home page
  with [cubing.js](https://github.com/cubing/cubing.js), since a mistake of this engine would agree with
  itself.
- `bun run test` covers the moves of both sizes, the player, dragging and how the editor stores a cube.

## Limits

- Only 3x3 and 4x4 exist. `CubeSize` and the tables listed by size in `model.ts`, `notation.ts` and
  `stickers.ts` are where another one would start.
- Completing pieces works on a 3x3 only.

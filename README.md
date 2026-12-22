# 28 acres, Onalaska

A 3D copy of a wooded 28 acre lot on State Route 508 near Onalaska, Washington, that you can walk through or fly over. It runs in the browser, on a phone or a computer:

**https://jwillc.github.io/onalaska-508/**

![The farm gate and the two-track into the firs](share.jpg)

## Getting around

| | Computer | Phone |
|---|---|---|
| Walk | W A S D, Shift to run | Left thumb; push all the way to run |
| Look | Mouse | Right thumb |
| Open, push, use | E | The button that appears |
| Map, views, time of day | M | Map button |
| Drone | V, then Space up and C down | Map, then "Fly the drone"; the stick flies where you look |
| Mini map | "Mini map" in the map screen | Same |
| Markers for the swing set and stump | "Show markers" in the map screen | Same |
| Add a tiny house | H | Tick box in the map screen |
| Pop the camper van's top | N, or look up at the roof and press E | Look up at the roof and tap, or tick the box in the map screen |
| Hang out with James | He lives at the van. Walk up and press E to say hi, or pick what he's doing in the map screen | The same, with a tap |
| Van roof | Climb the ladder on the driver's side (top must be down) | Same |
| Van string lights | On at dusk; switch on the tree west of the van | The same, or tick the box in the map screen |

Phones get a lighter version automatically. Add `?full` to the address for the full one, or `?lite` for the light one.

## What is real and what is a guess

- **From public data:** the lot lines (county parcel records), ground heights and the hills around (US Geological Survey), and the highway, marsh, pools and fields (traced from aerial photos).
- **Placed by eye:** the gate and roadside, from street-level photos, and the neighbours' buildings, which are plain shapes.
- **Guessed:** the trail routes, the swing set's look and exact spot, and every single tree and plant.

This is an unofficial model. Don't use it to judge boundaries, wetlands or where anything could be built.

## Running it yourself

There is nothing to install or build. With [Node](https://nodejs.org):

```bash
node serve.mjs
```

Then open http://localhost:5408.

Before pushing a change, run `node stamp.mjs` so visitors' browsers pick it up right away.

It is drawn with [three.js](https://threejs.org). Every tree, texture and sound is made by the code when the page loads.

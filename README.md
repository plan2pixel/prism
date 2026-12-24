# Prism

A neon light puzzle, made for [Tinkerbin](https://tinkerbin.co.uk).

A beam of light enters the grid. Place mirrors to bend it, and a prism to split white light into red, green and blue. Light every target with exactly its own colour. Where two beams meet at a target, their colours mix the way a screen mixes them: red and green make yellow, green and blue make cyan, and red and blue make magenta.

- 36 levels that start with a single mirror and build up to splitting and mixing.
- Tap an empty square to place a piece. Tap a mirror to turn it, and tap again to pick it up. The beam redraws straight away.
- Later levels give you a spare mirror, so solving with the fewest pieces earns three stars.
- Every level is built backwards from a working answer, so each one can be solved.

Play it at **https://plan2pixel.github.io/prism/**

Works in a sandboxed iframe, on phones and in the 16:9 Tinkerbin player. Progress in `localStorage`, sound after the first tap with a mute button, and pause with ❚❚, P or Esc.

```bash
npm install
npm run dev
npm run build
```

Vite and TypeScript with no runtime libraries. MIT licence.

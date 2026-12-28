// Sending a list to the graphics chip. Each kind of car, bike or prop has room for the whole town's worth, and is usually
// drawn two or three times: only the filled places are sent, not the empty ones after them.

const part = (a, n) => {
  if (!a) return;
  a.clearUpdateRanges();
  a.addUpdateRange(0, n * a.itemSize);
  a.needsUpdate = true;
};
/** The places (and colours, and dents) of the first `mesh.count` copies. Wheels stay the colour they came in. */
export function send(mesh, ...more) {
  const n = mesh.count;
  if (!n) return;
  part(mesh.instanceMatrix, n);
  if (!mesh.isWheel) part(mesh.instanceColor, n);
  for (const a of more) part(a, n);
}

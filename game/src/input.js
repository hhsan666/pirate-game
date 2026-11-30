// Keyboard and mouse: what is held, what was pressed this frame, and where the pointer is on the 1024x640 stage.

const BLOCKED = new Set(['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function createInput(canvas, toStage) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 512, y: 320, down: false, clicked: false };
  addEventListener('keydown', (e) => {
    if (BLOCKED.has(e.code)) e.preventDefault();
    if (!held.has(e.code)) pressed.add(e.code);
    held.add(e.code);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  canvas.addEventListener('mousemove', (e) => Object.assign(mouse, toStage(e)));
  canvas.addEventListener('mousedown', (e) => {
    Object.assign(mouse, toStage(e));
    mouse.down = true;
    mouse.clicked = true;
  });
  addEventListener('mouseup', () => (mouse.down = false));
  return {
    mouse,
    held: (...codes) => codes.some((c) => held.has(c)),
    hit: (...codes) => codes.some((c) => pressed.has(c)),
    /** True once per click inside the rectangle. */
    clickIn(x, y, w, h) {
      return mouse.clicked && mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    },
    hover: (x, y, w, h) => mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h,
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}

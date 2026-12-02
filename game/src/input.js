// Input: keyboard plus mouse. The mouse steers toward the cursor while its
// left button is held (and drives), the right button brakes; the keyboard
// always wins when a steering key is held. Clicks on menu buttons are
// reported as named actions the game handles per screen.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, left: false, right: false, movedAt: 0 };
    this.clicked = []; // {x, y} in canvas pixels, consumed by the game
    this.pressed = new Set(); // keys pressed since last takePressed()
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
      this.mouse.movedAt = performance.now();
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) this.mouse.left = true;
      if (e.button === 2) this.mouse.right = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('click', (e) => {
      const r = canvas.getBoundingClientRect();
      this.clicked.push({
        x: ((e.clientX - r.left) / r.width) * canvas.width,
        y: ((e.clientY - r.top) / r.height) * canvas.height,
      });
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.left = false;
      this.mouse.right = false;
    });
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  takePressed() {
    const out = this.pressed;
    this.pressed = new Set();
    return out;
  }

  takeClicks() {
    const out = this.clicked;
    this.clicked = [];
    return out;
  }

  // Driving input for the player: { throttle, brake, steer }.
  // Keyboard first; mouse drive when the left button is held.
  drive(player) {
    let steer = 0;
    if (this.down('ArrowLeft', 'a')) steer -= 1;
    if (this.down('ArrowRight', 'd')) steer += 1;
    let throttle = this.down('ArrowUp', 'w') ? 1 : 0;
    let brake = this.down('ArrowDown', 's') ? 1 : 0;

    if (steer === 0 && this.mouse.left) {
      // Steer toward the cursor: the angle from the car's screen position
      // (the view centre) to the mouse, relative to the car's heading.
      const cx = this.canvas.width / 2;
      const cy = this.canvas.height / 2;
      const want = Math.atan2(this.mouse.y - cy, this.mouse.x - cx);
      let d = want - player.angle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      steer = Math.max(-1, Math.min(1, d * 1.8));
      throttle = 1;
    }
    if (this.mouse.right) brake = 1;
    return { throttle, brake, steer };
  }
}

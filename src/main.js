import { HEIGHT, WIDTH } from "./config.js";
import { Painter } from "./painter.js";

const canvas = document.getElementById("canvas");

function updateDisplaySize() {
  const fit = Math.min(1.0, window.innerWidth / WIDTH, window.innerHeight / HEIGHT);
  canvas.style.width = `${Math.round(WIDTH * fit)}px`;
  canvas.style.height = `${Math.round(HEIGHT * fit)}px`;
}

updateDisplaySize();
const painter = new Painter(canvas, WIDTH, HEIGHT);
let seconds = 0.0;
let paused = false;
let lastTime = performance.now();

window.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    paused = !paused;
  } else if (e.code === "KeyR") {
    seconds = 0.0;
  }
});

window.addEventListener("resize", updateDisplaySize);

function frame(now) {
  const dt = Math.min((now - lastTime) / 1000.0, 0.1);
  lastTime = now;
  if (!paused) seconds += dt;

  const t0 = performance.now();
  painter.draw(seconds);
  painter.scene.adapt((performance.now() - t0) / 1000.0);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

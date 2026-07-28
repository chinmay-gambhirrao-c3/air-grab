/**
 * main.ts — Entry point for Air Grab.
 * Creates the HTML UI shell and initializes the App.
 */
import './style.css';
import { App } from './App';

function createUI(): void {
  const app = document.getElementById('app')!;

  // Canvas
  const canvas = document.createElement('canvas');
  canvas.id = 'scene-canvas';
  app.appendChild(canvas);

  // UI Overlay
  const overlay = document.createElement('div');
  overlay.className = 'ui-overlay';
  overlay.innerHTML = `
    <div class="ui-title">Air Grab</div>
    <div class="ui-stats">
      <div>FPS <span class="value" id="fps-value">—</span></div>
      <div>Tracking <span class="value" id="tracking-value">Searching...</span></div>
      <div>Gesture <span class="value" id="gesture-value">—</span></div>
    </div>
  `;
  app.appendChild(overlay);

  // Webcam preview
  const webcamPreview = document.createElement('div');
  webcamPreview.id = 'webcam-preview';
  app.appendChild(webcamPreview);

  // Debug canvas
  const debugCanvas = document.createElement('canvas');
  debugCanvas.id = 'debug-canvas';
  app.appendChild(debugCanvas);

  // Hint bar
  const hint = document.createElement('div');
  hint.id = 'hint';
  hint.className = 'ui-hint';
  hint.textContent = 'Loading...';
  app.appendChild(hint);
}

/** Bootstrap */
async function init(): Promise<void> {
  createUI();

  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;
  if (!canvas) {
    console.error('Canvas element not found');
    return;
  }

  const app = new App(canvas);
  await app.start();
}

init().catch(console.error);

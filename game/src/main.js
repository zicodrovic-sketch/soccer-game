// Boot and the one loop: read the scene query, then either stage a screenshot
// scene or run the live match. ?scene=kickoff|play|goal|fulltime stages that
// moment from the real game code and sets window.__shotReady once painted;
// without it the title screen waits for the player to kick off.

import { bootGame } from './game.js';
import { paintShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const scene = params.get('scene');

const canvas = document.getElementById('game');
const status = document.getElementById('status');

// Any uncaught error is surfaced on the page itself, so a screenshot run can
// prove the game loaded cleanly instead of failing silently.
window.addEventListener('error', (event) => {
  window.__gameError = String(event.message || event.error || 'unknown error');
});

if (scene) paintShot(canvas, scene);
else bootGame(canvas, status);

// Load the full-size designs and the silent campaign reel only on request.
import { byId, setText } from './art.mjs';

export function installMedia({ sprites }, state) {
  const dialog = byId('media');
  const body = byId('lightbox');
  const download = byId('master-download');

  function show(title, element, file) {
    setText('media-title', title);
    download.href = file;
    body.replaceChildren(element);
    dialog.showModal();
    element.onerror = () => { body.textContent = 'Media unavailable. Reopen to try again.'; };
    element.src = file;
  }

  byId('watch').onclick = () => {
    const reel = document.createElement('video');
    reel.controls = true;
    reel.playsInline = true;
    reel.muted = true;
    reel.setAttribute('aria-label', 'Silent formation flights over the thirteen stages');
    show('Flight Line · Campaign reel', reel, 'campaign-fleet.mp4');
    reel.play().catch(() => { /* The visitor can start playback with the video controls. */ });
  };

  byId('design').onclick = () => {
    const sprite = sprites.get(state.hangar);
    const picture = new Image();
    picture.alt = sprite.name + ' full-resolution artwork';
    show(sprite.name, picture, 'masters/' + sprite.id + '.webp');
  };
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    const reel = body.querySelector('video');
    if (reel) {
      reel.pause();
      reel.removeAttribute('src');
      reel.load();
    }
    body.replaceChildren();
  });
}

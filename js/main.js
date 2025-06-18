import { showMainMenu } from './screens/mainMenu.js';
import { initAudioElements, startMenuMusic } from './services/audio.js';
import { loadAssets } from './services/assets.js';

window.addEventListener('load', async () => {
    initAudioElements();
    await loadAssets();
    showMainMenu();

    startMenuMusic();
});
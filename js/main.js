import { showMainMenu } from './screens/mainMenu.js';
import { initAudioElements } from './services/audio.js';
import { loadAssets } from './services/assets.js';

window.addEventListener('load', async () => {
    initAudioElements();
    await loadAssets();  
    showMainMenu();
});
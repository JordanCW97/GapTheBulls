import { showScreen } from '../screenManager.js';
import { gameView } from './gameView.js';
import { showMainMenu } from './mainMenu.js';

export function showDifficultySelect() {
    console.log("Difficulty selection screen loading...");

    const mainMenu = document.getElementById('mainMenu');
    const howToPlay = document.getElementById('howToPlay');
    const credits = document.getElementById('credits');
    const gameOver = document.getElementById('gameOver');

    [mainMenu, howToPlay, credits, gameOver].forEach(el => {
        if (el) el.style.display = 'none';
    });

    const difficultySelect = document.createElement('div');
    difficultySelect.id = 'difficultySelect';
    difficultySelect.className = 'menu-screen';

    difficultySelect.innerHTML = `
        <div class="menu-center-content">
            <h1 class="menu-title">Select Difficulty</h1>
            
            <div class="difficulty-options">
                <button class="difficulty-button normal" id="normalBtn">
                    <div class="difficulty-name">Normal Mode</div>
                    <div class="difficulty-description">Standard challenge - Full speed ahead!</div>
                </button>
                
                <button class="difficulty-button charlotte" id="charlotteBtn">
                    <div class="difficulty-name">Charlotte Mode</div>
                    <div class="difficulty-description">Gentler pace - Perfect for Lando fans!</div>
                </button>
            </div>
            
            <button class="menu-button back-button" id="backBtn">Back</button>
        </div>
    `;

    document.getElementById('gameContainer').appendChild(difficultySelect);
    difficultySelect.style.display = 'flex';

    document.getElementById('normalBtn').onclick = () => startGameWithDifficulty('normal');
    document.getElementById('charlotteBtn').onclick = () => startGameWithDifficulty('charlotte');
    document.getElementById('backBtn').onclick = () => {
        difficultySelect.remove();
        showMainMenu();
    };

    return {
        teardown: () => {
            if (difficultySelect && difficultySelect.parentNode) {
                difficultySelect.remove();
            }
        }
    };
}

function startGameWithDifficulty(difficulty) {
    window.gameDifficulty = difficulty;

    const difficultySelect = document.getElementById('difficultySelect');
    if (difficultySelect) {
        difficultySelect.remove();
    }

    showScreen(() => gameView(difficulty));
}
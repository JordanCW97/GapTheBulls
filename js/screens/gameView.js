import { state, resetState } from '../services/state.js';
import { images } from '../services/assets.js';
import { setupInputHandlers, removeInputHandlers } from '../services/input.js';
import { startAudio } from '../services/audio.js';
import { submitHighScore, fetchHighScores, renderHighScores } from '../services/storage.js';
import { showScreen } from '../screenManager.js';

let ctx;
let canvas;
let devicePixelRatio = window.devicePixelRatio || 1;
let displayWidth, displayHeight;
let canvasWidth, canvasHeight;
let isMobilePortrait = false;

let currentDifficulty = 'normal';
let difficultyMultiplier = 1.0;

const TARGET_FPS = 60;
const TARGET_FRAME_TIME = 1000 / TARGET_FPS;

export function gameView(difficulty = 'normal') {
    console.log(`Starting game view with difficulty: ${difficulty}`);

    currentDifficulty = difficulty;
    difficultyMultiplier = difficulty === 'charlotte' ? 0.5 : 1.0;

    canvas = document.getElementById('gameCanvas');
    ctx = canvas.getContext('2d');

    resetState();
    setupInputHandlers(onInputStart, onInputEnd);
    startAudio();

    resizeCanvas();
    updateGameDimensions();

    state.player.y = state.groundY - state.player.height;
    state.player.grounded = true;
    state.gameState = 'intro';
    state.gameRunning = true;
    state.grandstandX = displayWidth;
    state.grandstandSpeed = -displayWidth * 0.3;

    state.obstacleSpeed = state.obstacleSpeed * difficultyMultiplier;

    document.getElementById('score').style.display = 'block';
    document.getElementById('speedIndicator').style.display = 'block';
    document.getElementById('instructions').style.display = 'none';
    document.getElementById('introText').style.display = 'block';

    let difficultyIndicator = document.getElementById('difficultyIndicator');
    if (!difficultyIndicator) {
        difficultyIndicator = document.createElement('div');
        difficultyIndicator.id = 'difficultyIndicator';
        difficultyIndicator.className = 'ui';
        document.getElementById('gameContainer').appendChild(difficultyIndicator);
    }

    const difficultyText = difficulty === 'charlotte' ? 'Charlotte Mode' : 'Normal Mode';
    difficultyIndicator.textContent = difficultyText;
    difficultyIndicator.style.display = 'block';

    document.getElementById('mainMenu').style.display = 'none';
    document.getElementById('howToPlay').style.display = 'none';
    document.getElementById('credits').style.display = 'none';
    document.getElementById('gameOver').style.display = 'none';

    state.introStartTime = performance.now();
    state.lastFrameTime = performance.now();
    requestAnimationFrame(gameLoop);

    return {
        teardown: () => {
            state.gameRunning = false;
            removeInputHandlers();
            document.getElementById('score').style.display = 'none';
            document.getElementById('speedIndicator').style.display = 'none';
            document.getElementById('instructions').style.display = 'none';
            document.getElementById('introText').style.display = 'none';

            const difficultyIndicator = document.getElementById('difficultyIndicator');
            if (difficultyIndicator) {
                difficultyIndicator.style.display = 'none';
            }
        }
    };
}

function checkMobilePortrait() {
    isMobilePortrait = window.innerWidth < 768 && window.innerHeight > window.innerWidth;
    return isMobilePortrait;
}

function resizeCanvas() {
    const container = document.getElementById('gameContainer');
    const containerRect = container.getBoundingClientRect();

    displayWidth = containerRect.width;
    displayHeight = containerRect.height;

    checkMobilePortrait();

    canvasWidth = displayWidth * devicePixelRatio;
    canvasHeight = displayHeight * devicePixelRatio;

    canvas.width = canvasWidth;
    canvas.height = canvasHeight;

    canvas.style.width = displayWidth + 'px';
    canvas.style.height = displayHeight + 'px';

    ctx.scale(devicePixelRatio, devicePixelRatio);

    updateGameDimensions();
}

function updateGameDimensions() {
    if (isMobilePortrait) {
        state.player.width = 44;
        state.player.height = 22;
        state.player.x = displayWidth * 0.1;

        state.warningZone = displayWidth * 0.75;
        state.perfectJumpZone = displayWidth * 0.5;

        const baseSpeed = 600;
        state.obstacleSpeed = Math.max(baseSpeed * difficultyMultiplier, baseSpeed * difficultyMultiplier);
        state.obstacleSpawnRate = Math.max(2000, state.obstacleSpawnRate * 1.2);
    } else {
        state.player.width = 50;
        state.player.height = 26;
        state.player.x = displayWidth * 0.1;

        state.warningZone = displayWidth * 0.4;
        state.perfectJumpZone = displayWidth * 0.25;

        const baseSpeed = 800;
        state.obstacleSpeed = baseSpeed * difficultyMultiplier;
    }

    state.maxCar.width = state.player.width;
    state.maxCar.height = state.player.height;
    state.maxCar.x = displayWidth * 0.225;

    state.groundY = displayHeight - Math.min(100, displayHeight * 0.167);
    state.minObstacleGap = Math.max(isMobilePortrait ? 140 : 120, displayWidth * 0.15);

    if (state.player.grounded) {
        state.player.y = state.groundY - state.player.height;
    }
    state.maxCar.y = state.groundY - state.maxCar.height;
}

function onInputStart() {
    if (state.gameState === 'playing') {
        state.isInputDown = true;
        state.startCharging();
    }
}

function onInputEnd() {
    if (state.gameState === 'playing') {
        state.isInputDown = false;
        state.executeJump();
        state.stopCharging();
    }
}

function gameLoop(currentTime) {
    if (!state.gameRunning) return;

    const deltaTime = currentTime - state.lastFrameTime;
    state.lastFrameTime = currentTime;

    state.deltaTimeAccumulator += deltaTime;

    while (state.deltaTimeAccumulator >= TARGET_FRAME_TIME) {
        state.gameTime += TARGET_FRAME_TIME;

        updateGrandstand(TARGET_FRAME_TIME);
        updatePlayer(TARGET_FRAME_TIME);
        updateMaxCar(TARGET_FRAME_TIME);
        updateObstacles(TARGET_FRAME_TIME);
        checkCollisions();

        state.deltaTimeAccumulator -= TARGET_FRAME_TIME;
    }

    ctx.clearRect(0, 0, displayWidth, displayHeight);

    drawBackground(deltaTime);
    drawPlayer();

    if (state.gameState === 'intro' && state.maxCar.visible) {
        drawMaxCar();
    }

    if (state.gameState === 'playing') {
        drawObstacles();
        drawQuotes();
    }

    document.getElementById('score').textContent = `Championship points: ${state.score}`;
    const speedKmh = Math.round((state.obstacleSpeed / 1000) * 3.6 * 10);
    document.getElementById('speedIndicator').textContent = `Speed: ${speedKmh} km/h`;

    requestAnimationFrame(gameLoop);
}

function updateObstacles(deltaTime) {
    if (state.gameState !== 'playing') return;

    const newDifficultyLevel = Math.floor(state.score / (isMobilePortrait ? 4 : 3));
    if (newDifficultyLevel > state.difficultyLevel) {
        state.difficultyLevel = newDifficultyLevel;

        // Base speed calculations
        let baseObstacleSpeed;
        let baseSpawnRate;

        if (isMobilePortrait) {
            if (state.difficultyLevel <= 10) {
                baseSpawnRate = Math.max(1200, 2200 - (state.difficultyLevel * 80));
                baseObstacleSpeed = Math.min(1000, 600 + (state.difficultyLevel * 40));
                state.minObstacleGap = Math.max(120, 140 - (state.difficultyLevel * 2));
                state.obstacleClusterChance = Math.min(0.5, 0.2 + (state.difficultyLevel * 0.02));
            } else {
                baseSpawnRate = Math.max(800, 1200 - ((state.difficultyLevel - 10) * 30));
                baseObstacleSpeed = Math.min(1400, 1000 + ((state.difficultyLevel - 10) * 40));
                state.minObstacleGap = Math.max(100, 120 - ((state.difficultyLevel - 10) * 2));
                state.obstacleClusterChance = Math.min(0.7, 0.5 + ((state.difficultyLevel - 10) * 0.02));
            }
        } else {
            if (state.difficultyLevel <= 15) {
                baseSpawnRate = Math.max(800, 1800 - (state.difficultyLevel * 80));
                baseObstacleSpeed = Math.min(1400, 800 + (state.difficultyLevel * 60));
                state.minObstacleGap = Math.max(90, Math.max(120, displayWidth * 0.15) - (state.difficultyLevel * 3));
                state.obstacleClusterChance = Math.min(0.7, 0.3 + (state.difficultyLevel * 0.025));
            } else {
                baseSpawnRate = Math.max(400, 800 - ((state.difficultyLevel - 15) * 40));
                baseObstacleSpeed = Math.min(2000, 1400 + ((state.difficultyLevel - 15) * 80));
                state.minObstacleGap = Math.max(70, 90 - ((state.difficultyLevel - 15) * 2));
                state.obstacleClusterChance = Math.min(0.9, 0.7 + ((state.difficultyLevel - 15) * 0.02));
            }
        }

        state.obstacleSpeed = baseObstacleSpeed * difficultyMultiplier;
        state.obstacleSpawnRate = baseSpawnRate;
    }

    const adjustedSpawnRate = state.obstacleSpawnRate / difficultyMultiplier;
    const adjustedMinGap = state.minObstacleGap / difficultyMultiplier;

    if (state.gameTime - state.lastObstacleTime >= adjustedSpawnRate) {
        const canSpawn = state.obstacles.length === 0 ||
            (displayWidth - state.obstacles[state.obstacles.length - 1].x) >= adjustedMinGap;

        if (canSpawn) {
            const shouldCluster = Math.random() < state.obstacleClusterChance;

            if (shouldCluster && state.obstacles.length > 0) {
                const clusterSize = 2 + Math.floor(Math.random() * (isMobilePortrait ? 2 : 3));
                const clusterGap = Math.max(40, adjustedMinGap * 0.4);

                for (let i = 0; i < clusterSize; i++) {
                    const x = displayWidth + (i * clusterGap);
                    spawnObstacle(x);
                }
            } else {
                spawnObstacle(displayWidth);
            }

            state.lastObstacleTime = state.gameTime;
        }
    }

    for (let i = state.obstacles.length - 1; i >= 0; i--) {
        state.obstacles[i].x -= state.obstacleSpeed * (deltaTime / 1000);

        if (state.obstacles[i].x + state.obstacles[i].width < 0) {
            state.activeQuotes.push({
                text: state.obstacles[i].quote,
                x: Math.max(100, Math.min(state.player.x + state.player.width / 2, displayWidth - 100)),
                y: state.player.y - 10,
                alpha: 1,
                floatSpeed: 20,
                fadeSpeed: 0.5,
                dx: Math.random() * 20 - 10
            });

            state.obstacles.splice(i, 1);
            state.score += 1;
        }
    }

    for (let i = state.activeQuotes.length - 1; i >= 0; i--) {
        const quote = state.activeQuotes[i];
        quote.x += quote.dx * (deltaTime / 1000);
        quote.y -= quote.floatSpeed * (deltaTime / 1000);
        quote.alpha -= quote.fadeSpeed * (deltaTime / 1000);

        if (quote.alpha <= 0) {
            state.activeQuotes.splice(i, 1);
        }
    }
}

function restartGameWithSameDifficulty() {
    showScreen(() => gameView(currentDifficulty));
}

async function showGameOver() {
    state.gameState = 'gameOver';
    state.gameRunning = false;

    document.getElementById('speedIndicator').style.display = 'none';
    document.getElementById('instructions').style.display = 'none';
    document.getElementById('score').style.display = 'none';

    const difficultyIndicator = document.getElementById('difficultyIndicator');
    if (difficultyIndicator) {
        difficultyIndicator.style.display = 'none';
    }

    const gameOverDiv = document.getElementById('gameOver');

    gameOverDiv.innerHTML = `
        <h2>Terminal Damage!</h2>
        <p>Oops! Max made McLaren look bad again!</p>
        <p id="finalScore">Championship points: ${state.score}</p>

        <div style="margin-top: 20px;">
            <input id="playerNameInput" type="text" placeholder="Enter your name" maxlength="12">
            <button id="submitBtn">Submit Score</button>
        </div>

        <div id="highScoresContainer" style="margin-top: 20px; text-align: center;">
            <h3 style="color: #ff6600;">Drivers Championship</h3>
            <table id="highScoresTable" style="width: 100%; color: white; font-size: 14px; border-collapse: collapse;">
                <thead>
                <tr>
                    <th style="text-align: left; padding: 4px; border-bottom: 1px solid #555; color: white;">Driver</th>
                    <th style="text-align: right; padding: 4px; border-bottom: 1px solid #555; color: white;">Championship points</th>
                </tr>
                </thead>
                <tbody></tbody>
            </table>
        </div>

        <button id="restartBtn">Try Again</button>
        <button id="menuBtn">Main Menu</button>
    `;

    document.getElementById('submitBtn').onclick = async function() {
        if (state.score <= 0) return;

        const nameInput = document.getElementById('playerNameInput');
        const playerName = nameInput.value.trim() || 'Anonymous';

        try {
            await submitHighScore(playerName, state.score);
            nameInput.disabled = true;
            document.getElementById('submitBtn').textContent = 'Submitted!';
            document.getElementById('submitBtn').disabled = true;

            const scores = await fetchHighScores();
            renderHighScores('highScoresTable', scores);
            applyTableStyling();
            addTrophyToTopPlayer();
        } catch (error) {
            console.error('Failed to submit score:', error);
            alert("Failed to submit score. Please try again later.");
        }
    };

    document.getElementById('restartBtn').onclick = function() {
        restartGameWithSameDifficulty();
    };

    document.getElementById('menuBtn').onclick = function() {
        gameOverDiv.style.display = 'none';
        import('./mainMenu.js').then(({ showMainMenu }) => {
            showMainMenu();
        }).catch(() => {
            location.reload();
        });
    };

    gameOverDiv.style.display = 'block';

    try {
        const scores = await fetchHighScores();
        renderHighScores('highScoresTable', scores);

        setTimeout(() => {
            applyTableStyling();
            addTrophyToTopPlayer();
        }, 50);
    } catch (error) {
        console.error('Failed to load high scores:', error);
    }
}

function drawBackground(deltaTime) {
    const gradient = ctx.createLinearGradient(0, 0, 0, displayHeight);
    gradient.addColorStop(0, '#87CEEB');
    gradient.addColorStop(0.7, '#98FB98');
    gradient.addColorStop(1, '#228B22');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, displayWidth, displayHeight);

    drawTrees(deltaTime);

    if (state.grandstandVisible && images.grandstand && images.grandstand.complete) {
        const grandstandWidth = displayWidth * 0.6;
        const grandstandHeight = grandstandWidth * 0.4;
        const y = state.groundY - grandstandHeight - 10;
        ctx.drawImage(images.grandstand, state.grandstandX, y, grandstandWidth, grandstandHeight);
    }

    ctx.fillStyle = '#494241';
    ctx.fillRect(0, state.groundY, displayWidth, displayHeight - state.groundY);

    ctx.fillStyle = 'white';
    const roadLineSpacing = Math.max(80, displayWidth * 0.1);
    const roadScrollSpeed = Math.max(800, displayWidth);
    const roadOffset = ((state.gameTime * roadScrollSpeed) / 1000) % roadLineSpacing;

    for (let i = -roadOffset; i < displayWidth + 50; i += roadLineSpacing) {
        ctx.fillRect(i, state.groundY - 5, 40, 3);
    }
}

function drawTrees(deltaTime) {
    if (images.tree && images.tree.complete) {
        const treeSpacing = Math.max(60, displayWidth * 0.02);
        const scrollSpeed = Math.max(300, displayWidth * 0.375);

        state.backgroundOffset += scrollSpeed * (deltaTime / 1000);
        const startX = -(state.backgroundOffset % treeSpacing);

        for (let i = startX - treeSpacing * 2; i < displayWidth + treeSpacing * 4; i += treeSpacing) {
            const treeSeed = Math.floor((i + state.backgroundOffset) / treeSpacing);
            const rand = Math.abs(Math.sin(treeSeed * 87.42)) % 1;
            const treeScale = 0.9 + rand * 1.4;

            const baseTreeSize = Math.min(200, displayHeight * 3.5);
            const treeWidth = baseTreeSize * treeScale;
            const treeHeight = baseTreeSize * treeScale;
            const treeY = state.groundY - treeHeight;

            ctx.drawImage(images.tree, i - treeWidth / 2, treeY, treeWidth, treeHeight);
        }
    }
}

function cartoonyBounce(t, phase = 0) {
    return Math.sin(t / 130 + phase) * Math.exp(-Math.abs(Math.cos(t / 300 + phase))) * 2.5;
}

function drawCar({image, x, y, width, height, bounce = true, label = '', labelColor = 'white'}) {
    if (image && image.complete && image.naturalWidth > 0) {
        const spriteAspectRatio = image.naturalWidth / image.naturalHeight;
        const scaledWidth = height * spriteAspectRatio;

        if (bounce) {
            const bounceOffset = cartoonyBounce(performance.now(), x * 0.01);
            ctx.drawImage(image, x, y + bounceOffset, scaledWidth, height);

            const scaleY = 1 + Math.sin((performance.now() + x * 7) / 100) * 0.03;
            ctx.save();
            ctx.translate(x + scaledWidth / 2, y + height / 2);
            ctx.scale(1, scaleY);
            ctx.drawImage(image, -scaledWidth / 2, -height / 2, scaledWidth, height);
            ctx.restore();
        } else {
            ctx.drawImage(image, x, y, scaledWidth, height);
        }
    } else {
        ctx.fillStyle = labelColor === 'gold' ? '#FFD700' : (label === 'MCL' ? '#ff6600' : '#1e3a8a');
        ctx.fillRect(x, y, width, height);

        const accentColor = label === 'MCL' ? '#000000' : (labelColor === 'gold' ? '#FFD700' : '#dc2626');
        ctx.fillStyle = accentColor;
        ctx.fillRect(x + width * 0.0625, y + height * 0.125, width * 0.1875, height * 0.2);
        ctx.fillRect(x + width * 0.75, y + height * 0.125, width * 0.1875, height * 0.2);

        ctx.fillStyle = '#333333';
        ctx.beginPath();
        const wheelRadius = height * 0.2;
        ctx.arc(x + width * 0.1875, y + height, wheelRadius, 0, Math.PI * 2);
        ctx.arc(x + width * 0.8125, y + height, wheelRadius, 0, Math.PI * 2);
        ctx.fill();

        if (label) {
            ctx.fillStyle = labelColor;
            ctx.font = `${height * 0.3}px Arial`;
            const textWidth = ctx.measureText(label).width;
            ctx.fillText(label, x + (width - textWidth) / 2, y + height * 0.625);
        }
    }

    if (label === 'MCL' && state.player.isCharging) {
        const barWidth = width;
        const barHeight = 6;
        const chargeTime = state.gameTime - state.player.chargeTime;
        const chargeRatio = Math.min(chargeTime / state.player.maxChargeTime, 1);

        const barX = x;
        const barY = y - barHeight - 4;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(barX, barY, barWidth, barHeight);

        ctx.fillStyle = '#ff6600';
        ctx.fillRect(barX, barY, barWidth * chargeRatio, barHeight);
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 1;
        ctx.strokeRect(barX, barY, barWidth, barHeight);
    }
}

function drawPlayer() {
    drawCar({
        image: images.mclaren,
        x: state.player.x,
        y: state.player.y,
        width: state.player.width,
        height: state.player.height,
        bounce: true,
        label: 'MCL',
        labelColor: 'white'
    });
}

function drawMaxCar() {
    drawCar({
        image: images.redBull,
        x: state.maxCar.x,
        y: state.maxCar.y,
        width: state.maxCar.width,
        height: state.maxCar.height,
        bounce: true,
        label: 'MV',
        labelColor: 'gold'
    });
}

function drawObstacles() {
    for (let obstacle of state.obstacles) {
        const obstacleInView = obstacle.x + obstacle.width > 0 && obstacle.x < displayWidth;
        const showWarning = isMobilePortrait && obstacleInView &&
            obstacle.x > displayWidth - state.warningZone && obstacle.x < displayWidth;
        const showPerfectZone = isMobilePortrait && obstacleInView &&
            obstacle.x > displayWidth - state.perfectJumpZone &&
            obstacle.x < displayWidth - state.perfectJumpZone + 50;

        drawCar({
            image: images.redBull,
            x: obstacle.x,
            y: obstacle.y,
            width: obstacle.width,
            height: obstacle.height,
            bounce: true,
            label: 'RB',
            labelColor: 'white'
        });
    }
}

function drawQuotes() {
    for (let i = state.activeQuotes.length - 1; i >= 0; i--) {
        const quote = state.activeQuotes[i];

        ctx.globalAlpha = Math.max(0, quote.alpha);
        ctx.font = '16px Arial';
        ctx.fillStyle = 'white';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.strokeStyle = 'black';
        ctx.lineWidth = 2;

        ctx.strokeText(quote.text, quote.x, quote.y);
        ctx.fillText(quote.text, quote.x, quote.y);
        ctx.globalAlpha = 1.0;
    }
}

function updateGrandstand(deltaTime) {
    state.grandstandTimer += deltaTime;
    if (!state.grandstandVisible && state.grandstandTimer >= state.nextGrandstandInterval) {
        state.grandstandVisible = true;
        state.grandstandX = displayWidth;
        state.grandstandSpeed = -displayWidth * 0.3;
        state.grandstandTimer = 0;
        state.nextGrandstandInterval = 15000 + Math.random() * 5000;
    }

    if (state.grandstandVisible) {
        state.grandstandX += state.grandstandSpeed * (deltaTime / 1000);
        if (state.grandstandX < -displayWidth * 0.6) {
            state.grandstandVisible = false;
            state.grandstandTimer = 0;
        }
    }
}

function updatePlayer(deltaTime) {
    state.player.velocityY += state.player.gravity * (deltaTime / 1000);
    state.player.y += state.player.velocityY * (deltaTime / 1000);

    const wasGrounded = state.player.grounded;
    if (state.player.y >= state.groundY - state.player.height) {
        state.player.y = state.groundY - state.player.height;
        state.player.velocityY = 0;
        state.player.grounded = true;

        if (!wasGrounded && state.wantsToCharge && !state.player.isCharging) {
            state.player.isCharging = true;
            state.player.chargeTime = state.gameTime;
        }
    } else {
        state.player.grounded = false;
    }
}

function updateMaxCar(deltaTime) {
    if (state.gameState === 'intro') {
        if (state.gameTime > 1000) {
            const accelerationPerSecond = displayWidth * 0.4;
            state.maxCar.speed += accelerationPerSecond * (deltaTime / 1000);
            state.maxCar.x += state.maxCar.speed * (deltaTime / 1000);
        }
        if (state.maxCar.x > displayWidth + state.player.width * 1.25) {
            state.maxCar.visible = false;
        }
        if (state.gameTime >= state.introDuration) {
            state.gameState = 'playing';
            state.lastObstacleTime = state.gameTime;
            document.getElementById('introText').style.display = 'none';
            document.getElementById('instructions').style.display = 'block';
        }
    }
}

function spawnObstacle(x) {
    const obstacleHeight = isMobilePortrait ? 22 : 26;
    const obstacleY = state.groundY - obstacleHeight;

    state.obstacles.push({
        x: x,
        y: obstacleY,
        width: isMobilePortrait ? 44 : 50,
        height: obstacleHeight,
        jumpedOver: false,
        quote: state.overtakeQuotes[Math.floor(Math.random() * state.overtakeQuotes.length)]
    });
}

function checkCollisions() {
    if (state.gameState !== 'playing') return;

    for (let obstacle of state.obstacles) {
        if (state.player.x < obstacle.x + obstacle.width &&
            state.player.x + state.player.width > obstacle.x &&
            state.player.y < obstacle.y + obstacle.height &&
            state.player.y + state.player.height > obstacle.y) {

            state.gameRunning = false;
            showGameOver();
            return;
        }
    }
}

function applyTableStyling() {
    const table = document.getElementById('highScoresTable');
    if (!table) return;

    const cells = table.querySelectorAll('td');
    cells.forEach((cell, index) => {
        cell.style.color = 'white';
        cell.style.padding = '4px';
        cell.style.borderBottom = '1px solid #333';

        if (index % 2 === 0) {
            cell.style.textAlign = 'left';
        } else {
            cell.style.textAlign = 'right';
        }
    });

    const firstRow = table.querySelector('tbody tr:first-child');
    if (firstRow) {
        firstRow.style.backgroundColor = 'rgba(255, 215, 0, 0.15)';
        firstRow.style.fontWeight = 'bold';

        const firstRowCells = firstRow.querySelectorAll('td');
        firstRowCells.forEach(cell => {
            cell.style.color = '#ffd700';
            cell.style.fontWeight = 'bold';
        });
    }
}

function addTrophyToTopPlayer() {
    const table = document.getElementById('highScoresTable');
    if (!table) return;

    const firstRow = table.querySelector('tbody tr:first-child');

    if (firstRow) {
        const playerCell = firstRow.querySelector('td:first-child');
        if (playerCell && !playerCell.textContent.includes('🏆')) {
            playerCell.innerHTML = '🏆 ' + playerCell.textContent;
        }
    }
}

window.addEventListener('resize', () => {
    if (state.gameRunning) {
        clearTimeout(window.resizeTimeout);
        window.resizeTimeout = setTimeout(() => {
            devicePixelRatio = window.devicePixelRatio || 1;
            resizeCanvas();
        }, 100);
    }
});
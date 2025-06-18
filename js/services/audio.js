let backgroundMusic;
let audioToggle;
let isAudioMuted = false;
let audioInitialized = false;
let audioAllowed = false;
let currentTrack = "Smooth Operator";

export function initAudioElements() {
    backgroundMusic = document.getElementById('backgroundMusic');
    audioToggle = document.getElementById('audioToggle');

    backgroundMusic.volume = 0.3;

    if (audioToggle) {
        audioToggle.onclick = toggleAudio;
        updateAudioIcon();
    }

    backgroundMusic.addEventListener('canplaythrough', () => {
        console.log('Audio is ready to play');
        attemptAutoplay();
    });

    backgroundMusic.addEventListener('error', (e) => {
        console.log('Audio loading error:', e);
    });
    
    backgroundMusic.addEventListener('play', () => {
        showNowPlayingBanner();
    });

    attemptAutoplay();
    setupAutoplayFallback();
    createNowPlayingBanner(); 
}

function createNowPlayingBanner() {
    // Create the banner if it doesn't exist
    if (!document.getElementById('nowPlayingBanner')) {
        const banner = document.createElement('div');
        banner.id = 'nowPlayingBanner';
        banner.innerHTML = `
            <div class="banner-content">
                <div class="music-icon">🎵</div>
                <div class="track-info">
                    <div class="now-playing-text">Now Playing</div>
                    <div class="track-name" id="trackName">${currentTrack}</div>
                </div>
                <div class="sound-waves">
                    <div class="wave"></div>
                    <div class="wave"></div>
                    <div class="wave"></div>
                </div>
            </div>
        `;

        document.body.appendChild(banner);
    }
}

function showNowPlayingBanner() {
    const banner = document.getElementById('nowPlayingBanner');
    const trackNameEl = document.getElementById('trackName');

    if (banner && trackNameEl) {
        // Update track name
        trackNameEl.textContent = currentTrack;

        // Show banner with animation
        banner.classList.remove('hide');
        banner.classList.add('show');

        // Hide banner after 3 seconds
        setTimeout(() => {
            hideNowPlayingBanner();
        }, 3000);
    }
}

function hideNowPlayingBanner() {
    const banner = document.getElementById('nowPlayingBanner');
    if (banner) {
        banner.classList.remove('show');
        banner.classList.add('hide');
    }
}

// Function to update the current track name (call this when changing tracks)
export function setCurrentTrack(trackName) {
    currentTrack = trackName;
}

function attemptAutoplay() {
    if (!isAudioMuted && !audioInitialized) {
        backgroundMusic.play().then(() => {
            audioInitialized = true;
            audioAllowed = true;
            console.log('Audio autoplay successful');
            hideStartMusicPrompt();
        }).catch(error => {
            console.log('Audio autoplay blocked by browser:', error);
            showStartMusicPrompt();
        });
    }
}

function setupAutoplayFallback() {
    const interactionEvents = ['click', 'keydown', 'touchstart'];

    function handleFirstInteraction() {
        if (!audioAllowed && !isAudioMuted) {
            startAudio();
        }
        interactionEvents.forEach(event => {
            document.removeEventListener(event, handleFirstInteraction);
        });
    }

    interactionEvents.forEach(event => {
        document.addEventListener(event, handleFirstInteraction);
    });
}

function showStartMusicPrompt() {
    let musicPrompt = document.getElementById('musicPrompt');
    if (!musicPrompt) {
        musicPrompt = document.createElement('div');
        musicPrompt.id = 'musicPrompt';
        musicPrompt.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: rgba(0,0,0,0.9);
            color: white;
            padding: 10px 15px;
            border-radius: 8px;
            cursor: pointer;
            z-index: 1000;
            font-family: Arial, sans-serif;
            font-size: 14px;
            border: 2px solid #ff6600;
            box-shadow: 0 0 15px rgba(255, 102, 0, 0.3);
            text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.8);
            animation: pulse 2s infinite;
        `;
        musicPrompt.textContent = '🎵 Click to enable music';

        musicPrompt.onclick = () => {
            startAudio();
            hideStartMusicPrompt();
        };

        document.body.appendChild(musicPrompt);
    }
    musicPrompt.style.display = 'block';
}

function hideStartMusicPrompt() {
    const musicPrompt = document.getElementById('musicPrompt');
    if (musicPrompt) {
        musicPrompt.style.display = 'none';
    }
}

export function toggleAudio() {
    if (!audioInitialized) {
        initializeAudio();
    }

    isAudioMuted = !isAudioMuted;

    if (isAudioMuted) {
        backgroundMusic.pause();
        hideStartMusicPrompt();
        hideNowPlayingBanner(); // Hide banner when muting
    } else {
        backgroundMusic.play().catch(error => console.log('Failed to play audio:', error));
    }

    updateAudioIcon();
}

export function startAudio() {
    if (!isAudioMuted) {
        if (!audioInitialized) {
            initializeAudio();
        } else {
            backgroundMusic.play().catch(error => console.log('Failed to play audio:', error));
        }
    }
}

export function startMenuMusic() {
    console.log('Starting menu music...');
    if (!isAudioMuted) {
        attemptAutoplay();
    }
}

function initializeAudio() {
    if (!audioInitialized && !isAudioMuted) {
        backgroundMusic.play().then(() => {
            audioInitialized = true;
            audioAllowed = true;
            console.log('Audio initialized and playing successfully');
            hideStartMusicPrompt();
        }).catch(error => {
            console.log('Audio initialization failed:', error);
            showStartMusicPrompt();
        });
    }
}

function updateAudioIcon() {
    if (!audioToggle) return;

    if (isAudioMuted) {
        audioToggle.textContent = '🔇';
        audioToggle.classList.add('muted');
        audioToggle.title = 'Unmute Audio';
    } else {
        audioToggle.textContent = '🔊';
        audioToggle.classList.remove('muted');
        audioToggle.title = 'Mute Audio';
    }
}
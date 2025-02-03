class PoGemonGame {
    constructor() {
        this.pokeballs = 10;
        this.caughtCount = 0;
        this.activePogemons = new Map();
        this.setupEventListeners();
        this.spawnPogemons();
    }

    async getRandomPogemonDescription() {
        try {
            const response = await fetch('/api/ai_completion', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    prompt: `Generate a unique and creative description of a fantasy creature that could be a PoGemon. Include physical characteristics, colors, and distinctive features.

                    interface Response {
                        description: string;
                        name: string;
                    }
                    
                    {
                        "description": "A floating crystalline creature with rainbow-colored prismatic wings and a body made of translucent diamond-like segments that shimmer in the light",
                        "name": "Crystalux"
                    }`,
                    data: ""
                })
            });
            const data = await response.json();
            return data;
        } catch (error) {
            console.error('Error getting PoGemon description:', error);
            return {
                description: "A mysterious creature",
                name: "Unknown"
            };
        }
    }

    async spawnPogemon() {
        const pogemonData = await this.getRandomPogemonDescription();
        const id = 'pogemon-' + Date.now();
        
        // Get random coordinates within 100 meters of user's location
        const position = this.getRandomNearbyPosition();
        
        // Create AR entity
        const entity = document.createElement('a-entity');
        entity.setAttribute('id', id);
        entity.setAttribute('gps-entity-place', `latitude: ${position.lat}; longitude: ${position.lng}`);
        
        // Create image element
        const img = document.createElement('img');
        img.src = `https://placehold.co/200x200/random?text=${encodeURIComponent(pogemonData.name)}`;
        img.id = id + '-img';
        img.alt = pogemonData.description;
        img.className = 'pogemon-image';
        
        entity.appendChild(img);
        document.querySelector('a-scene').appendChild(entity);
        
        this.activePogemons.set(id, {
            entity,
            data: pogemonData,
            position
        });
    }

    getRandomNearbyPosition() {
        return new Promise((resolve) => {
            navigator.geolocation.getCurrentPosition((position) => {
                const lat = position.coords.latitude + (Math.random() - 0.5) * 0.001; // ~100m
                const lng = position.coords.longitude + (Math.random() - 0.5) * 0.001;
                resolve({ lat, lng });
            });
        });
    }

    async spawnPogemons() {
        for (let i = 0; i < 5; i++) {
            await this.spawnPogemon();
        }
    }

    setupEventListeners() {
        const pokeball = document.getElementById('pokeball');
        
        pokeball.addEventListener('touchstart', (e) => {
            if (this.pokeballs <= 0) return;
            
            this.throwPokeball(e);
        });

        // Update UI
        this.updateUI();
    }

    throwPokeball(event) {
        if (this.pokeballs <= 0) return;
        
        const pokeball = document.getElementById('pokeball');
        pokeball.classList.add('throwing');
        
        this.pokeballs--;
        this.updateUI();

        // Check for catches
        this.checkCatch(event);

        setTimeout(() => {
            pokeball.classList.remove('throwing');
        }, 1000);
    }

    checkCatch(event) {
        // Get touch position
        const touch = event.touches[0];
        const touchX = touch.clientX;
        const touchY = touch.clientY;

        // Check each pogemon
        this.activePogemons.forEach((pogemon, id) => {
            const element = document.getElementById(id);
            if (element) {
                const rect = element.getBoundingClientRect();
                
                // Simple hit detection
                if (touchX >= rect.left && touchX <= rect.right &&
                    touchY >= rect.top && touchY <= rect.bottom) {
                    this.catchPogemon(id);
                }
            }
        });
    }

    catchPogemon(id) {
        const pogemon = this.activePogemons.get(id);
        if (pogemon) {
            pogemon.entity.remove();
            this.activePogemons.delete(id);
            this.caughtCount++;
            this.updateUI();
            
            // Spawn a new one to replace it
            this.spawnPogemon();
        }
    }

    updateUI() {
        document.getElementById('pokeball-count').textContent = `Pokeballs: ${this.pokeballs}`;
        document.getElementById('caught-count').textContent = `Caught: ${this.caughtCount}`;
    }
}

// Start the game when document is loaded
document.addEventListener('DOMContentLoaded', () => {
    new PoGemonGame();
});
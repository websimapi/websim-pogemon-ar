class PoGemonGame {
    constructor() {
        this.pokeballs = 10;
        this.caughtCount = 0;
        this.activePogemons = new Map();
        this.lastSpawnTime = 0;
        this.spawnCooldown = 15000; // 15 seconds
        this.map = null;
        this.userMarker = null;
        this.userHeading = 0;
        this.setupMap();
        this.setupEventListeners();
        this.spawnPogemons();
        this.startLocationUpdates();
        this.startOrientationUpdates();
    }

    setupMap() {
        this.map = L.map('minimap', {
            zoomControl: false,
            attributionControl: false
        });
        
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19
        }).addTo(this.map);

        // Create user marker with direction indicator
        const userIcon = L.divIcon({
            className: 'user-marker',
            html: '<div class="user-marker-inner"><div class="direction-indicator"></div></div>',
            iconSize: [20, 20]
        });
        
        this.userMarker = L.marker([0, 0], { icon: userIcon }).addTo(this.map);

        // Set initial map view when we get the first position
        navigator.geolocation.getCurrentPosition((position) => {
            const { latitude, longitude } = position.coords;
            this.map.setView([latitude, longitude], 19);
        });
    }

    startOrientationUpdates() {
        if (window.DeviceOrientationEvent) {
            const handleOrientation = (event) => {
                let heading = null;
                
                if (event.webkitCompassHeading !== undefined) {
                    // iOS
                    heading = event.webkitCompassHeading;
                } else if (event.alpha !== null) {
                    // Android
                    heading = 360 - event.alpha;
                }

                if (heading !== null) {
                    this.userHeading = heading;
                    const directionIndicator = document.querySelector('.direction-indicator');
                    if (directionIndicator) {
                        directionIndicator.style.transform = `rotate(${heading}deg)`;
                    }
                }
            };

            if (typeof DeviceOrientationEvent.requestPermission === 'function') {
                // iOS 13+ requires permission
                DeviceOrientationEvent.requestPermission()
                    .then(permissionState => {
                        if (permissionState === 'granted') {
                            window.addEventListener('deviceorientation', handleOrientation, true);
                        }
                    })
                    .catch(console.error);
            } else {
                // Non iOS 13+
                window.addEventListener('deviceorientation', handleOrientation, true);
            }
        }
    }

    startLocationUpdates() {
        navigator.geolocation.watchPosition((position) => {
            const { latitude, longitude } = position.coords;
            this.userMarker.setLatLng([latitude, longitude]);
            this.map.setView([latitude, longitude], 18);
        });
    }

    async spawnPogemon() {
        const currentTime = Date.now();
        if (currentTime - this.lastSpawnTime < this.spawnCooldown) {
            return;
        }
        
        const pogemonData = await this.getRandomPogemonDescription();
        const id = 'pogemon-' + Date.now();
        
        // Get user's current position
        const position = await this.getRandomNearbyPosition();
        
        // Create AR entity
        const entity = document.createElement('a-entity');
        entity.setAttribute('id', id);
        entity.setAttribute('look-at', '[gps-camera]');
        entity.setAttribute('gps-entity-place', `latitude: ${position.lat}; longitude: ${position.lng}`);
        entity.setAttribute('scale', '2 2 2'); // Increased scale for better visibility
        
        // Create image plane
        const plane = document.createElement('a-plane');
        plane.setAttribute('material', 'transparent: true; opacity: 0.99'); // Slightly less than 1 to fix z-fighting
        plane.setAttribute('width', '1');
        plane.setAttribute('height', '1');
        plane.setAttribute('position', '0 0 0');
        
        // Create and setup image
        const imgUrl = `https://placehold.co/400x400/random?text=${encodeURIComponent(pogemonData.name)}`;
        const img = document.createElement('img');
        img.crossOrigin = "anonymous";
        img.src = imgUrl;
        img.id = `${id}-img`;
        
        // Add to assets
        const assets = document.querySelector('a-assets');
        assets.appendChild(img);
        
        // Set image as material once loaded
        img.onload = () => {
            plane.setAttribute('material', `src: #${img.id}; transparent: true; opacity: 0.99`);
        };
        
        entity.appendChild(plane);
        document.querySelector('a-scene').appendChild(entity);

        // Add map marker
        const pogemonIcon = L.divIcon({
            className: 'pogemon-marker',
            html: '<div class="pogemon-marker-inner"></div>',
            iconSize: [15, 15]
        });

        const marker = L.marker([position.lat, position.lng], {
            icon: pogemonIcon
        }).addTo(this.map);
        
        this.activePogemons.set(id, {
            entity,
            data: pogemonData,
            position,
            marker
        });

        this.showSpawnNotification(pogemonData.name);
        this.lastSpawnTime = currentTime;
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

    async getRandomNearbyPosition() {
        return new Promise((resolve) => {
            navigator.geolocation.getCurrentPosition((position) => {
                // Reduce spawn radius to ~25 meters (0.00025 degrees is roughly 25 meters)
                const lat = position.coords.latitude + (Math.random() - 0.5) * 0.0005;
                const lng = position.coords.longitude + (Math.random() - 0.5) * 0.0005;
                resolve({ lat, lng });
            });
        });
    }

    async spawnPogemons() {
        for (let i = 0; i < 5; i++) {
            await this.spawnPogemon();
            await new Promise(resolve => setTimeout(resolve, this.spawnCooldown));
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
            pogemon.marker.remove(); // Remove map marker
            this.activePogemons.delete(id);
            this.caughtCount++;
            this.updateUI();
            
            // Spawn a new one to replace it
            this.spawnPogemon();
        }
    }

    showSpawnNotification(name) {
        const notification = document.getElementById('spawn-notification');
        notification.textContent = `A wild ${name} appeared!`;
        notification.classList.add('show');
        
        setTimeout(() => {
            notification.classList.remove('show');
        }, 2000);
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
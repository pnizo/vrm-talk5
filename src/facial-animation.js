export class FacialAnimationSystem {
    constructor() {
        this.expressions = {
            neutral: 'neutral',
            fun: 'happy',      // fun -> happy
            sorrow: 'sad',     // sorrow -> sad
            angry: 'angry',
            joy: 'happy',      // joy -> happy (same as fun)
            surprised: 'surprised',
            close: 'blink',    // close -> blink
            close_r: 'blinkRight', // close_r -> blinkRight
            close_l: 'blinkLeft',   // close_l -> blinkLeft
            relaxed: 'relaxed'  // Add relaxed expression
        };

        this.phonemes = {
            a: 'aa',  // a -> aa
            i: 'ih',  // i -> ih
            u: 'ou',  // u -> ou
            e: 'ee',  // e -> ee
            o: 'oh'   // o -> oh
        };

        this.currentExpression = 'neutral';
        this.currentPhoneme = null;
        this.isLipSyncing = false;
        this.expressionIntensity = 1.0;
        this.phonemeIntensity = 0.8;
        
        this.transitionDuration = 0.4;
        this.currentTransition = null;
        this.phonemeTransition = null;
    }

    setExpression(vrm, expression, intensity = 1.0) {
        if (!vrm || !vrm.expressionManager) return;

        const expressionManager = vrm.expressionManager;
        
        // Clear all expressions first
        Object.values(this.expressions).forEach(expr => {
            expressionManager.setValue(expr, 0);
        });
        
        // Set the target expression (skip if neutral)
        if (expression && expression !== 'neutral') {
            if (this.expressions[expression]) {
                const actualExpr = this.expressions[expression];
                expressionManager.setValue(actualExpr, intensity);
            } else {
                expressionManager.setValue(expression, intensity);
            }
        }
        // If expression is 'neutral', we just leave all expressions at 0

        this.currentExpression = expression;
        this.expressionIntensity = intensity;
        
        // Force update immediately after setting expression
        expressionManager.update();
        
        console.log(`Expression set: ${expression} (intensity: ${intensity}), current: ${this.currentExpression}`);
    }

    setPhoneme(vrm, phoneme, intensity = 0.8) {
        if (!vrm || !vrm.expressionManager) return;

        // Use smooth transition for phoneme changes
        this.transitionToPhoneme(vrm, phoneme, intensity, 0.1); // 100ms transition
    }

    transitionToPhoneme(vrm, targetPhoneme, intensity = 0.8, duration = 0.1) {
        if (!vrm || !vrm.expressionManager) return;

        const expressionManager = vrm.expressionManager;

        // Cancel any existing phoneme transition
        if (this.phonemeTransition) {
            this.phonemeTransition.cancel = true;
        }

        // Get current phoneme values
        const currentValues = {};
        Object.values(this.phonemes).forEach(ph => {
            currentValues[ph] = expressionManager.getValue ? expressionManager.getValue(ph) : 0;
        });

        // Set target values
        const targetValues = {};
        Object.values(this.phonemes).forEach(ph => {
            targetValues[ph] = 0; // Clear all by default
        });

        // Set target phoneme
        if (targetPhoneme && this.phonemes[targetPhoneme]) {
            const actualPhoneme = this.phonemes[targetPhoneme];
            targetValues[actualPhoneme] = intensity;
        } else if (targetPhoneme) {
            targetValues[targetPhoneme] = intensity;
        }

        // Create transition
        const transition = {
            startTime: Date.now(),
            duration: duration * 1000,
            currentValues: { ...currentValues },
            targetValues: { ...targetValues },
            cancel: false
        };

        this.phonemeTransition = transition;
        this.currentPhoneme = targetPhoneme;
        this.isLipSyncing = targetPhoneme !== null;

        const animate = () => {
            if (transition.cancel) return;

            const elapsed = Date.now() - transition.startTime;
            const progress = Math.min(elapsed / transition.duration, 1);
            const eased = this.easeInOut(progress);

            // Interpolate values
            Object.keys(transition.targetValues).forEach(phoneme => {
                const startValue = transition.currentValues[phoneme] || 0;
                const endValue = transition.targetValues[phoneme];
                const currentValue = startValue + (endValue - startValue) * eased;
                
                expressionManager.setValue(phoneme, currentValue);
            });

            // Force update
            expressionManager.update();

            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                this.phonemeTransition = null;
            }
        };

        requestAnimationFrame(animate);
    }

    clearPhonemes(vrm) {
        if (!vrm || !vrm.expressionManager) return;

        // Use smooth transition to clear phonemes
        this.transitionToPhoneme(vrm, null, 0, 0.15); // 150ms transition to neutral
    }

    transitionToExpression(vrm, targetExpression, duration = 0.2) {
        
        if (!vrm) {
            console.warn('Missing VRM - cannot transition expression');
            return;
        }
        
        if (!vrm.expressionManager) {
            console.warn('Missing expressionManager - cannot transition expression');
            return;
        }
        
        // Remove the early return for same expression - always apply the expression
        // This ensures neutral can be reapplied to reset expression state

        if (this.currentTransition) {
            this.currentTransition.cancel = true;
        }

        const transition = {
            startTime: Date.now(),
            duration: duration * 1000,
            fromExpression: this.currentExpression,
            toExpression: targetExpression,
            cancel: false
        };

        this.currentTransition = transition;
        
        console.log(`Starting expression transition: ${transition.fromExpression} -> ${transition.toExpression} (${duration}s)`);

        const animate = () => {
            if (transition.cancel) return;

            const elapsed = Date.now() - transition.startTime;
            const progress = Math.min(elapsed / transition.duration, 1);
            const eased = this.easeInOut(progress);

            if (!vrm || !vrm.expressionManager) return;

            const expressionManager = vrm.expressionManager;
            
            // Map the expressions properly
            const fromExpr = this.expressions[transition.fromExpression] || transition.fromExpression;
            const toExpr = this.expressions[transition.toExpression] || transition.toExpression;
            
            // Special handling for neutral expression
            const isTransitioningToNeutral = transition.toExpression === 'neutral';
            
            Object.values(this.expressions).forEach(expr => {
                let value = 0;
                if (expr === fromExpr && !isTransitioningToNeutral) {
                    // Fade out the current expression
                    value = (1 - eased) * this.expressionIntensity;
                } else if (expr === fromExpr && isTransitioningToNeutral) {
                    // Fade out to neutral (0 intensity)
                    value = (1 - eased) * this.expressionIntensity;
                } else if (expr === toExpr && !isTransitioningToNeutral) {
                    // Fade in the target expression
                    value = eased * this.expressionIntensity;
                }
                // If transitioning to neutral, all other expressions stay at 0
                
                expressionManager.setValue(expr, value);
            });

            // Force update
            expressionManager.update();

            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                this.currentExpression = targetExpression;
                this.currentTransition = null;
                console.log(`Expression transition completed: now at ${targetExpression}`);
            }
        };

        requestAnimationFrame(animate);
    }

    easeInOut(t) {
        return t * t * (3 - 2 * t);
    }

    update(vrm) {
        if (!vrm || !vrm.expressionManager) return;
        
        // Force update the expression manager
        vrm.expressionManager.update();
    }

    getAvailableExpressions(vrm) {
        if (!vrm || !vrm.expressionManager) return [];
        
        const available = [];
        
        // First check our predefined expressions
        Object.values(this.expressions).forEach(expr => {
            if (vrm.expressionManager.getExpression(expr)) {
                available.push(expr);
            }
        });
        
        // Also get all available expressions from the VRM model
        const allExpressions = [];
        if (vrm.expressionManager.expressionMap) {
            let expressionNames = [];
            
            // Try different ways to access expression names
            if (typeof vrm.expressionManager.expressionMap.keys === 'function') {
                expressionNames = Array.from(vrm.expressionManager.expressionMap.keys());
            } else if (vrm.expressionManager.expressionMap instanceof Map) {
                expressionNames = Array.from(vrm.expressionManager.expressionMap.keys());
            } else if (typeof vrm.expressionManager.expressionMap === 'object') {
                expressionNames = Object.keys(vrm.expressionManager.expressionMap);
            }
            
            allExpressions.push(...expressionNames);
        }
        
        
        return available;
    }

    getAvailablePhonemes(vrm) {
        if (!vrm || !vrm.expressionManager) return [];
        
        const available = [];
        Object.values(this.phonemes).forEach(phoneme => {
            if (vrm.expressionManager.getExpression(phoneme)) {
                available.push(phoneme);
            }
        });
        
        return available;
    }
}
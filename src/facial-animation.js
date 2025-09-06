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
        if (!this._validateVRM(vrm)) return;

        const expressionManager = vrm.expressionManager;
        
        // Clear all expressions first
        this._setExpressionValues(expressionManager, this.expressions, {});
        
        // Set the target expression (skip if neutral)
        if (expression && expression !== 'neutral') {
            const targetValues = {};
            const actualExpr = this._mapExpression(expression);
            targetValues[actualExpr] = intensity;
            this._setExpressionValues(expressionManager, { [expression]: actualExpr }, targetValues);
        }

        this.currentExpression = expression;
        this.expressionIntensity = intensity;
        
        this._forceUpdate(expressionManager);
        
        console.log(`Expression set: ${expression} (intensity: ${intensity}), current: ${this.currentExpression}`);
    }

    setPhoneme(vrm, phoneme, intensity = 0.8) {
        if (!this._validateVRM(vrm)) return;

        // Use smooth transition for phoneme changes
        this.transitionToPhoneme(vrm, phoneme, intensity, 0.1); // 100ms transition
    }

    transitionToPhoneme(vrm, targetPhoneme, intensity = 0.8, duration = 0.1) {
        if (!this._validateVRM(vrm)) return;

        // Cancel existing transition
        this._cancelTransition('phonemeTransition');

        // Get current and target values
        const currentValues = this._getCurrentValues(vrm.expressionManager, this.phonemes);
        const targetValues = this._buildTargetValues(this.phonemes, targetPhoneme, intensity);

        // Start transition
        this.phonemeTransition = this._createTransition(duration, currentValues, targetValues);
        this.currentPhoneme = targetPhoneme;
        this.isLipSyncing = targetPhoneme !== null;

        this._startAnimation(vrm.expressionManager, this.phonemeTransition, () => {
            this.phonemeTransition = null;
        });
    }

    clearPhonemes(vrm) {
        if (!this._validateVRM(vrm)) return;

        // Use smooth transition to clear phonemes
        this.transitionToPhoneme(vrm, null, 0, 0.15); // 150ms transition to neutral
    }

    transitionToExpression(vrm, targetExpression, duration = 0.2) {
        if (!this._validateVRM(vrm)) return;
        
        // Cancel existing transition
        this._cancelTransition('currentTransition');

        const transition = {
            startTime: Date.now(),
            duration: duration * 1000,
            fromExpression: this.currentExpression,
            toExpression: targetExpression,
            cancel: false
        };

        this.currentTransition = transition;
        
        console.log(`Starting expression transition: ${transition.fromExpression} -> ${transition.toExpression} (${duration}s)`);

        this._startExpressionAnimation(vrm.expressionManager, transition, () => {
            this.currentExpression = targetExpression;
            this.currentTransition = null;
            console.log(`Expression transition completed: now at ${targetExpression}`);
        });
    }

    easeInOut(t) {
        return t * t * (3 - 2 * t);
    }

    update(vrm) {
        if (!this._validateVRM(vrm)) return;
        
        this._forceUpdate(vrm.expressionManager);
    }

    getAvailableExpressions(vrm) {
        if (!this._validateVRM(vrm)) return [];
        
        return this._getAvailableItems(vrm, this.expressions);
    }

    getAvailablePhonemes(vrm) {
        if (!this._validateVRM(vrm)) return [];
        
        return this._getAvailableItems(vrm, this.phonemes);
    }

    // Helper methods to reduce code duplication
    _validateVRM(vrm) {
        if (!vrm) {
            console.warn('Missing VRM - cannot perform facial animation');
            return false;
        }
        if (!vrm.expressionManager) {
            console.warn('Missing expressionManager - cannot perform facial animation');
            return false;
        }
        return true;
    }

    _forceUpdate(expressionManager) {
        expressionManager.update();
    }

    _setExpressionValues(expressionManager, mappings, targetValues) {
        Object.values(mappings).forEach(expr => {
            const value = targetValues[expr] || 0;
            expressionManager.setValue(expr, value);
        });
        this._forceUpdate(expressionManager);
    }

    _mapExpression(expression) {
        return this.expressions[expression] || expression;
    }

    _cancelTransition(transitionProperty) {
        if (this[transitionProperty]) {
            this[transitionProperty].cancel = true;
        }
    }

    _getCurrentValues(expressionManager, mappings) {
        const currentValues = {};
        Object.values(mappings).forEach(item => {
            currentValues[item] = expressionManager.getValue ? expressionManager.getValue(item) : 0;
        });
        return currentValues;
    }

    _buildTargetValues(mappings, target, intensity) {
        const targetValues = {};
        Object.values(mappings).forEach(item => {
            targetValues[item] = 0; // Clear all by default
        });

        // Set target value
        if (target) {
            const actualTarget = mappings[target] || target;
            targetValues[actualTarget] = intensity;
        }

        return targetValues;
    }

    _createTransition(duration, currentValues, targetValues) {
        return {
            startTime: Date.now(),
            duration: duration * 1000,
            currentValues: { ...currentValues },
            targetValues: { ...targetValues },
            cancel: false
        };
    }

    _startAnimation(expressionManager, transition, onComplete) {
        const animate = () => {
            if (transition.cancel) return;

            const elapsed = Date.now() - transition.startTime;
            const progress = Math.min(elapsed / transition.duration, 1);
            const eased = this.easeInOut(progress);

            // Interpolate values
            Object.keys(transition.targetValues).forEach(key => {
                const startValue = transition.currentValues[key] || 0;
                const endValue = transition.targetValues[key];
                const currentValue = startValue + (endValue - startValue) * eased;
                
                expressionManager.setValue(key, currentValue);
            });

            this._forceUpdate(expressionManager);

            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                onComplete();
            }
        };

        requestAnimationFrame(animate);
    }

    _startExpressionAnimation(expressionManager, transition, onComplete) {
        const animate = () => {
            if (transition.cancel) return;

            const elapsed = Date.now() - transition.startTime;
            const progress = Math.min(elapsed / transition.duration, 1);
            const eased = this.easeInOut(progress);

            const fromExpr = this._mapExpression(transition.fromExpression);
            const toExpr = this._mapExpression(transition.toExpression);
            const isTransitioningToNeutral = transition.toExpression === 'neutral';
            
            Object.values(this.expressions).forEach(expr => {
                let value = 0;
                if (expr === fromExpr && !isTransitioningToNeutral) {
                    value = (1 - eased) * this.expressionIntensity;
                } else if (expr === fromExpr && isTransitioningToNeutral) {
                    value = (1 - eased) * this.expressionIntensity;
                } else if (expr === toExpr && !isTransitioningToNeutral) {
                    value = eased * this.expressionIntensity;
                }
                
                expressionManager.setValue(expr, value);
            });

            this._forceUpdate(expressionManager);

            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                onComplete();
            }
        };

        requestAnimationFrame(animate);
    }

    _getAvailableItems(vrm, mappings) {
        const available = [];
        Object.values(mappings).forEach(item => {
            if (vrm.expressionManager.getExpression(item)) {
                available.push(item);
            }
        });
        return available;
    }
}
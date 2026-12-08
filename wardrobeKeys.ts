// Storage key prefix for the active wardrobe. Kept apart from studio.tsx so non-UI modules (learning/)
// can use it without loading React.
import { trialWorkspace } from './agent/preview';
export const wardrobePrefix = trialWorkspace ? 'bello.ia.trial.v1.' : 'wardrobe.studio.v2.';

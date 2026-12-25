import { CURATED_MODELS } from '../../../shared/model-presets.ts';
import { LOCAL_ONLY } from '../../../shared/local-only-mode';

declare const __OPENTV_MOUNTED__: boolean;

// A mounted store starts empty until the shell supplies its catalog. Keep
// standalone presets in the lazy views that use them for pricing and usage.
export const initialModels = LOCAL_ONLY || (typeof __OPENTV_MOUNTED__ !== 'undefined' && __OPENTV_MOUNTED__) ? [] : CURATED_MODELS;

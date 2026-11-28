import { CITATION, ECRITURE } from '../../src/spip/citations.js';
import { creerRegle } from '../../src/spip/regles.js';

/** Règles de l'éditeur quand citations_bb est actif : écriture de spipQuote, qui active la lecture. */
export const AVEC = [creerRegle({ name: CITATION, type: 'mark', renderSpip: ECRITURE })];


//
import { REGIONS, TYPES, OTHER } from './builtInTags.mjs';

//
import pokemonData from '../pokemon.json';

//the words the search reads as syntax, a tag called one of these could never be searched for
const reserved = new Set([ 'and', 'or' ]);

//how a key is compared, the search drops the dashes (and everything else that isn't a letter or number), so "lucky-egg" and "luckyegg" clash
const squash = (key) => key.replace(/-/g, '');

//every built in tag, a user tag with the same name would get mixed up with it in searches
const builtInTags = new Set([ ...REGIONS, ...TYPES, ...OTHER, ...pokemonData.flatMap(p => p.tags) ].map(squash));

//the stored key for a tag's name, lowercase, accents split off and dropped, apostrophes dropped, and anything else that isn't a letter or number turned into a dash
//so "Lucky Egg" becomes "lucky-egg"
export function toTagKey(label) {
    return label.normalize('NFD').replace(/[̀-ͯ'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

//why a name can't be used for a tag (an empty string if it can), the tag being renamed is skipped so it doesn't clash with itself
export function validateTagLabel(label, pool, renaming = null) {

    //
    const key = toTagKey(label);

    //
    if (key === '') {
        return 'Give the tag a name, with at least one letter or number';
    }

    //
    if (reserved.has(squash(key))) {
        return `"${label}" means something in searches, so it can't be a tag`;
    }

    //
    if (builtInTags.has(squash(key))) {
        return `"${label}" is already a built in tag`;
    }

    //
    const clash = pool.find(tag => tag.key !== renaming && squash(tag.key) === squash(key));
    if (clash) {
        return `There's already a "${clash.label}" tag`;
    }

    //
    return '';

}

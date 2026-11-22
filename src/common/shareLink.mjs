//
import { toast } from '../../utilities/toaster.mjs';

//
import { subscribe, emit } from '../../utilities/events.mjs';

//
import pokemonData from '../pokemon.json';

//a shared list is a bitset in the hash (#share=...), bit i is the i-th pokemon in pokemon.json, base64url encoded
//there's no version on it, so a link made before pokemon.json was reordered will show the wrong pokemon
const hashKey = 'share';

//
const indexes = new Map(pokemonData.map((p, i) => [ p.id, i ]));

//the ids in the shared list, or null when there isn't one (or it couldn't be read)
let sharedIds = null;

//
const banner = document.querySelector('[data-name="shared-banner"]');
const bannerText = banner.querySelector('[data-name="shared-banner-text"]');

//
export function initialiseShareLink() {

    //read the hash now, so the first render is already filtered
    readHash();

    //a new link pasted into an open tab, or the hash cleared by hand
    window.addEventListener('hashchange', () => {
        readHash();
        emit('shared-list-changed');
    });

    //the count of shared pokemon outside the collection changes with the collection, so recount after every render
    subscribe('pokemon-list-rendered', renderBanner);

    //
    banner.addEventListener('click', (event) => {
        if (event.target.closest('[data-action="exit-shared-list"]')) {
            exitSharedList();
        }
    });

}

//the ids in the shared list, or null to show everything
export function getSharedIds() {
    return sharedIds;
}

//a link to the app showing just the given pokemon
export function createShareLink(ids) {
    const url = new URL(window.location.href);
    url.hash = `${hashKey}=${encode(ids)}`;
    return url.toString();
}

//
function exitSharedList() {

    //replaceState so leaving the list doesn't add a step to the history, it doesn't fire hashchange, so tell everyone here
    history.replaceState(null, '', window.location.pathname + window.location.search);

    //
    sharedIds = null;

    //
    emit('shared-list-changed');

}

//
function readHash() {

    //
    const value = new URLSearchParams(window.location.hash.slice(1)).get(hashKey);

    //
    if (value === null) {
        sharedIds = null;
        return;
    }

    //a broken link shows everything rather than nothing
    try {
        sharedIds = decode(value);
    } catch (error) {
        sharedIds = null;
        toast('That shared link couldn\'t be read.', 'error', 5000);
    }

}

//
function renderBanner() {

    //
    banner.hidden = (sharedIds === null);
    if (sharedIds === null) {
        return;
    }

    //every card built is in the collection (the search only hides them), so anything shared without a card is outside it
    const inCollection = new Set(Array.from(document.querySelectorAll('[data-name="pokemon-results"] .pokemon')).map(card => card.dataset.id));
    const notShown = [ ...sharedIds ].filter(id => !inCollection.has(id)).length;

    //
    bannerText.textContent = `Viewing shared list (${sharedIds.size.toLocaleString('en-GB')} Pokémon)` + ((notShown > 0) ? ` — ${notShown.toLocaleString('en-GB')} not shown in this collection` : '');

}

//a bit per pokemon, with the trailing empty bytes dropped, so a list from early in the dex stays short
function encode(ids) {

    //
    const bytes = new Uint8Array(Math.ceil(pokemonData.length / 8));
    ids.forEach(id => {
        const i = indexes.get(id);
        if (i !== undefined) {
            bytes[i >> 3] |= (1 << (i & 7));
        }
    });

    //
    let end = bytes.length;
    while (end > 0 && bytes[end - 1] === 0) {
        end--;
    }

    //
    return btoa(String.fromCharCode(...bytes.subarray(0, end))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

}

//throws if the value isn't base64url, bits past the end of pokemon.json are ignored
function decode(value) {

    //
    if (!/^[A-Za-z0-9_-]*$/.test(value)) {
        throw new Error('Not base64url');
    }

    //atob throws on a length that can't be base64
    const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'));

    //
    const ids = new Set();
    for (let i = 0; i < Math.min(binary.length * 8, pokemonData.length); i++) {
        if (binary.charCodeAt(i >> 3) & (1 << (i & 7))) {
            ids.add(pokemonData[i].id);
        }
    }

    //
    return ids;

}

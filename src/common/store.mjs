//
import { getLocalStorageJSON, setLocalStorageJSON } from '../../utilities/storage.mjs';

//
import { emit } from '../../utilities/events.mjs';

//
import { filterPokemonBySearchString } from './filterPokemonBySearchString.mjs';

//
import { buildSearchString } from './builtInTags.mjs';

//
import { toTagKey } from './tagNames.mjs';

//
import pokemonData from '../pokemon.json';

//the collection last picked, so a reload opens it again (checked once the stores are set up)
let currentCollection = getLocalStorageJSON('current-collection', 'national');

//
const defaultCollections = {
    ['national']: {
        name: 'National Dex',
        description: 'All Pokémon in the National Pokédex',
        searchString: ''
    },
};

//the tags every pool starts with, they drive the shiny sprite and greying out uncaught cards, so they can't be renamed, deleted or made per collection
const fixedTags = [
    { key: 'caught', label: 'Caught', global: true },
    { key: 'shiny', label: 'Shiny', global: true }
];

//
export function initializeAndMigrateStores() {

    //
    if (localStorage.getItem('collections') === null) {
        setLocalStorageJSON('collections', defaultCollections);
    }

    //an older version kept a plain list of tag names under the same key, anything that isn't a pool entry is dropped
    const stored = getTagPool();
    const valid = (Array.isArray(stored) ? stored : []).filter(tag => (typeof tag?.key === 'string') && (typeof tag.label === 'string') && (typeof tag.global === 'boolean'));

    //the pool used to list the collections a tag that isn't global was switched on for, those are now the collections' own choices
    const listed = valid.filter(tag => !tag.global && Array.isArray(tag.collections) && tag.collections.length > 0);
    if (listed.length > 0) {
        updateCollectionTags((choices, id) => Object.fromEntries([ ...Object.entries(choices), ...listed.filter(tag => tag.collections.includes(id)).map(tag => [ tag.key, true ]) ]));
    }

    //the fixed tags are always in the pool, even if the stored pool lost them somehow
    const pool = valid.map(({ key, label, global }) => ({ key, label, global }));
    const missing = fixedTags.filter(fixed => !pool.some(tag => tag.key === fixed.key));
    if (JSON.stringify([ ...missing, ...pool ]) !== JSON.stringify(stored)) {
        setLocalStorageJSON('tags', [ ...missing, ...pool ]);
    }

    //the last picked collection may have been deleted since
    if (getCollection() === null) {
        currentCollection = 'national';
    }

}

//
export function getCollections() {
    return getLocalStorageJSON('collections', {});
}

//
export function getCollection(collection = currentCollection) {

    //
    const collections = getCollections();

    //
    if (!collections.hasOwnProperty(collection)) {
        return null;
    }

    //
    return { id: collection, ...collections[collection] };

}

//
export function changeCollection(collection) {

    //
    currentCollection = collection;
    setLocalStorageJSON('current-collection', currentCollection);

    //
    emit('collection-changed');

    //
    emit('pokemon-list-updated', currentCollection);

}

//add a collection, with its search string built from its filters, returns the new id
export function createCollection({ name, description, filters }) {

    //the id keys the collection's stored tags, so it never changes, even on a rename
    const id = crypto.randomUUID();

    //
    const collections = getCollections();
    collections[id] = { name, description, filters, searchString: buildSearchString(filters) };
    setLocalStorageJSON('collections', collections);

    //
    emit('collection-created', id);

    //
    return id;

}

//change a collection's name, description and filters, its tagged pokemon are kept even if they no longer match
export function updateCollection(id, { name, description, filters }) {

    //
    const collections = getCollections();
    if (id === 'national' || !collections.hasOwnProperty(id)) {
        return;
    }

    //
    collections[id] = { ...collections[id], name, description, filters, searchString: buildSearchString(filters) };
    setLocalStorageJSON('collections', collections);

    //
    emit('collection-updated', id);

    //the search may have changed, so the cards need rebuilding
    if (id === currentCollection) {
        emit('pokemon-list-updated', id);
    }

}

//remove a collection along with its tags and tagged pokemon, if it's the one showing the national dex is shown instead
export function deleteCollection(id) {

    //
    const collections = getCollections();
    if (id === 'national' || !collections.hasOwnProperty(id)) {
        return;
    }

    //
    delete collections[id];
    setLocalStorageJSON('collections', collections);

    //
    localStorage.removeItem(`${id}:pokemon`);

    //
    if (id === currentCollection) {
        changeCollection('national');
    }

    //
    emit('collection-deleted', id);

}

//
export function isEditableCollection(id) {
    return (id !== 'national');
}

//every user tag, in the order they're shown, each is { key, label, global }
//global is whether a tag shows by default, a collection can choose for itself (in its tags, see getTags below)
export function getTagPool() {
    return getLocalStorageJSON('tags', fixedTags);
}

//
function setTagPool(pool, rebuild = true) {

    //
    setLocalStorageJSON('tags', pool);

    //
    tagsChanged(rebuild);

}

//
function tagsChanged(rebuild = true) {

    //
    emit('tags-updated', currentCollection);

    //the tags showing (and their names) may have changed, so the cards and search need rebuilding
    if (rebuild) {
        emit('pokemon-list-updated', currentCollection);
    }

}

//
export function isFixedTag(key) {
    return fixedTags.some(tag => tag.key === key);
}

//a collection's own choice for a tag, true (shown) or false (hidden), or undefined if it just follows global
export function getCollectionTagChoice(key, collection = currentCollection) {
    return getCollection(collection)?.tags?.[key];
}

//the tags showing in a collection, its own choice if it's made one, otherwise global (the fixed tags always show)
export function getTags(collection = currentCollection) {
    const choices = getCollection(collection)?.tags || {};
    return getTagPool().filter(tag => isFixedTag(tag.key) || (choices[tag.key] ?? tag.global));
}

//a new tag starts global, so it shows straight away wherever the user is
export function addTag(label) {
    setTagPool([ ...getTagPool(), { key: toTagKey(label), label, global: true } ]);
}

//a new key (not just a change of case) is written over the old one on every tagged pokemon and every collection's choices
export function renameTag(key, label) {

    //
    if (isFixedTag(key)) {
        return;
    }

    //
    const newKey = toTagKey(label);
    if (newKey !== key) {
        updateTaggedPokemon(tags => tags.map(tag => ((tag === key) ? newKey : tag)));
        updateCollectionTags(choices => Object.fromEntries(Object.entries(choices).map(([ tag, shown ]) => [ ((tag === key) ? newKey : tag), shown ])));
    }

    //
    setTagPool(getTagPool().map(tag => ((tag.key === key) ? { ...tag, key: newKey, label } : tag)));

}

//remove a tag from the pool, every collection's choices, and every tagged pokemon in every collection
export function deleteTag(key) {

    //
    if (isFixedTag(key)) {
        return;
    }

    //
    updateTaggedPokemon(tags => tags.filter(tag => tag !== key));
    updateCollectionTags(choices => Object.fromEntries(Object.entries(choices).filter(([ tag ]) => tag !== key)));

    //
    setTagPool(getTagPool().filter(tag => tag.key !== key));

}

//how many pokemon have a tag, and in how many collections, so a delete can say what it'll remove
export function getTagUsage(key) {

    //
    const counts = Object.keys(getCollections()).map(id => Object.values(getLocalStorageJSON(`${id}:pokemon`, {})).filter(tags => tags.includes(key)).length);

    //
    return { pokemon: counts.reduce((a, c) => a + c, 0), collections: counts.filter(count => count > 0).length };

}

//put the pool in the order of the keys given, only the selection bar shows the order, so the cards are left alone
export function setTagOrder(keys) {
    const pool = getTagPool();
    setTagPool(keys.map(key => pool.find(tag => tag.key === key)).filter(tag => tag), false);
}

//change whether a tag shows by default, a collection that's made its own choice keeps it
export function setTagGlobal(key, global) {

    //
    if (isFixedTag(key)) {
        return;
    }

    //
    setTagPool(getTagPool().map(tag => ((tag.key === key) ? { ...tag, global } : tag)));

}

//show (true) or hide (false) a tag in a collection whatever global is, or null to follow global again
export function setCollectionTagChoice(key, shown, collection = currentCollection) {

    //
    if (isFixedTag(key)) {
        return;
    }

    //
    updateCollectionTags((choices, id) => {

        //
        if (id === collection) {
            delete choices[key];
            if (shown !== null) {
                choices[key] = shown;
            }
        }

        //
        return choices;

    });

    //
    tagsChanged();

}

//add any tags from an import that aren't in the pool, not global, but shown in the collection they were imported into
export function addImportedTags(keys, collection = currentCollection) {

    //
    const pool = getTagPool();
    const unknown = [ ...new Set(keys) ].filter(key => !pool.some(tag => tag.key === key));
    if (unknown.length === 0) {
        return;
    }

    //
    updateCollectionTags((choices, id) => ((id === collection) ? { ...choices, ...Object.fromEntries(unknown.map(key => [ key, true ])) } : choices));

    //
    setTagPool([ ...pool, ...unknown.map(key => ({ key, label: key, global: false })) ]);

}

//change every collection's own tag choices, update is given a copy of a collection's choices and its id, and returns the new choices
function updateCollectionTags(update) {

    //
    const collections = getCollections();

    //
    Object.entries(collections).forEach(([ id, collection ]) => {
        collection.tags = update({ ...collection.tags }, id);
    });

    //
    setLocalStorageJSON('collections', collections);

}

//change the tags of every tagged pokemon in every collection, dropping any left with none
function updateTaggedPokemon(update) {
    Object.keys(getCollections()).forEach(id => {

        //
        const pokemon = getLocalStorageJSON(`${id}:pokemon`, null);
        if (pokemon === null) {
            return;
        }

        //
        Object.entries(pokemon).forEach(([ p, tags ]) => {
            const updated = update(tags);
            if (updated.length === 0) {
                delete pokemon[p];
            } else {
                pokemon[p] = updated;
            }
        });

        //
        setLocalStorageJSON(`${id}:pokemon`, pokemon);

    });
}

//get the user tags for every pokemon in the current collection, keyed by id, only the tags switched on for it (the rest are kept, just hidden)
export function getTaggedPokemon() {

    //
    const enabled = new Set(getTags().map(tag => tag.key));

    //
    return Object.fromEntries(Object.entries(getLocalStorageJSON(`${currentCollection}:pokemon`, {})).map(([ id, tags ]) => [ id, tags.filter(tag => enabled.has(tag)) ]).filter(([ , tags ]) => tags.length > 0));

}

//add (or remove) a tag on several pokemon with a single write
export function setPokemonTag(ids, tag, enabled) {

    //
    const pokemon = getLocalStorageJSON(`${currentCollection}:pokemon`, {});

    //
    ids.forEach(id => {

        //
        const tags = (pokemon[id] || []).filter(t => t !== tag);

        //
        if (enabled) {
            tags.push(tag);
        }

        //
        if (tags.length === 0) {
            delete pokemon[id];
        } else {
            pokemon[id] = tags;
        }

    });

    //
    setLocalStorageJSON(`${currentCollection}:pokemon`, pokemon);

}

//
export function getPokemon() {

    //
    const taggedPokemon = getTaggedPokemon();

    //
    const pokemon = pokemonData.map((pokemon) => {
        if (taggedPokemon.hasOwnProperty(pokemon.id) && taggedPokemon[pokemon.id].length > 0) {
            return { ...pokemon, "tags" : [ ...pokemon.tags, ...taggedPokemon[pokemon.id]]}
        }
        return pokemon;
    });

    //
    const { searchString } = getCollection();

    //
    return filterPokemonBySearchString(pokemon, searchString);

}

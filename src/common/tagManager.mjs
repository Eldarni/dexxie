
//
import { getTagPool, getCollection, getCollectionTagChoice, isFixedTag, addTag, renameTag, deleteTag, getTagUsage, setTagOrder, setTagGlobal, setCollectionTagChoice } from './store.mjs';

//
import { validateTagLabel } from './tagNames.mjs';

//
import { createElement } from '../../utilities/createElement.mjs';

//
import { showPopup, hidePopup } from '../popup.mjs';

//shown on caught and shiny's switches, they always show as the sprites and greying out depend on them
const fixedTitle = 'This can\'t be edited';

//show the pool of tags to add, rename, delete and reorder, and pick where each one shows, globally and in the collection showing
export function showTagManager() {
    showPopup('Manage tags', (body) => body.append(createTagManager()));
}

//
function createTagManager() {

    //
    const collection = getCollection();

    //
    const list = createElement('ul', { 'class': 'tag-list' });

    //the switch columns are labelled once, above the rows (the collection showing is just "current", its name is the title)
    const manager = createElement('div', { 'class': 'tag-manager' }, [
        ['div', { 'class': 'tag-columns', 'aria-hidden': 'true' }, [
            ['span', { 'class': 'tag-columns-name' }, 'Tag'],
            ['span', { 'class': 'tag-column' }, 'Global'],
            ['span', { 'class': 'tag-column tag-column-collection', 'title': collection.name }, 'Current']
        ]],
        list,
        ['form', { 'class': 'tag-add', 'novalidate': '' }, [
            ['input', { 'type': 'text', 'name': 'label', 'placeholder': 'New tag name…', 'autocomplete': 'off', 'aria-label': 'New tag name' }],
            ['button', { 'type': 'submit' }, 'Add']
        ]],
        ['div', { 'class': 'tag-manager-actions' }, [
            ['button', { 'type': 'button', 'data-action': 'done' }, 'Done']
        ]]
    ]);

    //every change is saved straight away, then the rows are rebuilt from the pool
    const render = () => list.replaceChildren(...getTagPool().map(tag => createTagRow(tag, collection)));
    render();

    //
    const add = manager.querySelector('.tag-add');
    const input = add.elements.namedItem('label');
    input.addEventListener('input', () => input.setCustomValidity(''));

    //
    add.addEventListener('submit', (event) => {

        //
        event.preventDefault();

        //
        const label = input.value.trim();
        const error = validateTagLabel(label, getTagPool());
        if (error) {
            input.setCustomValidity(error);
            input.reportValidity();
            return;
        }

        //
        addTag(label);
        input.value = '';
        render();

    });

    //a rename is saved once it's finished with (enter or leaving the box), not on every key
    list.addEventListener('change', (event) => {

        //
        const field = event.target.closest('[data-action="rename-tag"]');
        if (!field) {
            return;
        }

        //
        const key = field.closest('.tag-row').dataset.tag;
        const label = field.value.trim();

        //
        const error = validateTagLabel(label, getTagPool(), key);
        if (error) {
            field.setCustomValidity(error);
            field.reportValidity();
            return;
        }

        //
        renameTag(key, label);
        render();

    });

    //
    list.addEventListener('input', (event) => {
        event.target.closest('[data-action="rename-tag"]')?.setCustomValidity('');
    });

    //enter finishes a rename, escape puts the old name back
    list.addEventListener('keydown', (event) => {

        //
        const field = event.target.closest('[data-action="rename-tag"]');
        if (!field) {
            return;
        }

        //
        if (event.key === 'Enter') {
            event.preventDefault();
            field.blur();
        } else if (event.key === 'Escape') {
            event.stopPropagation();
            field.value = field.defaultValue;
            field.setCustomValidity('');
            field.blur();
        }

    });

    //
    list.addEventListener('click', (event) => {

        //
        const row = event.target.closest('.tag-row');
        if (!row) {
            return;
        }

        //
        const key = row.dataset.tag;

        //the pencil is just a hint, clicking it starts a rename
        if (event.target.closest('[data-action="edit-tag"]')) {
            row.querySelector('[data-action="rename-tag"]').select();
            return;
        }

        //
        const global = event.target.closest('[data-action="toggle-global"]');
        if (global) {
            setTagGlobal(key, (global.getAttribute('aria-checked') !== 'true'));
            render();
            return;
        }

        //switching it in the collection is a choice the collection keeps, whatever global is changed to later
        const local = event.target.closest('[data-action="toggle-collection"]');
        if (local) {
            setCollectionTagChoice(key, (local.getAttribute('aria-checked') !== 'true'));
            render();
            return;
        }

        //
        if (event.target.closest('[data-action="reset-collection"]')) {
            setCollectionTagChoice(key, null);
            render();
            return;
        }

        //
        if (event.target.closest('[data-action="delete-tag"]')) {

            //
            const { label } = getTagPool().find(tag => tag.key === key);
            const { pokemon, collections } = getTagUsage(key);

            //
            const usage = ((pokemon > 0) ? ` This removes it from ${pokemon.toLocaleString('en-GB')} Pokémon in ${collections} collection${(collections === 1) ? '' : 's'}.` : '');
            if (confirm(`Delete the "${label}" tag?${usage}`)) {
                deleteTag(key);
                render();
            }

        }

    });

    //
    makeSortable(list, () => setTagOrder(Array.from(list.children).map(row => row.dataset.tag)));

    //
    manager.querySelector('[data-action="done"]').addEventListener('click', hidePopup);

    //
    return manager;

}

//a handle to drag, the name (a box to rename it in, or just the name for a fixed tag), its actions, then whether it shows globally and in the collection
function createTagRow(tag, collection) {

    //
    const fixed = isFixedTag(tag.key);

    //the collection's own choice, if it's made one, otherwise it follows global
    const choice = (fixed ? undefined : getCollectionTagChoice(tag.key, collection.id));
    const shown = (fixed || (choice ?? tag.global));

    //
    const localTitle = ((choice === undefined) ? `Follows global, ${(shown ? 'shown' : 'hidden')} in ${collection.name}` : `Set for ${collection.name}, ${(shown ? 'shown' : 'hidden')} whatever global is`);

    //
    const row = createElement('li', { 'class': 'tag-row', 'data-tag': tag.key }, [
        ['button', { 'type': 'button', 'class': 'tag-handle', 'title': 'Drag to reorder (or use the arrow keys)', 'aria-label': `Move ${tag.label}` }, [
            ['i', { 'class': 'fa-solid fa-grip-vertical' }]
        ]],
        ...(fixed ? [
            ['span', { 'class': 'tag-label' }, tag.label]
        ] : [
            ['input', { 'type': 'text', 'class': 'tag-label', 'data-action': 'rename-tag', 'autocomplete': 'off', 'aria-label': `Rename ${tag.label}` }],
            ['button', { 'type': 'button', 'class': 'tag-icon', 'data-action': 'edit-tag', 'title': 'Rename' }, [['i', { 'class': 'fa-solid fa-pen' }]]],
            ['button', { 'type': 'button', 'class': 'tag-icon', 'data-action': 'delete-tag', 'title': 'Delete' }, [['i', { 'class': 'fa-solid fa-trash' }]]]
        ]),
        ['span', { 'class': 'tag-column', ...(fixed ? { 'title': fixedTitle } : {}) }, [
            createSwitch('toggle-global', tag.global, `${tag.label} shows in every collection`, (fixed ? fixedTitle : 'Whether it shows in collections that haven\'t picked for themselves'), fixed)
        ]],
        ['span', { 'class': 'tag-column tag-column-collection', ...(fixed ? { 'title': fixedTitle } : {}) }, [
            createSwitch('toggle-collection', shown, `${tag.label} shows in ${collection.name}`, (fixed ? fixedTitle : localTitle), fixed, (choice !== undefined)),
            ['button', { 'type': 'button', 'class': 'tag-icon', 'data-action': 'reset-collection', 'title': 'Follow global again', 'aria-label': `${tag.label} follows global again in ${collection.name}`, ...((choice === undefined) ? { 'hidden': '' } : {}) }, [
                ['i', { 'class': 'fa-solid fa-rotate-left' }]
            ]]
        ]]
    ]);

    //set as properties, so the name is kept as it is (and escape can put it back)
    const field = row.querySelector('[data-action="rename-tag"]');
    if (field) {
        field.value = field.defaultValue = tag.label;
    }

    //
    return row;

}

//an on/off switch (a disabled one doesn't always show its title, so the fixed tags' columns carry it too), a chosen one (set for the collection rather than following global) gets a ring
function createSwitch(action, on, label, title, disabled = false, chosen = false) {
    return createElement('button', { 'type': 'button', 'class': `switch${(chosen ? ' chosen' : '')}`, 'role': 'switch', 'data-action': action, 'aria-checked': String(on), 'aria-label': label, 'title': title, ...(disabled ? { 'disabled': '' } : {}) }, [
        ['span', { 'class': 'switch-thumb' }]
    ]);
}

//drag the rows by their handles to reorder them (pointer events, so it works with touch too), or move them with the up and down arrows
//moved is called once a row has been dropped somewhere new
function makeSortable(list, moved) {

    //
    let dragging = null;

    //
    list.addEventListener('pointerdown', (event) => {

        //
        const handle = event.target.closest('.tag-handle');
        if (!handle || event.button !== 0) {
            return;
        }

        //
        event.preventDefault();
        handle.setPointerCapture(event.pointerId);
        dragging = { row: handle.closest('.tag-row'), order: Array.from(list.children) };
        dragging.row.classList.add('dragging');

    });

    //the row moves past whichever row's middle the pointer has crossed
    list.addEventListener('pointermove', (event) => {

        //
        if (!dragging) {
            return;
        }

        //
        const over = Array.from(list.children).find(row => {
            const { top, bottom } = row.getBoundingClientRect();
            return row !== dragging.row && event.clientY >= top && event.clientY <= bottom;
        });

        //
        if (over) {
            const { top, height } = over.getBoundingClientRect();
            ((event.clientY < top + (height / 2)) ? over.before(dragging.row) : over.after(dragging.row));
        }

    });

    //
    const drop = () => {

        //
        if (!dragging) {
            return;
        }

        //
        dragging.row.classList.remove('dragging');
        const changed = Array.from(list.children).some((row, i) => row !== dragging.order[i]);
        dragging = null;

        //
        if (changed) {
            moved();
        }

    };

    //
    list.addEventListener('pointerup', drop);
    list.addEventListener('pointercancel', drop);

    //
    list.addEventListener('keydown', (event) => {

        //
        const handle = event.target.closest('.tag-handle');
        const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
        if (!handle || !step) {
            return;
        }

        //
        event.preventDefault();
        const row = handle.closest('.tag-row');
        const sibling = ((step < 0) ? row.previousElementSibling : row.nextElementSibling);
        if (!sibling) {
            return;
        }

        //
        ((step < 0) ? sibling.before(row) : sibling.after(row));
        handle.focus();
        moved();

    });

}

//
import { createElement } from './createElement.mjs';

//a row of tabs above a panel, each of the tabs is { id, title, render } with render returning the tab's content
export function createTabs(tabs, label) {

    //
    const container = createElement('div', { 'class': 'tabs' }, [
        ['div', { 'class': 'tabs-list', 'role': 'tablist', 'aria-label': label }, tabs.map(tab => (
            ['button', { 'type': 'button', 'class': 'tab', 'role': 'tab', 'id': `tab-${tab.id}`, 'aria-controls': 'tabs-panel', 'data-tab': tab.id }, tab.title]
        ))],
        ['div', { 'class': 'tabs-panel', 'id': 'tabs-panel', 'role': 'tabpanel' }]
    ]);

    //
    const list = container.querySelector('.tabs-list');
    const buttons = Array.from(container.querySelectorAll('.tab'));
    const panel = container.querySelector('.tabs-panel');

    //show the picked tab, only it can be reached with tab, the arrows move between them
    const select = (id) => {

        //
        buttons.forEach(button => {
            const selected = (button.dataset.tab === id);
            button.setAttribute('aria-selected', String(selected));
            button.setAttribute('tabindex', (selected ? '0' : '-1'));
        });

        //
        panel.setAttribute('aria-labelledby', `tab-${id}`);
        panel.replaceChildren(tabs.find(tab => tab.id === id).render());
        panel.scrollTop = 0;

    };

    //
    list.addEventListener('click', (event) => {
        const button = event.target.closest('.tab');
        if (button) {
            select(button.dataset.tab);
        }
    });

    //the left and right arrows pick the next tab along, wrapping round at the ends
    list.addEventListener('keydown', (event) => {

        //
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) {
            return;
        }

        //
        event.preventDefault();
        const next = buttons[(buttons.indexOf(document.activeElement) + step + buttons.length) % buttons.length];
        select(next.dataset.tab);
        next.focus();

    });

    //
    select(tabs[0].id);

    //
    return container;

}

// Draws cubes, pictures and embeds in the document with the site's own components.
import type { Node } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";
import type { NodeView, NodeViewConstructor } from "prosemirror-view";
import { mount, unmount } from "svelte";
import { frameOf } from "../lib/content/embeds.ts";
import CubeCard from "./CubeCard.svelte";
import { cubeOf } from "./document.ts";
import { store } from "./lessons.ts";
import { nodes } from "./schema.ts";

const block = (className: string): HTMLElement => {
    const dom = document.createElement("div");

    dom.className = className;
    dom.contentEditable = "false";

    return dom;
};

/** Pixels a press on a cube may move and still select its card instead of turning it. */
const CLICK_SLOP = 6;

/** What a card answers by itself, while the rest of it selects the card. */
const isControl = (target: EventTarget | null): boolean =>
    target instanceof Element && Boolean(target.closest("button, canvas"));

/** The card plays and turns as on the reading page, and none of that changes the lesson. */
const cube: NodeViewConstructor = (node, view, getPos): NodeView => {
    const dom = block("cell");
    const inner = document.createElement("div");

    inner.className = "card";
    dom.append(inner);

    let press = { x: 0, y: 0 };

    dom.addEventListener("pointerdown", ({ target, clientX: x, clientY: y }) => {
        press = { x, y };
        // A held cube turns, so only the rest of the card can be dragged to another place.
        dom.draggable = !isControl(target);
    });

    dom.addEventListener("click", (event) => {
        const { target } = event;
        const pos = getPos();

        if (target instanceof Element && target.closest("a")) {
            event.preventDefault();
        }

        if (
            pos === undefined ||
            !(target instanceof HTMLCanvasElement) ||
            Math.hypot(event.clientX - press.x, event.clientY - press.y) > CLICK_SLOP
        ) {
            return;
        }

        view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
        view.focus();
    });

    const props = $state({ cube: cubeOf(node) });
    const card = mount(CubeCard, { target: inner, props });
    let shown = node;

    return {
        dom,
        update(next: Node) {
            if (next.type !== nodes.cube) {
                return false;
            }

            if (next !== shown) {
                props.cube = cubeOf(next);
            }

            shown = next;

            return true;
        },
        // Something dragged over a cube still lands beside its card.
        stopEvent: ({ type, target }) => !/^(drag|drop)/.test(type) && isControl(target),
        ignoreMutation: () => true,
        destroy: () => void unmount(card),
    };
};

const image: NodeViewConstructor = (node): NodeView => {
    const dom = block("picture");
    const picture = document.createElement("img");

    dom.append(picture);

    const draw = ({ attrs }: Node) => {
        picture.src = store.pictureUrl(attrs.file);
        picture.alt = attrs.alt.vi;
        picture.className = ["photo", attrs.size].filter(Boolean).join(" ");
    };

    draw(node);

    return {
        dom,
        update(next) {
            if (next.type !== nodes.image) {
                return false;
            }

            draw(next);

            return true;
        },
        ignoreMutation: () => true,
    };
};

const embed: NodeViewConstructor = (node): NodeView => {
    const dom = block("frame");
    const frame = document.createElement("iframe");

    const draw = (src: string) => {
        frame.removeAttribute("sandbox");
        frame.removeAttribute("title");
        Object.entries(frameOf(src)).forEach(([name, value]) => frame.setAttribute(name, value));
    };

    frame.inert = true;
    frame.loading = "lazy";
    draw(node.attrs.src);
    let shown = node;

    dom.append(frame);

    return {
        dom,
        update(next) {
            if (next.type !== nodes.embed) {
                return false;
            }

            if (next.attrs.src !== shown.attrs.src) {
                draw(next.attrs.src);
            }

            shown = next;

            return true;
        },
        // A frame keeps every click to itself, so it answers only once it is selected.
        selectNode() {
            dom.classList.add("ProseMirror-selectednode");
            frame.inert = false;
        },
        deselectNode() {
            dom.classList.remove("ProseMirror-selectednode");
            frame.inert = true;
        },
        ignoreMutation: () => true,
    };
};

export const nodeViews = { cube, image, embed };

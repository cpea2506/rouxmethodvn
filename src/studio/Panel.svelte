<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import Outline from "../lib/Outline.svelte";
    import { IMAGE_SIZES, type Run } from "../lib/content/types.ts";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { hasVietnamese } from "../lib/text.ts";
    import ColorPick from "./ColorPick.svelte";
    import CubePanel from "./CubePanel.svelte";
    import EmbedField from "./EmbedField.svelte";
    import GrowingField from "./GrowingField.svelte";
    import { findCube, setAttrs } from "./commands.ts";
    import { cubeOf, lacksEnglish, outlineOf } from "./document.ts";
    import { MAX_TITLE } from "./draft.ts";
    import type { LessonEditor } from "./editor.svelte.ts";
    import { say } from "./messages.ts";
    import { nextUntranslated } from "./plugins.ts";
    import { nodes } from "./schema.ts";

    interface Props {
        editor: LessonEditor;
        isFixed: boolean;
        canRemove: boolean;
        onreplace: (at: number) => void;
        onremove: () => void;
        /** Goes to the next text without English, in the English page. */
        ontranslate: () => void;
        /** Goes to a place in the text. */
        onjump: (pos: number) => void;
        /** Shows another video or website in a block, and returns what is wrong if that fails. */
        onembed: (address: string, at: number) => Promise<string>;
    }

    let { editor, isFixed, canRemove, onreplace, onremove, ontranslate, onjump, onembed }: Props = $props();

    const current = $derived(editor.current);
    const type = $derived(current?.node.type);
    const cube = $derived(current && type === nodes.cube ? cubeOf(current.node) : undefined);
    const needsEnglishName = $derived(
        i18n.locale === "en" &&
            hasVietnamese(editor.title.vi) &&
            (!editor.title.en.trim() || editor.title.en === editor.title.vi),
    );
    const left = $derived(nextUntranslated(editor.state));

    const text = $derived.by(() => {
        const { parent } = editor.state.selection.$from;

        return parent.isTextblock && parent.textContent.trim() ? parent : undefined;
    });
    const translation = $derived(
        text && !lacksEnglish(text)
            ? ((text.attrs.other as Run[] | null)?.map((run) => run.text).join("") ?? text.textContent)
            : undefined,
    );

    function changeCube(id: string, changes: Record<string, unknown>): void {
        const found = findCube(editor.state.doc, id);

        if (found) {
            editor.run(setAttrs(found.pos, changes), false);
        }
    }

    const isSection = $derived(!editor.path.includes("/"));
    const outline = $derived(outlineOf(editor.state.doc));
    /** The part the cursor is in, which is the last heading before it. */
    const part = $derived(outline.findLast(({ id }) => Number(id) <= editor.state.selection.from)?.id ?? "");
</script>

{#if cube}
    {#key cube.id}
        <CubePanel {cube} onchange={(changes) => changeCube(cube.id, changes)} />
    {/key}
{:else if current && type === nodes.image}
    <section>
        <h2>{say("picture")}</h2>
        <div class="chips" role="group" aria-label={say("size")}>
            {#each [...IMAGE_SIZES, null] as size}
                <button
                    type="button"
                    class={["chip", { active: current.node.attrs.size === size }]}
                    aria-pressed={current.node.attrs.size === size}
                    onclick={() => editor.run(setAttrs(current.pos, { size }), false)}
                >
                    {say(size ?? "full")}
                </button>
            {/each}
        </div>
        <label>
            <span>{say("alt")}</span>
            <GrowingField
                maxlength={200}
                bind:value={
                    () => current.node.attrs.alt[i18n.locale],
                    (alt) =>
                        editor.run(
                            setAttrs(current.pos, { alt: { ...current.node.attrs.alt, [i18n.locale]: alt } }),
                            false,
                        )
                }
            />
        </label>
        <button type="button" class="chip" onclick={() => onreplace(current.pos)}>
            {say("replace")}
        </button>
    </section>
{:else if current && type === nodes.embed}
    <section>
        <h2>{say("embed")}</h2>
        {#key current.pos}
            <EmbedField src={current.node.attrs.src} onchange={(link) => onembed(link, current.pos)} />
        {/key}
    </section>
{:else}
    <section>
        <div class="head">
            <h2>{say("translation")}</h2>
            <span role="status" aria-label={left.count ? say("untranslated", { n: left.count }) : undefined}>
                {#if !left.count}
                    <span class="done" role="img" aria-label={say("allTranslated")} data-tip={say("allTranslated")}>
                        <Icon name="check" />
                    </span>
                {/if}
            </span>
            {#if left.count}
                <button
                    type="button"
                    class="chip"
                    data-tip={say("untranslated", { n: left.count })}
                    disabled={left.pos === undefined}
                    onclick={ontranslate}
                >
                    {say(i18n.locale === "vi" ? "translate" : "next")} <span class="count">{left.count}</span>
                </button>
            {/if}
        </div>
        <p class="other">
            {translation ?? say(text ? "notTranslated" : "translationHelp")}
        </p>
    </section>
    <section>
        <h2>{say("lesson")}</h2>
        <label>
            <span>{say(needsEnglishName ? "menuNameLeft" : "menuName")}</span>
            <GrowingField
                maxlength={MAX_TITLE}
                bind:value={() => editor.title[i18n.locale], (text) => editor.setName("title", i18n.locale, text)}
            />
        </label>
        {#if isSection}
            <div class="head">
                <p class="note">{say("sectionColor")}</p>
                <ColorPick
                    label={say("sectionColor")}
                    value={editor.color}
                    onpick={(color) => editor.setColor(color)}
                />
            </div>
        {/if}
        {#if canRemove}
            <!-- The reason is on the wrapper, since a button that is off shows none. -->
            <span class="remove" data-tip={isFixed ? say("isFixed") : undefined}>
                <button type="button" class="chip" disabled={isFixed} onclick={onremove}>
                    <Icon name={isFixed ? "lock" : "trash"} size={16} />{say("removeLesson")}
                </button>
            </span>
        {/if}
    </section>
    {#if outline.length > 1}
        <section>
            <h2>{say("outline")}</h2>
            <Outline items={outline} active={part} onopen={(id) => onjump(Number(id))} />
        </section>
    {/if}
{/if}

<style lang="scss">
    @use "studio" as *;

    @include section;

    section + section {
        margin-top: 24px;
        padding-top: 24px;
        border-top: 1px solid var(--line);
    }

    section > .chip {
        justify-self: start;
    }

    // As high as its button, so the text below stays when the last place is translated.
    .head {
        min-height: 36px;

        &:first-child {
            margin-top: -8px;
        }

        .chip {
            flex: none;
        }
    }

    .done {
        display: grid;
        color: var(--muted);
    }

    .count {
        margin-left: 4px;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
    }

    .remove {
        justify-self: start;
    }

    .remove .chip {
        display: inline-flex;
        gap: 6px;
        align-items: center;
    }

    .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
    }

    // Room for a few lines, so moving through the text does not make the panel jump.
    .other {
        min-height: 4.8em;
        max-height: 14em;
        margin: 0;
        padding: 12px 14px;
        border-radius: var(--radius);
        background: var(--wash);
        font-size: var(--size-control);
        line-height: 1.6;
        overflow: auto;
        overflow-wrap: anywhere;
        white-space: pre-line;
    }

    label {
        @include labelled;
    }
</style>

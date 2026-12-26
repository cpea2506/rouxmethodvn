<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import { i18n } from "../lib/i18n.svelte.ts";
    import AnswersField from "./AnswersField.svelte";
    import ColorPick from "./ColorPick.svelte";
    import CubePanel from "./CubePanel.svelte";
    import GrowingField from "./GrowingField.svelte";
    import LinkField from "./LinkField.svelte";
    import Self from "./SettingFields.svelte";
    import type { CubeBlock, LessonLink } from "./lessons.ts";
    import { say, type StudioKey } from "./messages.ts";
    import { isWrong, tidiedAll, type Field, type Fields } from "./settings.ts";

    type Content = Record<string, unknown>;

    interface Props {
        fields: Fields;
        content: Content;
        lessons: LessonLink[];
        /** Where these fields are in the page, which tells one step of undo from the next. */
        place?: string;
        onchange: (content: Content, place: string) => void;
    }

    let { fields, content, lessons, place = "", onchange }: Props = $props();

    const set = (key: string, value: unknown, at = `${place}${key}`) => onchange({ ...content, [key]: value }, at);

    /** Changes a lesson and drops the answers of the one before, which it does not have. */
    function chooseLesson(key: string, path: string): void {
        const answers = Object.entries(fields).flatMap(([name, field]) =>
            field.type === "answers" && field.of === key ? [[name, []]] : [],
        );

        onchange({ ...content, [key]: path, ...(Object.fromEntries(answers) as Content) }, `${place}${key}`);
    }

    /** Changes which entries a list has, always as a step of undo of its own. */
    const setList = (key: string, entries: Content[]) => set(key, entries, `${place}${key} ${crypto.randomUUID()}`);

    const entriesOf = (key: string) => content[key] as Content[];

    function swap(key: string, i: number, j: number): void {
        const entries = [...entriesOf(key)];

        [entries[i], entries[j]] = [entries[j]!, entries[i]!];
        setList(key, entries);
    }

    /** Tells whether a field holds an address or whole sentences, which need the full row. */
    const isLong = (field: Field): boolean =>
        field.type === "website" || field.type === "link" || (field.type === "words" && !field.isShort);
</script>

{#snippet name({ label, isRequired }: Field)}
    <span>
        {say(label)}{#if isRequired}{" "}<span class="star" aria-hidden="true">*</span>{/if}
    </span>
{/snippet}

{#snippet action(icon: "up" | "down" | "trash", label: StudioKey, disabled: boolean, onclick: () => void)}
    <button type="button" class="icon-button" aria-label={say(label)} data-tip={say(label)} {disabled} {onclick}>
        <Icon name={icon} size={18} />
    </button>
{/snippet}

<div class="fields">
    {#each Object.entries(fields) as [key, field] (key)}
        {const value = $derived(content[key])}
        {const isBad = $derived(isWrong(field, value))}
        {#if field.type === "group"}
            <section class={{ part: !place }}>
                <h2>{say(field.label)}</h2>
                <Self
                    fields={field.fields}
                    content={value as Content}
                    {lessons}
                    place={`${place}${key}.`}
                    onchange={(next, at) => set(key, next, at)}
                />
            </section>
        {:else if field.type === "list"}
            {const entries = $derived(entriesOf(key))}
            <section class={{ part: !place }}>
                <h2>{say(field.label)}</h2>
                <ol>
                    {#each entries as entry, i}
                        <li>
                            <div class="head">
                                <span>{i + 1}</span>
                                {@render action("up", "moveUp", !i, () => swap(key, i, i - 1))}
                                {@render action("down", "moveDown", i === entries.length - 1, () =>
                                    swap(key, i, i + 1),
                                )}
                                {@render action("trash", "remove", false, () =>
                                    setList(
                                        key,
                                        entries.filter((each) => each !== entry),
                                    ),
                                )}
                            </div>
                            <Self
                                fields={field.fields}
                                content={entry}
                                {lessons}
                                place={`${place}${key}.${i}.`}
                                onchange={(next, at) =>
                                    set(
                                        key,
                                        entries.map((each) => (each === entry ? next : each)),
                                        at,
                                    )}
                            />
                        </li>
                    {/each}
                </ol>
                <button
                    type="button"
                    class="chip"
                    onclick={() => setList(key, [...entries, tidiedAll(field.fields, {})])}
                >
                    <Icon name="plus" size={16} />{say("add")}
                </button>
            </section>
        {:else if field.type === "color"}
            <div class="field">
                {@render name(field)}
                <ColorPick
                    label={say(field.label)}
                    value={(value as string) || undefined}
                    onpick={(color) => set(key, color ?? "")}
                />
            </div>
        {:else if field.type === "cube"}
            <div class="field wide cube">
                <CubePanel
                    cube={{ type: "cube", id: key, fields: value as CubeBlock["fields"], enTitle: "", enAlgs: null }}
                    isNamed={false}
                    onchange={({ fields: next }) => set(key, next)}
                />
            </div>
        {:else if field.type === "answers"}
            <div class="field wide">
                {@render name(field)}
                <AnswersField
                    source={content[field.of] as string}
                    answers={value as string[]}
                    onchange={(answers) => set(key, answers)}
                />
            </div>
        {:else}
            <label class={{ wide: isLong(field) }}>
                {@render name(field)}
                {#if field.type === "words"}
                    {const words = $derived(value as Record<"vi" | "en", string>)}
                    <GrowingField
                        aria-invalid={isBad}
                        placeholder={i18n.locale === "en" ? words.vi : ""}
                        bind:value={() => words[i18n.locale], (text) => set(key, { ...words, [i18n.locale]: text })}
                    />
                {:else if field.type === "lesson"}
                    <select
                        aria-invalid={isBad}
                        {value}
                        onchange={({ currentTarget }) => chooseLesson(key, currentTarget.value)}
                    >
                        {#if isBad}<option value="">{say("choose")}</option>{/if}
                        {#each lessons as { path, title } (path)}
                            <option value={path}>{title[i18n.locale]}</option>
                        {/each}
                    </select>
                {:else if field.type === "link"}
                    <LinkField value={value as string} {lessons} isWrong={isBad} onchange={(href) => set(key, href)} />
                {:else if field.type === "website"}
                    <input
                        type="url"
                        aria-invalid={isBad}
                        {value}
                        oninput={({ currentTarget }) => set(key, currentTarget.value)}
                    />
                {:else}
                    <GrowingField
                        isAlg={field.type === "moves"}
                        aria-invalid={isBad}
                        bind:value={() => value as string, (text) => set(key, text)}
                    />
                {/if}
            </label>
        {/if}
    {/each}
</div>

<style lang="scss">
    @use "studio" as *;

    .fields {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
        gap: 16px;
        align-items: start;
    }

    section,
    .wide {
        grid-column: 1 / -1;
    }

    section {
        display: grid;
        gap: 14px;
        justify-items: start;

        > :global(.fields),
        ol {
            width: 100%;
        }
    }

    // Only between the parts of a page, and not between the lists inside one.
    .part {
        padding-top: 28px;
        border-top: 1px solid var(--line);
    }

    h2 {
        margin: 0;
        font-size: var(--size-lead);
        font-weight: 600;
    }

    ol {
        display: grid;
        gap: 12px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        padding: 6px 16px 16px;
        border: 1px solid var(--line);
        border-radius: var(--radius);
    }

    .head {
        display: flex;
        align-items: center;
        margin-right: -10px;
        color: var(--muted);
        font-size: var(--size-small);

        span {
            flex: 1;
        }
    }

    label,
    .field {
        @include labelled;
    }

    input {
        @include field;
    }

    select {
        @include dropdown;
    }

    input,
    select {
        &[aria-invalid="true"] {
            border-color: var(--bad);
        }
    }

    // The colour opens a menu, but stands among the fields as one of them.
    .field :global(.caption) {
        width: 100%;
        min-height: 44px;
        padding-inline: 14px;
    }

    .chip {
        @include chip;
        display: inline-flex;
        gap: 6px;
        align-items: center;
    }
</style>

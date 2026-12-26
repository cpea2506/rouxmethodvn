<script lang="ts">
    import { ROLES, type Person, type Role } from "./lessons.ts";
    import { say } from "./messages.ts";

    interface Props {
        people: Person[];
        /** What went wrong, shown in the dialog because it covers the page. */
        problem: string;
        /** Changes what a person may do, and tells whether that worked. */
        onrole: (email: string, role: Role) => Promise<boolean>;
    }

    let { people, problem, onrole }: Props = $props();

    let dialog = $state<HTMLDialogElement>();
    let email = $state("");

    export const show = (): void => dialog?.showModal();

    async function add(event: SubmitEvent): Promise<void> {
        event.preventDefault();

        if (await onrole(email, "publisher")) {
            email = "";
        }
    }

    async function change(select: HTMLSelectElement, person: Person): Promise<void> {
        if (!(await onrole(person.email, select.value as Role))) {
            select.value = person.role;
        }
    }
</script>

<dialog bind:this={dialog} aria-labelledby="people-title">
    <h2 id="people-title">{say("people")}</h2>
    <p class="note">{say("peopleHelp")}</p>
    <ul>
        {#each people as person (person.email)}
            <li>
                <span>{person.email}</span>
                <select
                    aria-label={say("roleOf", { name: person.email })}
                    value={person.role}
                    onchange={({ currentTarget }) => change(currentTarget, person)}
                >
                    {#each ROLES as role}<option value={role}>{say(role)}</option>{/each}
                </select>
            </li>
        {/each}
    </ul>
    <form onsubmit={add}>
        <label>
            <span>{say("addPublisher")}</span>
            <input type="email" required maxlength="200" bind:value={email} />
        </label>
        <button class="button">{say("add")}</button>
    </form>
    {#if problem}<p class="note bad" role="alert">{problem}</p>{/if}
    <div class="buttons">
        <button type="button" class="button ghost" onclick={() => dialog?.close()}>
            {say("dismiss")}
        </button>
    </div>
</dialog>

<style lang="scss">
    @use "studio" as *;

    dialog {
        @include dialog(480px);
    }

    ul {
        display: grid;
        gap: 8px;
        margin: 16px 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 12px;
        align-items: center;
        overflow-wrap: anywhere;
    }

    input {
        @include field;
    }

    select {
        @include dropdown;
    }

    form {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 8px;
        align-items: end;
        margin-bottom: 20px;
    }

    label {
        @include labelled;
    }
</style>

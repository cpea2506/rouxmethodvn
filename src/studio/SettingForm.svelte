<script lang="ts">
    import SettingFields from "./SettingFields.svelte";
    import type { LessonLink } from "./lessons.ts";
    import { say } from "./messages.ts";
    import type { SettingEditor } from "./setting.svelte.ts";
    import { SETTINGS } from "./settings.ts";

    interface Props {
        editor: SettingEditor;
        lessons: LessonLink[];
    }

    let { editor, lessons }: Props = $props();
</script>

{#if editor.path}
    <div class="form">
        <h1>{say(`page-${editor.path}`)}</h1>
        <SettingFields
            fields={SETTINGS[editor.path]}
            content={editor.content}
            {lessons}
            onchange={(content, place) => editor.change(content, place)}
        />
    </div>
{/if}

<style lang="scss">
    .form {
        max-width: 820px;
        margin: 0 auto;
        padding: 36px 24px 0;
    }

    h1 {
        margin: 0 0 28px;
    }
</style>

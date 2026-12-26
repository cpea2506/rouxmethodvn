<script lang="ts">
    import Figure from "../lib/Figure.svelte";
    import type { FigureData } from "../lib/content/types.ts";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { figureOf } from "./draft.ts";
    import type { CubeBlock } from "./lessons.ts";

    interface Props {
        cube: CubeBlock;
    }

    let { cube }: Props = $props();

    const figure = $derived.by((): FigureData => {
        const built = figureOf(cube);

        if (i18n.locale === "vi") {
            return built;
        }

        return {
            ...built,
            title: cube.enTitle ? [{ text: cube.enTitle }] : built.title,
            algs: built.algs.map((alg, i) => ({ ...alg, text: cube.enAlgs?.[i] ?? alg.text })),
        };
    });
</script>

<Figure {figure} />

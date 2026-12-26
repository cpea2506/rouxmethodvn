import { Glob } from "bun";

const INLINE = /url\(data:font\/woff2;base64,([^)]+)\)/g;

/** Moves fonts out of the styles, where Bun puts them and every reader would download them all. */
export async function writeFonts(folder: string): Promise<void> {
    for (const name of [...new Glob("*.css").scanSync(folder)]) {
        const file = `${folder}/${name}`;
        const fonts = new Map<string, Buffer>();

        const css = (await Bun.file(file).text()).replace(INLINE, (_, data: string) => {
            const bytes = Buffer.from(data, "base64");
            const font = `chunk-${Bun.hash(bytes).toString(36)}.woff2`;

            fonts.set(font, bytes);

            return `url(./${font})`;
        });

        await Promise.all([...fonts].map(([font, bytes]) => Bun.write(`${folder}/${font}`, bytes)));
        await Bun.write(file, css);
    }
}

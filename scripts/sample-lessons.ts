// Puts made-up lessons in place, for working on the code without access to the database.
import { writePublished } from "./content/published.ts";
import { sampleLessons, samplePictures, sampleSettings } from "./content/sample.ts";

writePublished({ lessons: sampleLessons, settings: sampleSettings, pictures: samplePictures });
console.log(`Wrote ${sampleLessons.length} sample lessons`);

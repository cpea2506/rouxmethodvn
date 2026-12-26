import { mount } from "svelte";
import "../styles/app.scss";
import "./editor.scss";
import Studio from "./Studio.svelte";

const target = document.getElementById("app");

if (!target) {
    throw new Error("Missing #app mount point");
}

export default mount(Studio, { target });

(() => {
  const root = document.getElementById("discover-demo");
  if (!root) return;
  const get = id => document.getElementById(id);
  const panels = ["analyze","direction","loading","results"].map(name => get("discover-demo-"+name));
  const steps = [...root.querySelectorAll(".discover-steps li")];
  const direction = get("discover-direction-input");
  const analyze = get("discover-analyze-button");
  const discover = get("discover-run-button");
  const results = get("discover-results-heading");
  const list = root.querySelector(".discover-tracks");
  const PREVIEW_MS = 2400;
  const exampleDirection = "Upbeat jungle and drum & bass with distinct Jamaican and reggae influences. Prioritize sound system culture, reggae vocals and Caribbean rhythms. Avoid generic liquid D&B and aggressive jungle that lacks these influences.";
  let stage = "analyze", timer = null;
  function show(next) {
    stage = next;
    const index = ["analyze","direction","loading","results"].indexOf(next);
    panels.forEach((panel,i) => { panel.hidden = i !== index; });
    steps.forEach((step,i) => {
      if (i === Math.min(index,2)) step.setAttribute("aria-current","step");
      else step.removeAttribute("aria-current");
    });
    root.classList.toggle("is-digging", next === "loading");
    list.classList.toggle("is-revealing", next === "results");
    discover.disabled = next === "loading" || !direction.value.trim();
  }
  analyze.addEventListener("click", () => {
    if (stage !== "analyze") return;
    direction.value = exampleDirection;
    show("direction");
    direction.focus();
  });
  direction.addEventListener("input", () => { discover.disabled = !direction.value.trim(); });
  discover.addEventListener("click", () => {
    if (stage !== "direction" || !direction.value.trim()) return;
    show("loading");
    timer = setTimeout(() => {
      timer = null;
      show("results");
      results.focus();
    }, PREVIEW_MS);
  });
  get("discover-refine-button").addEventListener("click", () => {
    if (stage !== "results") return;
    show("direction");
    direction.focus();
  });
  get("discover-reset-button").addEventListener("click", () => {
    if (stage !== "results") return;
    if (timer !== null) { clearTimeout(timer); timer = null; }
    direction.value = "";
    show("analyze");
    analyze.focus();
  });
  show("analyze");
})();

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  CircleHelp,
  Download,
  FileBox,
  FileJson,
  FolderOpen,
  LockKeyhole,
  Moon,
  Sun,
  ShieldCheck,
  SlidersHorizontal,
  X,
  TriangleAlert,
  CircleCheck,
  LoaderCircle,
  RefreshCw,
  Box,
  Layers,
  Blocks,
} from "lucide-react";
import { Island } from "./Island";
import { useConverter } from "./useConverter";
import { defaults, targets, type Options, type Info } from "./converter/types";
import type { Result } from "./converter/convert";
import versions from "./mappings/versions.json";
const repo =
  import.meta.env.VITE_REPOSITORY ||
  "https://github.com/sagarchaulagai/voxelizer";
const holo = "https://holoprint-mc.github.io/";
const bytes = (n: number) =>
  n < 1024
    ? n + " B"
    : n < 1024 ** 2
      ? (n / 1024).toFixed(1) + " KiB"
      : (n / 1024 ** 2).toFixed(2) + " MiB";
const num = (n: number) => n.toLocaleString();
function Header({ help }: { help: () => void }) {
  const [light, set] = useState(() => {
    try {
      return localStorage.getItem("theme") === "light";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = light ? "light" : "dark";
    try {
      localStorage.setItem("theme", light ? "light" : "dark");
    } catch {
      /* Storage may be disabled. */
    }
  }, [light]);
  return (
    <header>
      <div className="bar flex items-center justify-between">
        <div className="brand flex items-center gap-3">
          <img src="./icon.svg" alt="" />
          Voxelizer
        </div>
        <nav className="flex items-center gap-2">
          <a
            className="plain"
            href={repo}
            target="_blank"
            rel="noreferrer"
            title="Voxelizer on GitHub"
            aria-label="GitHub repository"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="currentColor"
              className="size-5"
            >
              <path d="M12 1a11 11 0 0 0-3.48 21.44c.55.1.75-.24.75-.53v-2.05c-3.06.67-3.71-1.3-3.71-1.3-.5-1.28-1.22-1.62-1.22-1.62-1-.68.08-.67.08-.67 1.1.08 1.69 1.14 1.69 1.14.98 1.68 2.57 1.2 3.2.91.1-.71.38-1.2.7-1.47-2.45-.28-5.02-1.22-5.02-5.44 0-1.2.43-2.18 1.14-2.95-.11-.28-.49-1.4.11-2.91 0 0 .93-.3 3.03 1.13a10.6 10.6 0 0 1 5.52 0c2.1-1.43 3.02-1.13 3.02-1.13.61 1.51.23 2.63.12 2.91.71.77 1.14 1.75 1.14 2.95 0 4.23-2.58 5.15-5.03 5.43.4.34.75 1.01.75 2.04v3.03c0 .29.2.64.76.53A11 11 0 0 0 12 1Z" />
            </svg>
            <span className="hidden sm:inline">GitHub</span>
          </a>
          <button className="plain" onClick={help} aria-label="Help">
            <CircleHelp />
            <span className="hidden sm:inline">Help</span>
          </button>
          <span className="divider" />
          <button
            className="plain"
            onClick={() => set(!light)}
            aria-label={"Switch to " + (light ? "dark" : "light") + " theme"}
          >
            {light ? <Moon /> : <Sun />}
          </button>
        </nav>
      </div>
    </header>
  );
}
function Stats({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="stats grid grid-cols-2 sm:grid-cols-3 gap-5">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
function Details({ info: i }: { info: Info }) {
  return (
    <>
      <div className="meta">
        <h2>{i.name || "Untitled schematic"}</h2>
        <p>By {i.author || "Unknown author"}</p>
        {i.description && <p>{i.description}</p>}
      </div>
      <Stats
        rows={[
          [`Java ${i.version}`, "Data version " + i.dataVersion],
          ["Litematica format", "v" + i.format],
          ["Dimensions (X, Y, Z)", i.size.join(" × ")],
          ["Regions", num(i.regions)],
          ["Volume", num(i.volume)],
          ["Non-air blocks", num(i.nonAir)],
          ["Unique block states", num(i.unique)],
        ]}
      />
    </>
  );
}
function Settings({
  options: o,
  change,
}: {
  options: Options;
  change: (o: Options) => void;
}) {
  const [more, setMore] = useState(false);
  function update(v: Partial<Options>) {
    change({ ...o, ...v });
  }
  return (
    <section className="panel">
      <div className="flex items-center justify-between gap-2">
        <h2>
          <SlidersHorizontal /> Conversion settings
        </h2>
        <button
          className="advanced"
          aria-expanded={more}
          onClick={() => setMore(!more)}
        >
          Advanced <ChevronDown className={more ? "rotate-180" : ""} />
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-3 mt-5">
        <label>
          Target Bedrock version
          <div className="select">
            <Box />
            <select
              value={o.target}
              onChange={(e) =>
                update({ target: e.target.value as Options["target"] })
              }
            >
              {targets.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <ChevronDown />
          </div>
        </label>
        <label>
          Unsupported blocks
          <div className="select">
            <Blocks />
            <select
              disabled={o.strict}
              value={o.strict ? "abort" : o.fallback}
              onChange={(e) =>
                update({ fallback: e.target.value as Options["fallback"] })
              }
            >
              <option value="air">Replace with air</option>
              <option value="replace">Replace with block</option>
              <option value="abort">Abort conversion</option>
            </select>
            <ChevronDown />
          </div>
        </label>
        <label>
          Region export
          <div className="select">
            <Layers />
            <select
              value={o.mode}
              onChange={(e) =>
                update({ mode: e.target.value as Options["mode"] })
              }
            >
              <option value="merge">Merge all regions</option>
              <option value="regions">Individual regions</option>
              <option value="split">Split into chunks</option>
            </select>
            <ChevronDown />
          </div>
        </label>
      </div>
      {o.fallback === "replace" && !o.strict && (
        <label className="mt-4 block">
          Replacement block
          <div className="select">
            <Box />
            <select
              value={o.replacement}
              onChange={(e) => update({ replacement: e.target.value })}
            >
              <option value="stone">Stone</option>
              <option value="glass">Glass</option>
              <option value="dirt">Dirt</option>
              <option value="gold_block">Block of gold</option>
            </select>
            <ChevronDown />
          </div>
        </label>
      )}
      {o.mode === "split" && (
        <div className="grid grid-cols-3 gap-3 mt-4">
          {o.split.map((n, i) => (
            <label key={i}>
              Chunk {"XYZ"[i]}
              <input
                type="number"
                min="1"
                max="4096"
                value={n || ""}
                onChange={(e) => {
                  const split: Options["split"] = [...o.split];
                  split[i] = Number(e.target.value);
                  update({ split });
                }}
              />
            </label>
          ))}
        </div>
      )}
      {more && (
        <div className="more grid gap-4">
          <label>
            <input
              type="checkbox"
              checked={o.includeBlockEntities}
              onChange={(e) =>
                update({ includeBlockEntities: e.target.checked })
              }
            />
            Include sign text and bed colors
          </label>
          <label>
            <input
              type="checkbox"
              checked={o.strict}
              onChange={(e) => update({ strict: e.target.checked })}
            />
            Strict conversion mode
          </label>
          <p>
            Strict mode blocks export for approximations, unsupported blocks,
            skipped block entities, entities or scheduled ticks. Signs retain
            plain text only.
          </p>
        </div>
      )}
    </section>
  );
}
function save(name: string, blob: Blob) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(blob);
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function Results({
  result: r,
  again,
  edit,
}: {
  result: Result;
  again: () => void;
  edit: () => void;
}) {
  const { report: p, data } = r,
    { counts: c } = p;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <section className="panel result" aria-live="polite">
      <h2 tabIndex={-1} ref={heading}>
        {data ? (
          <>
            <CircleCheck />
            Conversion complete
          </>
        ) : (
          <>
            <TriangleAlert />
            Export stopped by settings
          </>
        )}
      </h2>
      <p className="my-3">
        {data
          ? r.name + " · " + bytes(data.length)
          : "Review the report or adjust your settings."}
      </p>
      <Stats
        rows={[
          [
            r.zip ? "Combined dimensions" : "Dimensions",
            p.info.size.join(" × "),
          ],
          ["Output files", data ? num(p.manifest.files.length) : "0"],
          ["Conversion time", p.durationMs + " ms"],
          ["Exact mappings", num(c.exact)],
          ["Approximate", num(c.approximate)],
          ["Unsupported", num(c.unsupported)],
        ]}
      />
      <p className="my-4">
        {(p.coverage * 100).toFixed(2)}% mapping coverage including air. Visual
        accuracy may vary.
      </p>
      {p.warnings.length > 0 && (
        <ul className="notice">
          {p.warnings.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      )}
      {p.issues.length > 0 && (
        <details>
          <summary>Mapping details ({num(p.issues.length)})</summary>
          {p.issues.slice(0, 50).map((issue, i) => (
            <p key={i}>
              {issue.count} × {issue.source.name}{" "}
              {JSON.stringify(issue.source.properties)}{" "}
              {issue.replacement && " → " + issue.replacement} · {issue.reason}
            </p>
          ))}
          {p.issues.length > 50 && (
            <p>Download the report for the full list.</p>
          )}
        </details>
      )}
      <div className="flex flex-wrap gap-3 mt-6">
        {data && (
          <button
            className="primary"
            onClick={() =>
              save(
                r.name,
                new Blob([data as Uint8Array<ArrayBuffer>], {
                  type: r.zip ? "application/zip" : "application/octet-stream",
                }),
              )
            }
          >
            <Download />
            Download {r.zip ? "ZIP" : "MCStructure"}
          </button>
        )}
        <button
          className="secondary"
          onClick={() =>
            save(
              r.name + ".report.json",
              new Blob([JSON.stringify(p, null, 2)], {
                type: "application/json",
              }),
            )
          }
        >
          <FileJson />
          Download report
        </button>
      </div>
      <div className="flex flex-wrap justify-between mt-5">
        <button onClick={edit} className="plain">
          <SlidersHorizontal />
          Edit settings
        </button>
        <button onClick={again} className="plain">
          <RefreshCw />
          Convert another file
        </button>
      </div>
    </section>
  );
}
function Help({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} className="panel" aria-labelledby="guide" onClose={close}>
      <div className="flex items-center justify-between">
        <h2 id="guide">Converter help</h2>
        <button className="plain" onClick={close} aria-label="Close help">
          <X />
        </button>
      </div>
      <h3>What can I convert?</h3>
      <p>
        Litematica saves Java Edition builds as .litematic schematics. Choose
        one to create a Bedrock .mcstructure file. Your file stays in this
        browser.
      </p>
      <h3>Supported versions</h3>
      <p>
        Litematica formats 5–7, Java {Object.values(versions).join(", ")}. The
        bundled Geyser and Prismarine tables target Bedrock{" "}
        {targets.join(" and ")}. Use 1.26.70 for Java 26.2 and 26.3. Earlier
        releases require matching block definitions.
      </p>
      <h3>Using HoloPrint</h3>
      <p>
        Download the structure. Unzip multi-file exports first. Open{" "}
        <a href={holo} target="_blank" rel="noreferrer">
          HoloPrint ↗
        </a>
        , select the .mcstructure file, adjust the hologram settings, and
        generate a resource pack. Import it into Bedrock and activate it. Check
        your server’s pack rules.
      </p>
      <h3>What changes?</h3>
      <p>
        Unknown blocks become air by default. Choose a replacement or stop on
        unsupported states. Review the JSON report for substitutions. Shapes,
        connections and redstone can differ. Plain sign text and bed colors are
        supported. Other block entities, inventories, commands, mobs and ticks
        are omitted.
      </p>
      <h3>Regions and limits</h3>
      <p>
        Later regions in ascending name order overwrite earlier ones, including
        air. Input counts include overlapping regions. Split files use offsets
        from the minimum corner, listed in manifest.json. For structure blocks
        use chunks up to 64 × 257 × 64 as a conservative guide. HoloPrint
        capacity varies by device.
      </p>
      <p>
        Limits include 32 MiB compressed and expanded, 6 million cells and 512
        outputs. Large builds may exceed mobile memory.
      </p>
    </dialog>
  );
}
export default function App() {
  const [help, setHelp] = useState(false);
  return (
    <>
      <Header help={() => setHelp(true)} />
      <main>
        <LitematicaConverter />
      </main>
      {help && <Help close={() => setHelp(false)} />}
    </>
  );
}

function LitematicaConverter() {
  const c = useConverter();
  const [drag, setDrag] = useState(false),
    [options, setOptions] = useState<Options>(defaults);
  const input = useRef<HTMLInputElement>(null);
  const browse = () => input.current?.click();
  return (
    <>
      <div className="intro flex items-center justify-between gap-3">
        <div>
          <h1>Litematica to MCStructure</h1>
          <p>
            Convert Java Edition schematics into Bedrock Edition structures.
          </p>
        </div>
        <span className="badge hidden sm:flex">
          <ShieldCheck />
          Runs locally
        </span>
      </div>
      <input
        hidden
        ref={input}
        type="file"
        accept=".litematic"
        aria-label="Choose Litematica file"
        onChange={(e) => {
          c.select(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <div role="status" aria-live="polite">
        {c.stage && (
          <div className="panel flex items-center justify-between gap-4">
            <h2>
              <LoaderCircle className="animate-spin" />
              {c.stage}
            </h2>
            <button className="secondary" onClick={c.clear}>
              Cancel
            </button>
          </div>
        )}
      </div>
      {c.error && (
        <div role="alert" className="notice mb-4">
          {c.error}
        </div>
      )}
      {!c.stage &&
        (c.result ? (
          <Results result={c.result} again={c.clear} edit={c.edit} />
        ) : (
          <>
            {!c.file ? (
              <section
                className={"drop " + (drag ? "drag" : "")}
                aria-label="File upload"
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDrag(false);
                  c.select(e.dataTransfer.files[0]);
                }}
              >
                <Island />
                <h2>
                  Drop your <span>.litematic</span> file here
                </h2>
                <p>or select a file from your device</p>
                <button className="primary" onClick={browse}>
                  <FolderOpen />
                  Browse files
                </button>
              </section>
            ) : (
              <section className="panel">
                <div className="flex items-center gap-3">
                  <FileBox className="accent shrink-0" />
                  <div className="grow min-w-0">
                    <strong>{c.file.name}</strong>
                    <p>{bytes(c.file.size)}</p>
                  </div>
                  <button className="plain" onClick={browse}>
                    Replace
                  </button>
                  <button
                    className="plain"
                    aria-label="Remove file"
                    onClick={c.clear}
                  >
                    <X />
                  </button>
                </div>
                {c.info && <Details info={c.info} />}
              </section>
            )}
            <Settings options={options} change={setOptions} />
            <button
              className="primary convert"
              disabled={!c.info}
              onClick={() => c.start(options)}
            >
              Convert to MCStructure <ArrowRight />
            </button>
          </>
        ))}
      <footer className="flex flex-wrap justify-between items-center gap-3">
        <span>
          <LockKeyhole />
          Your files stay on your device
        </span>
        <a href={holo} target="_blank" rel="noreferrer">
          Open HoloPrint <ArrowUpRight />
        </a>
      </footer>
    </>
  );
}

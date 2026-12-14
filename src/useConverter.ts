import { useEffect, useRef, useState } from "react";
import type { Reply } from "./workers/converter.worker";
import { volume, type Info, type Options } from "./converter/types";
import type { Result } from "./converter/convert";
import type {
  PackOptions,
  PackReply,
  PackResult,
} from "./workers/holoprint.worker";

export type Conversion = Result & Partial<PackResult>;

export function useConverter() {
  const [file, setFile] = useState<File>(),
    [info, setInfo] = useState<Info>(),
    [error, setError] = useState("");
  const [stage, setStage] = useState(""),
    [result, setResult] = useState<Conversion>();
  const worker = useRef<Worker | null>(null);
  const generator = useRef<Worker | null>(null);
  const packOptions = useRef<PackOptions | undefined>(undefined);
  function stop() {
    worker.current?.terminate();
    generator.current?.terminate();
    worker.current = generator.current = null;
    packOptions.current = undefined;
  }
  useEffect(() => stop, []);
  function clear() {
    stop();
    setStage("");
    setInfo(undefined);
    setFile(undefined);
    setResult(undefined);
    setError("");
  }
  function buildPack(structure: Result, options: PackOptions) {
    setStage("Starting HoloPrint");
    try {
      const w = new Worker(
        new URL("./workers/holoprint.worker.ts", import.meta.url),
        { type: "module" },
      );
      generator.current = w;
      function finish() {
        w.terminate();
        generator.current = null;
        setStage("");
      }
      w.onerror = (e) => {
        if (generator.current !== w) return;
        finish();
        setError(
          e.message ||
            "HoloPrint failed to load. Refresh the page and try again.",
        );
      };
      w.onmessage = ({ data }: MessageEvent<PackReply>) => {
        if (generator.current !== w) return;
        if ("stage" in data) return setStage(data.stage);
        finish();
        if ("error" in data) return setError(data.error);
        const { pack, materials, warnings, durationMs } = data;
        const report = {
          ...structure.report,
          durationMs: structure.report.durationMs + durationMs,
          warnings: [...structure.report.warnings, ...warnings],
          holoprint: { version: "1.4.0", file: pack.name, options, materials },
        };
        setResult({ ...structure, pack, materials, report });
      };
      w.postMessage({
        file: new File(
          [structure.data as Uint8Array<ArrayBuffer>],
          structure.name,
        ),
        options,
      });
    } catch {
      generator.current?.terminate();
      generator.current = null;
      setStage("");
      setError("Unable to start HoloPrint. Try a recent browser over HTTPS.");
    }
  }
  function select(f?: File) {
    if (!f) return;
    clear();
    if (!/\.litematic$/i.test(f.name)) {
      setError("Choose a file with the .litematic extension.");
      return;
    }
    setStage("Reading file");
    setFile(f);
    try {
      const w = new Worker(
        new URL("./workers/converter.worker.ts", import.meta.url),
        { type: "module" },
      );
      worker.current = w;
      w.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (worker.current !== w) return;
        if ("stage" in data) {
          setStage(
            data.stage +
              (data.total && data.total > 1
                ? " · " + data.done + " / " + data.total
                : ""),
          );
          return;
        }
        setStage("");
        if ("info" in data) setInfo(data.info);
        if ("error" in data) setError(data.error);
        if ("result" in data) {
          if (packOptions.current && data.result.data)
            buildPack(data.result, packOptions.current);
          else setResult(data.result);
        }
      };
      w.onerror = (e) => {
        if (worker.current === w) {
          clear();
          setError(
            e.message ||
              "Worker failed. Try reloading or using a smaller file.",
          );
        }
      };
      w.postMessage({ file: f });
    } catch {
      clear();
      setError(
        "Could not start the conversion worker. Use a current browser over HTTP or HTTPS.",
      );
    }
  }
  function start(options: Options, pack?: PackOptions) {
    if (!info || stage) return;
    if (pack) {
      const [x, y, z] = info.size;
      if (!info.nonAir)
        return setError("The schematic has no visible blocks to display.");
      if (
        volume(info.size) > 1000000 ||
        info.nonAir > 50000 ||
        x > 1024 ||
        z > 1024 ||
        y > 512
      )
        return setError(
          "This hologram exceeds the browser limit of 50,000 non-air blocks, 1 million cells or 1,024 × 512 × 1,024. Try a smaller selection or split it with MCStructure.",
        );
      options = { ...options, mode: "merge" };
    }
    packOptions.current = pack;
    setStage("Translating block palette");
    setResult(undefined);
    setError("");
    worker.current?.postMessage({ options });
  }
  return {
    info,
    file,
    stage,
    error,
    result,
    select,
    start,
    clear,
    edit: () => {
      setResult(undefined);
      setError("");
    },
  };
}

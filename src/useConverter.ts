import { useEffect, useRef, useState } from "react";
import type { Reply } from "./workers/converter.worker";
import type { Info, Options } from "./converter/types";
import type { Result } from "./converter/convert";

export function useConverter() {
  const [file, setFile] = useState<File>(),
    [info, setInfo] = useState<Info>(),
    [error, setError] = useState("");
  const [stage, setStage] = useState(""),
    [result, setResult] = useState<Result>();
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  function clear() {
    worker.current?.terminate();
    worker.current = null;
    setStage("");
    setInfo(undefined);
    setFile(undefined);
    setResult(undefined);
    setError("");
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
        if ("result" in data) setResult(data.result);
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
  function start(options: Options) {
    if (!info || stage) return;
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

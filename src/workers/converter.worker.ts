import { parse } from "../converter/litematic";
import { convert, type Result } from "../converter/convert";
import {
  maxBytes,
  check,
  type Options,
  type Schematic,
  type Progress,
  type Info,
} from "../converter/types";
export type Request = { file: File } | { options: Options };
export type Reply =
  | { stage: string; done?: number; total?: number }
  | { info: Info }
  | { result: Result }
  | { error: string };
function send(message: Reply, transfer: Transferable[] = []) {
  self.postMessage(message, { transfer });
}
const progress: Progress = (stage, done, total) => send({ stage, done, total });
let schematic: Schematic | undefined,
  name = "";
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    if ("file" in data) {
      progress("Reading file");
      name = data.file.name;
      check(
        data.file.size <= maxBytes,
        "This file exceeds the 32 MiB input limit.",
      );
      schematic = await parse(await data.file.arrayBuffer(), progress);
      send({ info: schematic.info });
    } else {
      check(schematic, "Choose a schematic first.");
      const result = convert(schematic, data.options, name, progress);
      send({ result }, result.data ? [result.data.buffer as ArrayBuffer] : []);
    }
  } catch (e) {
    send({
      error:
        e instanceof Error ? e.message : "Unable to process this schematic.",
    });
  }
};
